import { expect, test } from '@playwright/test';
import { stateOf } from './people.ts';

test.describe('Company Admin', () => {
  test.use({ storageState: stateOf('company') });

  test('towers, bars and the legend filter each other', async ({ page }) => {
    await page.goto('/reports');
    const title = page.getByRole('heading', { level: 1 });
    await expect(title).toHaveText(/^\d+ of \d+ deliveries arrived on time$/);
    const month = await title.textContent();

    const towers = page.getByRole('group', { name: /^Deliveries for each day/ });
    await expect(towers.getByRole('button')).toHaveCount(30);
    const box = await towers.boundingBox();
    if (!box) throw new Error('no towers');
    // Drag over the first third of the month.
    await page.mouse.move(box.x + 4, box.y + 100);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 3 - 8, box.y + 100, { steps: 6 });
    await page.mouse.up();
    await expect(towers.getByRole('button', { pressed: true })).toHaveCount(10);
    await expect(title).not.toHaveText(month ?? '');

    const late = page.getByRole('button', { name: /^Late \d+$/ });
    const count = Number((await late.textContent())?.match(/\d+/)?.[0]);
    await late.click();
    const list = page.getByRole('region', { name: 'Orders behind these numbers' });
    await expect(list.getByRole('link')).toHaveCount(count);
    await expect(list.getByRole('link').first()).toContainText(' late');

    await page.getByRole('button', { name: 'Show everything' }).click();
    await expect(title).toHaveText(month ?? '');
    await page.getByRole('button', { name: '7 days' }).click();
    await expect(towers.getByRole('button')).toHaveCount(7);
    await towers.getByRole('button').last().focus();
    await page.keyboard.press('Shift+ArrowLeft');
    await expect(towers.getByRole('button', { pressed: true })).toHaveCount(2);
  });
});

test.describe('Super Admin', () => {
  test.use({ storageState: stateOf('super') });

  test('companies stand in place of drivers, and no order opens', async ({ page }) => {
    await page.goto('/reports');
    await page.getByRole('button', { name: /^Al Quoz Haulage: \d+ on time/ }).click();
    await expect(page.getByRole('main')).toContainText('Al Quoz Haulage');
    await expect(page.getByText('Why it was not delivered')).toBeHidden();
    await expect(page.getByRole('main').getByRole('link')).toHaveCount(0);
  });
});
