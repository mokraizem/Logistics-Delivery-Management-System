import { expect, test } from '@playwright/test';
import { stateOf } from './people.ts';

// The scenes on the pages are controls too, not only pictures.

test.describe('Company Admin', () => {
  test.use({ storageState: stateOf('company') });

  test('a stack of containers in the port filters the orders, the ship shows all', async ({
    page,
  }) => {
    await page.goto('/orders');
    const held = page.getByRole('button', { name: /^On hold \d/ });
    await held.click();
    await expect(held).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('row', { name: /48205/ })).toBeVisible();
    await expect(page.getByRole('row', { name: /48201/ })).toBeHidden();
    await expect(page.getByRole('button', { name: /^Delivered [1-9]/ })).toBeVisible(); // still counted
    await page.getByRole('button', { name: /^All \d+$/ }).click();
    await expect(page.getByRole('row', { name: /48201/ })).toBeVisible();
  });

  test('someone waiting at a station opens, and the train comes', async ({ page }) => {
    await page.goto('/people');
    await page.getByTitle(/^Priya Nair/).click();
    await expect(page.getByRole('complementary', { name: 'Priya Nair' })).toBeVisible();
    await page.mouse.move(700, 850);
    const dispatchers = page.locator('section', {
      has: page.getByRole('grid', { name: 'Dispatcher' }),
    });
    await expect(dispatchers.locator('[viewBox="0 0 172 30"]')).toBeVisible();
  });

  test('every page fits a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const path of [
      '/orders',
      '/orders/48216',
      '/people',
      '/fleet',
      '/routes',
      '/load',
      '/problems',
      '/map',
      '/board',
      '/finances',
      '/reports',
      '/settings',
    ]) {
      await page.goto(path);
      await expect(page.getByRole('main').first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBe(390);
    }
  });
});

test.describe('Super Admin', () => {
  test.use({ storageState: stateOf('super') });

  test('the tower of a company opens it', async ({ page }) => {
    await page.goto('/companies');
    await page.getByTitle(/^Creek Couriers/).click();
    await expect(page.getByLabel('Company name')).toHaveValue('Creek Couriers');
  });
});

test.describe('Operations Manager', () => {
  test.use({ storageState: stateOf('operations') });

  test('pulling the sun looks ahead in the day', async ({ page }) => {
    await page.goto('/today');
    const time = page.getByRole('slider', { name: 'Time shown' });
    const sun = page.locator('header [title*=":"]');
    const from = await sun.boundingBox();
    if (!from) throw new Error('no sun');
    await page.mouse.move(from.x + 24, from.y + 24);
    await page.mouse.down();
    await page.mouse.move(from.x + 144, from.y + 40, { steps: 6 });
    await page.mouse.up();
    await expect(time).not.toHaveAttribute('aria-valuetext', '10:40');
    await sun.dblclick();
    await expect(page.getByRole('button', { name: 'Back to now' })).toBeHidden();
  });
});

test.describe('on a phone', () => {
  test.use({
    storageState: stateOf('dispatcher'),
    viewport: { width: 390, height: 664 },
    hasTouch: true,
    isMobile: true,
  });

  test('every page of the bar can be reached, and nothing sticks out', async ({ page }) => {
    await page.goto('/board');
    const links = page.getByRole('navigation').getByRole('link');
    await expect(links.first()).toBeVisible();
    const names = await links.allTextContents();
    expect(names.length).toBeGreaterThan(5);
    for (const name of names) {
      const link = links.filter({ hasText: name }).first();
      await link.click();
      await expect(link).toHaveAttribute('aria-current', 'page');
      await expect(link).toBeInViewport({ ratio: 0.9 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    }
  });

  test('the board and the orders leave nothing out', async ({ page }) => {
    await page.goto('/board');
    await expect(page.getByRole('group', { name: 'Show only' })).toBeVisible();
    await page.getByRole('button', { name: 'Play the day' }).click();
    await page.goto('/orders');
    await expect(page.getByRole('rowheader').first().locator('bdi')).toHaveCount(3);
  });
});
