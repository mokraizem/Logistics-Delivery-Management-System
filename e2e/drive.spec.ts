import { type APIRequestContext, type Browser, expect, type Page, test } from '@playwright/test';

// A company of its own, so the plan the board tests work on stays as it is.
const HOME = 'http://localhost:5173';
async function signIn(request: APIRequestContext, who: string) {
  const answer = await request.post('/api/auth/sign-in/email', {
    headers: { origin: HOME },
    data: { email: `${who}@creek.test`, password: process.env.DEMO_PASSWORD },
  });
  expect(answer.ok()).toBe(true);
}

/** A new order on its way to a driver, whose phone shows it. */
async function send(office: Page, browser: Browser, customer: string) {
  const { request } = office;
  await signIn(request, 'company');
  const people = await (await request.get('/api/people')).json();
  const driverId = people.find((p: { role: string }) => p.role === 'driver').id;
  await request.patch(`/api/drivers/${driverId}/shift`, { data: { from: 0, to: 1440 } });
  const { vehicles } = await (await request.get('/api/fleet')).json();
  if (!vehicles.some((v: { driver: string }) => v.driver === driverId)) {
    const van = { name: 'Van 31', capacity: 40_000, service: null };
    const { id } = await (await request.post('/api/vehicles', { data: van })).json();
    const yard = { driver: null, workshop: false };
    const to = { driver: driverId, workshop: false };
    await request.post(`/api/vehicles/${id}/move`, { data: { from: yard, to } });
  }
  const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' });
  const made = await request.post('/api/orders', {
    data: {
      ...{ customer, customerId: null, phone: '+971501234567', town: 'Deira', day },
      ...{ address: 'Shop 4, Street 9', goods: '3 cartons tea', kg: 1, minutes: 5 },
      ...{ from: 0, to: 1440 },
    },
  });
  const { id } = await made.json();
  const given = await request.post(`/api/orders/${id}/stage`, {
    data: { from: 'waiting', to: 'assigned', driverId },
  });
  expect(given.ok()).toBe(true);

  const context = await browser.newContext({
    ...{ baseURL: HOME, locale: 'en-GB', viewport: { width: 390, height: 844 }, hasTouch: true },
    ...{ geolocation: { latitude: 25.26, longitude: 55.31, accuracy: 8 } },
    permissions: ['geolocation'],
  });
  const phone = await context.newPage();
  await signIn(phone.request, 'driver');
  await phone.goto(`/drive/${id}`);
  await expect(phone.getByRole('heading', { name: customer })).toBeVisible();
  return { id, phone };
}

test('a driver delivers with a signature and a photo, and the office sees both', async ({
  page,
  browser,
}) => {
  const { id, phone } = await send(page, browser, `Tea ${Date.now()}`);
  expect(await phone.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await phone.getByRole('button', { name: 'Start the drive' }).click();
  await phone.getByRole('button', { name: 'Deliver', exact: true }).click();
  const done = phone.getByRole('button', { name: 'Delivered', exact: true });
  await expect(done).toBeDisabled(); // no proof yet

  await phone.getByLabel('Who receives it?').fill('Huda Salem');
  const sheet = phone.getByRole('img', { name: 'Signature' });
  await sheet.scrollIntoViewIfNeeded();
  const box = await sheet.boundingBox();
  if (!box) throw new Error('not visible');
  await phone.mouse.move(box.x + 40, box.y + 60);
  await phone.mouse.down();
  await phone.mouse.move(box.x + 200, box.y + 40, { steps: 12 });
  await phone.mouse.up();
  expect((await sheet.locator('path').last().getAttribute('d'))?.split('L').length).toBe(14);

  const photo = await phone.screenshot();
  await phone
    .getByLabel('Take a photo')
    .setInputFiles({ name: 'door.png', mimeType: 'image/png', buffer: photo });
  await expect(phone.getByText('Take another photo')).toBeVisible();
  await done.click();
  await expect(phone.getByText(`Order ${id} is delivered`)).toBeVisible();
  await phone.context().close();

  await page.goto(`/orders/${id}`);
  await expect(page.getByText('Received by Huda Salem')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Signature' })).toBeVisible();
  const picture = page.getByRole('img', { name: 'Photo from the door' });
  await expect
    .poll(() => picture.evaluate((i: HTMLImageElement) => i.naturalWidth))
    .toBeGreaterThan(300);
});

test('a driver reports damage and shares where they are', async ({ page, browser }) => {
  const { id, phone } = await send(page, browser, `Glass ${Date.now()}`);
  await phone.getByRole('switch', { name: /Share my location/ }).check();
  await expect(phone.getByText(/dispatcher sees you/)).toBeVisible();
  const { points } = await (await page.request.get('/api/positions')).json();
  expect(points.at(-1)).toMatchObject({ lon: 55.31, lat: 25.26 });

  await phone.getByRole('button', { name: 'Report a problem' }).click();
  await phone.getByText('Goods are damaged').click();
  await phone.getByLabel('Anything your dispatcher should know').fill('Two boxes crushed');
  await phone.getByRole('button', { name: 'Send report' }).click();
  await expect(phone.getByText(`Your dispatcher knows about order ${id}`)).toBeVisible();
  await phone.context().close();

  await page.goto('/problems');
  await expect(
    page.getByRole('row', { name: new RegExp(String(id)) }).getByText(/damaged. Two boxes crushed/),
  ).toBeVisible();
});
