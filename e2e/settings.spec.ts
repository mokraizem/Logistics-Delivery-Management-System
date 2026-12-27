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

  test('sees only their own password, which is fixed without a confirmed address', async ({
    page,
  }) => {
    await page.goto('/settings');
    await expect(page.getByText('This password is fixed.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send me the link' })).toBeHidden();
    await expect(page.getByText('Vehicles start in')).toBeHidden();
  });

  test('asking for the link opens the barrier', async ({ page }) => {
    // Answered here, because the server of the tests sends no mail.
    await page.route('**/api/me', async (route) => {
      const answer = await route.fetch();
      await route.fulfill({ json: { ...(await answer.json()), mailbox: 'driver@home.test' } });
    });
    await page.route('**/api/password', (route) => route.fulfill({ json: { ok: true } }));
    await page.goto('/settings');
    await expect(page.getByText('driver@home.test')).toBeVisible();
    await page.getByRole('button', { name: 'Send me the link' }).click();
    await expect(page.locator('[data-barrier][data-open]')).toBeAttached();
    await expect(page.getByRole('status')).toHaveText(/^The link is on its way/);

    // Where the link leads, still signed in.
    await page.goto('/reset?token=used');
    await page.getByLabel(/^Password/).fill('a-new-password');
    await page.getByRole('button', { name: 'Save password' }).click();
    await expect(page.getByRole('status')).toHaveText(/^This link was used already/);
  });
});
