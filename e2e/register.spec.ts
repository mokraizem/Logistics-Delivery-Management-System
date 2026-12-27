import { expect, test } from '@playwright/test';
import { stateOf } from './people.ts';

const PASSWORD = 'a-long-password-of-mine';

test('a customer registers from the sign-in page and lands on their deliveries', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Register' }).click();
  await expect(
    page.getByRole('heading', { name: 'Are you a customer or a company?' }),
  ).toBeVisible();
  await page.getByRole('link', { name: /^Customer/ }).click();
  await page.getByLabel('Your name').fill('Lina Haddad');
  await page.getByLabel('Company that delivers for you').selectOption('Al Quoz Haulage');
  await page.getByLabel('Email').fill('customer@quoz.test');
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('alert')).toHaveText('Another account already uses this email.');
  await page.getByLabel('Email').fill(`lina${Date.now()}@home.test`);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/shipments$/);
  await expect(page.getByText('Lina Haddad, Customer')).toBeVisible();
});

test('a company registers with its details, and the Super Admin sees them', async ({
  page,
  browser,
}) => {
  const name = `Pearl Couriers ${Date.now()}`;
  await page.goto('/register');
  await page.getByRole('link', { name: /^Company/ }).click();
  await page.getByLabel('Company name').fill(name);
  await page.getByLabel('Phone').fill('+971 4 111 2233');
  await page.getByLabel('Trade licence number').fill('DXB-1029384');
  await page.getByLabel('Area of your depot').selectOption('Al Qusais');
  await page.getByLabel('Street and building').fill('14 Damascus Street');
  await page.getByLabel('Your name').fill('Omar Pearl');
  await page.getByLabel('Email').fill(`omar${Date.now()}@pearl.test`);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/orders$/);

  const owner = await browser.newPage({ storageState: stateOf('super') });
  await owner.goto('/companies');
  await owner.getByRole('row', { name }).click();
  await expect(owner.getByRole('group', { name: 'Registered by itself' })).toContainText(
    '14 Damascus Street, Al Qusais',
  );
  await owner.close();
});

test.describe('Warehouse Manager', () => {
  test.use({ storageState: stateOf('warehouse') });

  test('the van at the foot of a page brings the night, on the next page too', async ({ page }) => {
    await page.goto('/warehouse');
    const van = page.getByRole('switch', { name: 'Day or night' });
    const screen = () => page.evaluate(() => document.documentElement.style.colorScheme);
    await van.click();
    expect(await screen()).toBe('');
    // Everything drawn follows it on the way, not only at the end.
    const night = () =>
      page.evaluate(() =>
        Number.parseInt(document.documentElement.style.getPropertyValue('--night'), 10),
      );
    await expect.poll(night, { intervals: [100] }).toBeGreaterThan(5);
    expect(await night()).toBeLessThan(60);
    await expect.poll(screen, { timeout: 15_000 }).toBe('dark');
    await expect.poll(night, { timeout: 15_000 }).toBe(100);
    await expect(page.locator('canvas')).toBeVisible();
    await page.getByRole('link', { name: 'Orders' }).click();
    await expect(van).toBeChecked();
    await page.goto('/track');
    await expect(van).toBeChecked();
  });
});

test('a forgotten password: a server without a mail account says so', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Forgot your password?' }).click();
  await page.getByLabel('Email').fill('customer@quoz.test');
  await page.getByRole('button', { name: 'Send me a link' }).click();
  await expect(page.getByRole('status')).toContainText('This server cannot send emails yet');
});
