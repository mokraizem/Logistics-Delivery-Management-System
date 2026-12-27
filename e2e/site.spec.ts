import { expect, test } from '@playwright/test';
import { stateOf } from './people.ts';

test('the office shares a code, and someone without an account follows the delivery', async ({
  page,
  browser,
}) => {
  const office = await browser.newContext({
    storageState: stateOf('dispatcher'),
    baseURL: 'http://localhost:5173',
  });
  const { request } = office;
  const { drivers } = await (await request.get('/api/team')).json();
  const name = `Cake ${Date.now()}`;
  const made = await request.post('/api/orders', {
    data: {
      ...{ customer: name, customerId: null, phone: '+971501234567', town: 'Mirdif' },
      ...{ address: 'Villa 9, Street 4', goods: 'Wedding cake', kg: 90, minutes: 10 },
      ...{ day: '2031-08-01', from: 600, to: 720 },
    },
  });
  const { id } = await made.json();
  const stage = (data: object) => request.post(`/api/orders/${id}/stage`, { data });
  const to = { from: 'waiting', to: 'assigned', driverId: drivers[0].id };
  expect((await stage(to)).ok()).toBe(true);

  const desk = await office.newPage();
  await desk.goto(`/orders/${id}`);
  const link = desk.getByRole('link', { name: /^([0-9A-F]{4}-){2}[0-9A-F]{4}$/ });
  const code = (await link.textContent()) ?? '';
  await expect(link).toHaveAttribute('href', `/track/${code}`);

  // From the main page, with a wrong code first.
  await page.goto('/');
  await page.getByRole('link', { name: 'Track a delivery' }).click();
  await expect(page.getByRole('heading', { name: 'Where is my delivery?' })).toBeVisible();
  const field = page.getByLabel('Tracking code');
  await field.fill(String(id));
  await page.getByRole('button', { name: 'Find it' }).click();
  await expect(page.getByRole('alert')).toContainText('A code has 12 signs');
  await field.fill('0000-0000-0000');
  await page.getByRole('button', { name: 'Find it' }).click();
  await expect(page.getByRole('heading', { name: 'No delivery has this code' })).toBeVisible();
  await page.getByLabel('Tracking code').fill(code.toLowerCase());
  await page.getByRole('button', { name: 'Find it' }).click();
  await expect(page.getByRole('heading', { name: /^Planned for about/ })).toBeVisible();
  await expect(page.getByText('From Al Quoz Haulage, Mirdif')).toBeVisible();
  for (const secret of [name, 'Villa 9', 'Wedding cake'])
    await expect(page.getByText(secret)).toHaveCount(0);

  // The van goes back to look at the first step, and no further than the delivery is.
  const van = page.getByRole('button', { name: 'Drive the van back' });
  await expect(page.getByRole('button', { name: 'Delivered' })).toBeDisabled();
  await page.waitForTimeout(2500); // it drives to its place first
  const at = await van.boundingBox();
  if (!at) throw new Error('No van');
  await page.mouse.move(at.x + 40, at.y + 20);
  await page.mouse.down();
  await page.mouse.move(at.x - 500, at.y + 20, { steps: 10 });
  await expect(page.getByRole('heading', { name: 'Ordered' })).toBeVisible();
  await page.mouse.up();
  await page.getByRole('button', { name: 'Driver found' }).click();
  await expect(page.getByRole('heading', { name: /^Planned for about/ })).toBeVisible();

  expect((await stage({ from: 'assigned', to: 'moving' })).ok()).toBe(true);
  expect((await stage({ from: 'moving', to: 'delivered' })).ok()).toBe(true);
  await office.close();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Delivered' })).toBeVisible();
});

test('a day goes by with the scroll, and the map tells how long a drive takes', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.goto('/tour');
  const clock = page.locator('output').first();
  await expect(clock).toHaveText('05:40');
  await page.mouse.move(700, 400);
  await page.mouse.wheel(0, 900);
  await expect(clock).not.toHaveText('05:40');
  await page.getByRole('listitem').getByRole('button', { name: 'Handed over, with proof' }).click();
  await expect(clock).toHaveText('19:20', { timeout: 15_000 });
  await page.getByRole('slider', { name: 'Time of the day' }).fill('0');
  await expect(clock).toHaveText('05:40');

  await page.keyboard.press('End');
  await page.getByLabel('Destination').scrollIntoViewIfNeeded();
  const says = page.getByRole('heading', { name: /takes about/ });
  await expect(says).toContainText('25 minutes');
  await page.getByLabel('Destination').selectOption('Jebel Ali');
  await expect(says).not.toContainText('25 minutes');
  await page.getByRole('button', { name: 'Deira' }).click();
  await expect(says).toContainText('25 minutes');
  await page.getByRole('button', { name: 'Swap them' }).click();
  await expect(page.getByLabel('Start')).toHaveValue('Deira');
});

test('with less movement the day is a page of pictures', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/tour');
  await expect(page.getByRole('heading', { name: 'A driver gets the route' })).toBeVisible();
  await expect(page.getByRole('slider')).toHaveCount(0);
});

test('the contact page shows example details, and a gate that follows the clock', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/track');
  await page.getByRole('link', { name: 'Contact' }).click();
  const clock = page.getByRole('slider', { name: /^The gate at/ });
  await clock.fill('420');
  await expect(page.getByText('The gate is closed. Someone answers from 08:00.')).toBeVisible();
  await clock.fill('600');
  await expect(page.getByText('Someone answers until 18:00.')).toBeVisible();
  await page.getByRole('button', { name: /^Email/ }).click();
  await expect(page.getByRole('button', { name: /^Email/ })).toContainText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('hello@dawnhaul.example');
});
