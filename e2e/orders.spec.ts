import { expect, type Page, test } from '@playwright/test';
import { stateOf } from './people.ts';

/** Leaves the list showing only an order of the test's own, so a second run finds the same start. */
async function newOrder(page: Page, customer: string) {
  await page.goto('/orders');
  await page.getByRole('button', { name: 'New order' }).click();
  await page.getByRole('textbox', { name: 'Customer' }).fill(customer);
  await page.getByLabel('Phone').fill('+971 50 123 4567');
  await page.getByLabel('Area').selectOption('Deira');
  await page.getByLabel('Address').fill('Shop 4, Street 9');
  await page.getByRole('textbox', { name: 'Goods' }).fill('3 cartons tea');
  await page.getByLabel('Weight in kg').fill('36');
  await page.getByLabel('Delivery day').fill('2031-06-01'); // away from the day the board tests use
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: customer })).toBeVisible();
  const id = Number(page.url().split('/').at(-1));
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByLabel('Find an order').fill(customer);
  await expect(page.getByRole('row')).toHaveCount(2 + 8); // header, this one, and the drivers
  return id;
}

test.describe('Dispatcher', () => {
  test.use({ storageState: stateOf('dispatcher') });

  test('drag an order to a driver, undo, and follow it to the door', async ({ page }) => {
    const name = `Tea ${Date.now()}`;
    const id = await newOrder(page, name);
    const row = page.getByRole('row', { name: String(id) });
    const drivers = page.getByRole('grid', { name: 'Drop an order on a driver' });
    const ines = drivers.getByRole('row', { name: 'Ines Duarte' });

    await row.dragTo(ines);
    await expect(page.getByRole('status')).toContainText(`Order ${id} assigned to Ines Duarte`);
    await expect(row).toContainText('Ines Duarte');
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(row).toContainText('Waiting');

    await row.dragTo(ines);
    await expect(row).toContainText('Assigned');
    await row.click();
    await page.getByRole('button', { name: 'Start the drive' }).click();
    await page.getByRole('button', { name: 'Put on hold' }).click();
    await page.getByLabel('Why is it on hold?').fill('Gate closed');
    await page.getByRole('button', { name: 'Put on hold' }).click();
    await expect(page.getByRole('listitem').last()).toContainText('Gate closed');
    await page.getByRole('button', { name: 'Close' }).click();

    await row.dragTo(ines);
    await expect(page.getByRole('status')).toHaveText(`Order ${id} is on hold and cannot move.`);
  });

  test('assign with the keyboard, then edit and cancel', async ({ page }) => {
    const name = `Keys ${Date.now()}`;
    const id = await newOrder(page, name);
    const row = page.getByRole('row', { name: String(id) });
    await row.focus();
    await page.keyboard.press('ArrowRight'); // onto the drag button
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Drop on Nobody yet' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('button', { name: 'Drop on Arif Rahman' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(row).toContainText('Arif Rahman');

    await row.click();
    await page.getByRole('button', { name: 'Edit' }).click();
    await page.getByRole('textbox', { name: 'Goods' }).fill('5 cartons tea');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('5 cartons tea, 36 kg')).toBeVisible();
    await page.getByRole('button', { name: 'Cancel order' }).click();
    await page.getByRole('button', { name: 'Cancel order' }).click();
    await expect(page.getByRole('listitem').last()).toContainText('Cancelled');
    await expect(page.getByRole('button', { name: 'Edit' })).toBeHidden();
  });

  test('filter, sort and resize the list', async ({ page }) => {
    await page.goto('/orders');
    await page.getByRole('button', { name: 'Delivered' }).click();
    const rows = page.getByRole('grid', { name: 'Orders' }).getByRole('row');
    await expect(rows.nth(1)).toContainText('Delivered');
    const heavy = page.getByRole('columnheader', { name: 'Weight' });
    await heavy.click();
    await expect(rows.nth(1)).toContainText('38 kg');
    await heavy.click();
    await expect(rows.nth(1)).toContainText('2,100 kg');

    const goods = page.getByRole('columnheader', { name: 'Goods' });
    const before = await goods.boundingBox();
    if (!before) throw new Error('not visible');
    const edge = before.x + before.width - 3;
    await page.mouse.move(edge, before.y + 16);
    await page.mouse.down();
    await page.mouse.move(edge + 60, before.y + 16, { steps: 5 });
    await page.mouse.up();
    expect((await goods.boundingBox())?.width).toBeCloseTo(before.width + 60, -1);
  });
});

test.describe('Warehouse Manager', () => {
  test.use({ storageState: stateOf('warehouse') });

  test('reads every order but changes none', async ({ page }) => {
    await page.goto('/orders/48204');
    await expect(page.getByRole('heading', { name: 'Free Zone Canteen' })).toBeVisible();
    await expect(page.getByRole('button', { name: /order|Edit|drive|hold/i })).toHaveCount(1);
  });
});

test.describe('Driver', () => {
  test.use({ storageState: stateOf('driver'), viewport: { width: 390, height: 844 } });

  test('sees only what they carry, on a phone', async ({ page }) => {
    await page.goto('/board'); // not for drivers, so it leads to their day
    await expect(page).toHaveURL(/drive$/);
    await page.getByRole('link', { name: 'Orders' }).click();
    await expect(page.getByRole('row', { name: /Jebel Ali/ })).toBeVisible();
    await expect(page.getByRole('row', { name: /Business Bay/ })).toBeHidden(); // Arif's
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    await page.getByRole('row', { name: /Jebel Ali/ }).click();
    await expect(page.getByRole('link', { name: 'Open in My day' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit' })).toBeHidden();
    await page.goto('/orders/48208');
    await expect(page.getByRole('alert')).not.toBeEmpty();
  });
});

test.describe('Customer', () => {
  test.use({ storageState: stateOf('customer') });

  test('requests a delivery and takes it back', async ({ page }) => {
    await page.goto('/orders');
    await page.getByRole('button', { name: 'Request a delivery' }).click();
    await page.getByLabel('Phone').fill('050 123');
    await page.getByLabel('Area').selectOption('Al Mamzar');
    await page.getByLabel('Address').fill('Clinic, ground floor');
    await page.getByRole('textbox', { name: 'Goods' }).fill('1 carton gloves');
    await page.getByLabel('Weight in kg').fill('8');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByLabel('Phone')).toBeFocused(); // the browser points at the bad number
    await page.getByLabel('Phone').fill('+971 50 123 4567');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { name: 'Mamzar Clinic' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancel order' }).click();
    await page.getByRole('button', { name: 'Keep order' }).click();
    await page.getByRole('button', { name: 'Cancel order' }).click();
    await page.getByRole('button', { name: 'Cancel order' }).click();
    await expect(page.getByRole('listitem').last()).toContainText('Cancelled');
  });
});
