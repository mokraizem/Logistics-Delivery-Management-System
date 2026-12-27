import { expect, test } from '@playwright/test';
import { stateOf } from './people.ts';

test.describe('Company Admin', () => {
  test.use({ storageState: stateOf('company') });

  test('sees what the plan allows and how much is used', async ({ page }) => {
    await page.goto('/settings');
    await expect(page.getByRole('heading', { name: 'Your plan is Standard' })).toBeVisible();
    await page.getByRole('link', { name: /^\d+ of \d+ Vehicles/ }).click();
    await expect(page).toHaveURL(/\/fleet$/);
  });

  test('moves the depot and slows the traffic, and takes both back', async ({ page }) => {
    await page.goto('/orders');
    await page.getByRole('link', { name: 'Settings' }).click();
    const depot = page.getByRole('combobox', { name: 'Where vehicles start' });
    await expect(depot).toHaveValue('Al Quoz');

    const from = page.getByRole('button', { name: /^Al Quoz/ });
    const to = page.getByRole('button', { name: /^Al Barsha/ });
    const [a, b] = [await from.boundingBox(), await to.boundingBox()];
    if (!a || !b) throw new Error('no map');
    // The depot stands on its area, so it is what the mouse takes hold of.
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 - 6);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 - 6, { steps: 8 });
    await page.mouse.up();
    await expect(depot).toHaveValue('Al Barsha');
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(depot).toHaveValue('Al Quoz');

    const traffic = page.getByRole('slider', { name: 'Traffic' });
    await traffic.press('ArrowRight');
    await expect(page.getByText('Driving takes 50% longer than on empty roads')).toBeVisible();
    await expect(page.getByRole('status')).toHaveText('Saved');
    await page.reload();
    await expect(traffic).toHaveValue('150');
    await traffic.press('ArrowLeft');
    await expect(page.getByRole('status')).toHaveText('Saved');
  });
});

test.describe('Driver', () => {
  test.use({ storageState: stateOf('driver') });

  test('sees only their own password, and needs the current one', async ({ page }) => {
    await page.goto('/settings');
    await expect(page.getByText('Vehicles start in')).toBeHidden();
    await page.getByLabel('Current password').fill('not my password');
    await page.getByLabel(/^New password/).fill('something-longer');
    await page.getByRole('button', { name: 'Change password' }).click();
    await expect(page.getByRole('alert')).toHaveText('That is not your current password.');
  });

  test('a new password opens the barrier', async ({ page }) => {
    // Answered here, because the other tests still sign in with the old one.
    await page.route('**/api/auth/change-password', (route) => route.fulfill({ json: {} }));
    await page.goto('/settings');
    await page.getByLabel('Current password').fill('the-old-password');
    await page.getByLabel(/^New password/).fill('something-longer');
    await page.getByRole('button', { name: 'Change password' }).click();
    await expect(page.locator('[data-barrier][data-open]')).toBeAttached();
    await expect(page.getByRole('status')).toHaveText(/^Your password is changed/);
    await expect(page.getByLabel('Current password')).toHaveValue('');
  });
});
