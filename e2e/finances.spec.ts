import { expect, test } from '@playwright/test';
import { stateOf } from './people.ts';

test.describe('Company Admin', () => {
  test.use({ storageState: stateOf('company') });

  test('carries the gold of a customer to the cash box, and takes it back', async ({ page }) => {
    await page.goto('/finances');
    const shops = page.getByRole('list', { name: 'Customers who have not paid' });
    const shop = shops.getByTitle(/owes AED/).first();
    const name = (await shop.getAttribute('title')) ?? '';
    const box = page.getByRole('button', { name: 'Cash box' });
    const [from, to] = [await shop.boundingBox(), await box.boundingBox()];
    if (!from || !to) throw new Error('no souk');
    await page.mouse.move(from.x + from.width / 2, from.y + 112);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + 40, { steps: 10 });
    await page.mouse.up();
    await expect(page.getByRole('status')).toHaveText(/ paid AED [\d,]+$/);
    await expect(shops.getByTitle(name)).toBeHidden();
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(shops.getByTitle(name)).toBeVisible();
  });

  test('sets a price for one order, writes down a cost, and removes it', async ({ page }) => {
    await page.goto('/finances');
    await page
      .getByTitle(/owes AED/)
      .first()
      .press('Enter');
    const price = page.getByLabel(/^Price of order/).first();
    await price.fill('77');
    await price.press('Enter');
    await expect(page.getByRole('status')).toHaveText(/^Order \d+ saved$/);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(price).not.toHaveValue('77');

    await page.getByLabel('For what').selectOption('Repairs');
    await page.getByLabel('AED', { exact: true }).fill('1234');
    await page.getByRole('button', { name: 'Add cost' }).click();
    const remove = page.getByRole('button', { name: 'Remove Repairs, AED 1,234' });
    await remove.click();
    await expect(page.getByRole('status')).toHaveText('Cost removed');
    await expect(remove).toBeHidden();
  });

  test('writes an invoice with VAT, and drags it to the printer', async ({ page }) => {
    await page.addInitScript(() => {
      window.print = () => document.body.setAttribute('data-printed', '');
    });
    await page.goto('/finances');
    await page
      .getByTitle(/owes AED/)
      .last()
      .press('Enter');
    await page.getByText(/^Write an invoice for/).click();
    await page.getByLabel('Address of the customer, if you know it').fill('Street 9, Deira');
    await expect(page.getByText(/VAT make AED [\d,.]+\. Look twice/)).toBeVisible();
    await page.getByRole('button', { name: 'Write the invoice' }).click();
    await expect(page).toHaveURL(/\/invoices\/\d+$/);
    const sheet = page.getByRole('article', { name: /^Invoice \d+$/ });
    await expect(sheet).toContainText('Tax Invoice');
    await expect(sheet).toContainText('VAT 5%');
    await expect(sheet).toContainText('Street 9, Deira');
    const [from, to] = [
      await sheet.getByRole('heading').boundingBox(),
      await page.getByRole('button', { name: 'Print or save as PDF' }).boundingBox(),
    ];
    if (!from || !to) throw new Error('no desk');
    await page.mouse.move(from.x + 40, from.y + 10);
    await page.mouse.down();
    await page.mouse.move(to.x + 80, to.y + 60, { steps: 10 });
    await page.mouse.up();
    await expect(page.locator('body[data-printed]')).toBeAttached();
  });

  test('sets the prices, and a new order says what it costs', async ({ page }) => {
    await page.goto('/finances');
    await page.getByLabel('AED for a delivery').fill('40');
    await page.getByRole('button', { name: 'Save prices' }).click();
    await expect(page.getByRole('status')).toHaveText('Prices saved');
    await page.goto('/orders/new');
    await page.getByLabel('Weight in kg').fill('70');
    await expect(page.getByText('This delivery costs AED 44.')).toBeVisible();
  });
});

test.describe('Dispatcher', () => {
  test.use({ storageState: stateOf('dispatcher') });

  test('does not get to the finances', async ({ page }) => {
    await page.goto('/finances');
    await expect(page).toHaveURL(/\/board/);
  });
});
