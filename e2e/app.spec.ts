import { expect, test } from '@playwright/test';
import { stateOf } from './people.ts';

test.describe('signed out', () => {
  test('a wrong password says so and lets nobody in', async ({ page }) => {
    await page.goto('/companies');
    await page.getByLabel('Email').fill('super@demo.test');
    await page.getByLabel('Password').fill('not-the-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toHaveText('The email or password is not correct.');
  });

  test('drag the van into the night, and it stays night', async ({ page }) => {
    await page.goto('/');
    const van = page.getByRole('switch', { name: 'Day or night' });
    const box = await van.boundingBox();
    if (!box) throw new Error('not visible');
    await page.mouse.move(box.x + 40, box.y + 20);
    await page.mouse.down();
    await page.mouse.move(box.x + 900, box.y + 20, { steps: 8 });
    await page.mouse.up();
    await expect(van).toBeChecked();
    await page.reload();
    await expect(van).toBeChecked();
    await van.press('Space');
    await expect(van).not.toBeChecked();
  });
});

test.describe('Super Admin', () => {
  test.use({ storageState: stateOf('super') });

  test('drag a company to another plan, then undo', async ({ page }) => {
    await page.goto('/');
    const premium = page.getByRole('grid', { name: 'Premium' });
    const pallets = page.getByRole('row', { name: 'Jebel Ali Pallets' });
    await pallets.dragTo(premium);
    await expect(page.getByRole('status')).toHaveText('Jebel Ali Pallets moved to Premium');
    await expect(premium.getByText('Jebel Ali Pallets')).toBeVisible();
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByRole('status')).toHaveText('Jebel Ali Pallets moved to Trial');
    await page.reload();
    await expect(page.getByRole('grid', { name: 'Trial' }).getByText('Jebel Ali')).toBeVisible();
  });

  test('has no way into a company', async ({ page }) => {
    await page.goto('/people');
    await expect(page.getByRole('heading', { name: 'Companies' })).toBeVisible();
  });
});

test.describe('Company Admin', () => {
  test.use({ storageState: stateOf('company') });

  test('add a person, then close their account', async ({ page }) => {
    const name = `Test ${Date.now()}`;
    await page.goto('/people');
    await page.getByRole('button', { name: 'Add person' }).click();
    await page.getByLabel('Name').fill(name);
    await page.getByLabel('Email').fill('driver@quoz.test');
    await page.getByLabel('Role').selectOption('Driver');
    await page.getByLabel('First password').fill('a-long-first-password');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('alert')).toHaveText('Another account already uses this email.');
    await page.getByLabel('Email').fill(`${Date.now()}@quoz.test`);
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('status')).toHaveText(`${name} added`);

    const row = page.getByRole('grid', { name: 'Driver' }).getByRole('row', { name });
    await row.click();
    await page.getByLabel('Can sign in').uncheck();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(row).toContainText('Cannot sign in');
  });

  test('cannot drag themselves out of their role', async ({ page }) => {
    await page.goto('/people');
    const me = page.getByRole('row', { name: 'Maryam Haddad' });
    await me.dragTo(page.getByRole('grid', { name: 'Customer' }));
    await expect(page.getByRole('status')).toContainText('You cannot change your own role');
    await expect(
      page.getByRole('grid', { name: 'Company Admin' }).getByText('Maryam'),
    ).toBeVisible();
  });
});

test.describe('Driver', () => {
  test.use({ storageState: stateOf('driver') });

  test('sees no screens meant for others', async ({ page }) => {
    await page.goto('/board');
    await expect(page.getByText('There is no screen for the Driver role yet')).toBeVisible();
  });
});

test.describe('Arabic', () => {
  test.use({ storageState: stateOf('dispatcher') });

  test('the board mirrors, and dragging later means dragging left', async ({ page }) => {
    await page.goto('/board');
    await page.getByRole('button', { name: 'العربية' }).click();
    await expect(page.getByRole('heading', { name: 'لوحة التوزيع' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');

    const stop = page.locator('[data-id="48219"]'); // Ines Duarte, 13:00
    const box = await stop.boundingBox();
    if (!box) throw new Error('not visible');
    const [x, y] = [box.x + box.width - 60, box.y + 26];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 84, y, { steps: 6 }); // 30 minutes
    await page.mouse.up();
    await expect(stop).toHaveAccessibleName(/13:30/);
    const after = await stop.boundingBox();
    expect(Math.abs((after?.x ?? 0) - (box.x - 84))).toBeLessThan(2);

    await stop.focus();
    await page.keyboard.press('Shift+ArrowRight');
    await expect(stop).toHaveAccessibleName(/13:15/);
  });
});
