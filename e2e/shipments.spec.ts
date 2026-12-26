import { expect, type Page, test } from '@playwright/test';
import { stateOf } from './people.ts';

test.use({ storageState: stateOf('customer') });

/** Drags the waiting van onto a house of the street. */
async function dragTo(page: Page, house: string) {
  const van = await page.getByRole('button', { name: 'Request a delivery' }).last().boundingBox();
  const door = await page.getByRole('button', { name: house }).boundingBox();
  if (!van || !door) throw new Error('No street');
  await page.mouse.move(van.x + van.width / 2, van.y + van.height / 2);
  await page.mouse.down();
  await page.mouse.move(door.x + door.width / 2, van.y + van.height / 2, { steps: 12 });
  await page.mouse.up();
}

test('saves an address, has something sent there and hears about it', async ({ page, browser }) => {
  test.setTimeout(60_000);
  const now = Date.now();
  const [place, street, goods] = [`Lab ${now}`, `Street ${now}`, `Gloves ${now}`];
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'My deliveries' })).toBeVisible();

  await page.getByRole('button', { name: 'Add address' }).click();
  await page.getByLabel('What do you call it?').fill(place);
  await page.getByLabel('Area').selectOption('Deira');
  await page.getByRole('textbox', { name: 'Address' }).fill(street);
  await page.getByLabel('Phone').fill('+971 50 123 4567');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText(`${place} saved`);

  await dragTo(page, place);
  await expect(page.getByRole('textbox', { name: 'Address' })).toHaveValue(street);
  await expect(page.getByLabel('Area')).toHaveValue('Deira');
  await page.getByRole('textbox', { name: 'Goods' }).fill(goods);
  await page.getByLabel('Weight in kg').fill('80');
  await page.getByLabel('Delivery day').fill('2031-07-01'); // away from the day the board tests use
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  const card = page.getByRole('button', { name: /We are looking for a driver/ });
  const mine = card.filter({ hasText: goods });
  await expect(mine).toContainText(place);
  const id = Number((await mine.getAttribute('aria-label'))?.match(/\d+/)?.[0]);

  // The dispatcher finds a driver and puts it on hold.
  const office = await browser.newContext({
    storageState: stateOf('dispatcher'),
    baseURL: new URL(page.url()).origin,
  });
  const { drivers } = await (await office.request.get('/api/team')).json();
  const stage = (data: object) => office.request.post(`/api/orders/${id}/stage`, { data });
  const to = { from: 'waiting', to: 'assigned', driverId: drivers[0].id };
  expect((await stage(to)).ok()).toBe(true);
  expect((await stage({ from: 'assigned', to: 'moving' })).ok()).toBe(true);
  await page.reload();
  const news = page.getByRole('listitem').filter({ hasText: 'Delivery to Deira' });
  await expect(news.first()).toContainText('On the way to you');
  await expect(page.getByRole('link', { name: /My deliveries \d+/ })).toBeVisible();
  await page.getByRole('button', { name: 'Mark as read' }).click();
  await expect(page.getByRole('link', { name: 'My deliveries', exact: true })).toBeVisible();

  const done = await stage({ from: 'moving', to: 'delivered', note: 'Huda' });
  expect(done.ok()).toBe(true);
  await office.close();
  await page.reload();
  const past = page.getByRole('listitem').filter({ hasText: goods });
  await past.getByRole('button', { name: 'Order again' }).click();
  await expect(page.getByRole('textbox', { name: 'Goods' })).toHaveValue(goods);
  await expect(page.getByRole('textbox', { name: 'Address' })).toHaveValue(street);
  await expect(page.getByLabel('Delivery day')).not.toHaveValue('2031-07-01');
  await page.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('button', { name: place }).click();
  await page.getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByRole('status')).toHaveText(`${place} removed`);
  await expect(page.getByRole('button', { name: place })).toHaveCount(0);
});
