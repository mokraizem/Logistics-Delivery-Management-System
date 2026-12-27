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

  test('the maker of the site can be reached from the main page', async ({ page }) => {
    await page.goto('/');
    const to = (name: RegExp) => page.getByRole('link', { name });
    await expect(to(/^Call/)).toHaveAttribute('href', 'tel:+970-593661876');
    await expect(to(/^Write/)).toHaveAttribute('href', 'mailto:kraizemmo@gmail.com');
    await expect(to(/^GitHub/)).toHaveAttribute('href', 'https://github.com/mokraizem');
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

  test('a pressed van drives slowly, and night falls on the way', async ({ page }) => {
    await page.goto('/');
    const van = page.getByRole('switch', { name: 'Day or night' });
    const screen = () => page.evaluate(() => document.documentElement.style.colorScheme);
    await van.click();
    await expect(van).toBeChecked();
    expect(await screen()).toBe('');
    await expect.poll(screen, { timeout: 10_000 }).toBe('dark');
    await van.click(); // turns around before it gets there
    await expect.poll(screen, { timeout: 10_000 }).toBe('light');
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

  test('writes down a payment, takes it back, and sets the limits of a plan', async ({ page }) => {
    await page.goto('/companies');
    await page.getByRole('row', { name: 'Jebel Ali Pallets' }).click();
    const until = page.getByLabel('Paid until');
    const before = await until.inputValue();
    await page.getByLabel('Months').selectOption('12');
    await page.getByLabel('Amount in AED').fill('9000');
    await page.getByRole('button', { name: 'Record payment' }).click();
    await expect(page.getByRole('status')).toHaveText('Jebel Ali Pallets paid AED 9,000');
    await expect(until).not.toHaveValue(before);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByRole('status')).toHaveText('Payment taken back');
    await expect(until).toHaveValue(before);

    await page.getByTitle('Change Trial').click();
    const plan = page.getByRole('complementary', { name: 'Change Trial' });
    await plan.getByLabel('Most vehicles').fill('6');
    await plan.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('status')).toHaveText('Trial saved');
    await expect(page.getByTitle('Change Trial')).toHaveText(/15 staff, 6 vehicles/);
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
    await row.scrollIntoViewIfNeeded();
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
