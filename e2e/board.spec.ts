import { expect, type Locator, type Page, test } from '@playwright/test';
import { stateOf } from './people.ts';

test.use({ storageState: stateOf('dispatcher') });

const slip = (page: Page, id: number) => page.locator(`[data-id="${id}"]`);
const status = (page: Page) => page.getByRole('status');

async function center(l: Locator) {
  const b = await l.boundingBox();
  if (!b) throw new Error('not visible');
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

/** Drags with real mouse steps; `to` is an offset from the start. */
async function drag(page: Page, l: Locator, to: { x: number; y: number }) {
  const from = await center(l);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + to.x / 2, from.y + to.y / 2, { steps: 5 });
  await page.mouse.move(from.x + to.x, from.y + to.y, { steps: 5 });
  await page.mouse.up();
}

async function showHour(page: Page, time: string) {
  const label = page.getByText(time, { exact: true }).first();
  await label.evaluate((el) => {
    const pane = el.closest<HTMLElement>('[data-pane]');
    if (pane)
      pane.scrollLeft += el.getBoundingClientRect().left - pane.getBoundingClientRect().left - 500;
  });
}

async function dragToLane(page: Page, l: Locator, driver: string, time: string) {
  await showHour(page, time);
  await page
    .getByRole('region', { name: driver })
    .evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
  const from = await center(l);
  const box = await l.boundingBox();
  const row = await center(page.getByRole('region', { name: driver }));
  const hour = await page.getByText(`${time}`, { exact: true }).first().boundingBox();
  if (!box || !hour) throw new Error('not visible');
  // The slip lands by its left edge, up to 120 px from the pointer.
  await drag(page, l, { x: hour.x + Math.min(from.x - box.x, 120) - from.x, y: row.y - from.y });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.getByRole('region', { name: 'Plan' }).waitFor();
  await page.waitForLoadState('networkidle');
});

test('drag a waiting order to a driver, then undo', async ({ page }) => {
  await dragToLane(page, slip(page, 48221), 'Ines Duarte', '14:00');
  await expect(status(page)).toContainText('Order 48221 assigned to Ines Duarte, 14:00');
  await expect(slip(page, 48221)).toHaveAccessibleName(/Assigned, 14:00/);
  await page.keyboard.press('Control+z');
  await expect(slip(page, 48221)).toHaveAccessibleName(/Waiting/);
});

test('a refused drop says why and changes nothing', async ({ page }) => {
  await dragToLane(page, slip(page, 48224), 'Ines Duarte', '16:00');
  await expect(status(page)).toContainText('200 kg overweight');
  await expect(slip(page, 48224)).toHaveAccessibleName(/Waiting/);
});

test('drag between times and back to waiting', async ({ page }) => {
  await showHour(page, '12:00');
  await drag(page, slip(page, 48217), { x: 168, y: 0 });
  await expect(slip(page, 48217)).toHaveAccessibleName(/13:00/);
  const tray = await center(page.getByRole('complementary', { name: 'Waiting orders' }));
  const at = await center(slip(page, 48217));
  await drag(page, slip(page, 48217), { x: tray.x - at.x, y: tray.y - at.y });
  await expect(slip(page, 48217)).toHaveAccessibleName(/Waiting/);
});

test('stretch the end of a stop', async ({ page }) => {
  await showHour(page, '12:00');
  const s = slip(page, 48217);
  const before = (await s.boundingBox())?.width ?? 0;
  const box = await s.boundingBox();
  if (!box) throw new Error('not visible');
  await page.mouse.move(box.x + box.width - 4, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width + 80, box.y + 20, { steps: 6 });
  await page.mouse.up();
  await expect(status(page)).toContainText('now takes 90 minutes');
  expect((await s.boundingBox())?.width).toBeCloseTo(before + 84, 0);
});

test('select several and move them together', async ({ page }) => {
  await slip(page, 48221).click();
  await slip(page, 48226).click({ modifiers: ['ControlOrMeta'] });
  await dragToLane(page, slip(page, 48226), 'Bekele Tadesse', '15:00');
  await expect(status(page)).toContainText('2 orders assigned to Bekele Tadesse, 15:00');
});

test('hover, double click and right click', async ({ page }) => {
  await slip(page, 48219).hover();
  await expect(page.getByRole('tooltip')).toContainText('min drive from Bur Dubai');
  await slip(page, 48219).dblclick();
  await expect(page.getByRole('complementary', { name: 'Order 48219' })).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();
  await slip(page, 48205).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Release hold' }).click();
  await expect(slip(page, 48205)).toHaveAccessibleName(/Waiting/);
});

test('everything works by keyboard', async ({ page }) => {
  await slip(page, 48219).focus();
  await page.keyboard.press('Shift+ArrowRight');
  await expect(slip(page, 48219)).toHaveAccessibleName(/13:15/);
  await expect(slip(page, 48219)).toBeFocused();
  await page.keyboard.press('Space');
  await page.getByRole('button', { name: 'Move order' }).press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  await page.getByRole('menuitem', { name: /Joy Adeyemi/ }).press('Enter');
  await expect(status(page)).toContainText('assigned to Joy Adeyemi');
});

const clockPlate = (page: Page) => page.getByRole('slider', { name: 'Time shown on the map' });
const van = (page: Page, driver: string) =>
  page.getByRole('region', { name: 'Map' }).getByRole('button', { name: driver });

test('drop an order on a van', async ({ page }) => {
  const from = await center(slip(page, 48221));
  const to = await center(van(page, 'Ines Duarte'));
  await drag(page, slip(page, 48221), { x: to.x - from.x, y: to.y - from.y });
  await expect(status(page)).toContainText('Order 48221 assigned to Ines Duarte');
  await expect(slip(page, 48221)).toHaveAccessibleName(/Assigned/);
});

test('a van that is too full refuses the order', async ({ page }) => {
  const from = await center(slip(page, 48223));
  const to = await center(van(page, 'Bekele Tadesse'));
  await drag(page, slip(page, 48223), { x: to.x - from.x, y: to.y - from.y });
  await expect(status(page)).toContainText('20 kg overweight');
  await expect(slip(page, 48223)).toHaveAccessibleName(/Waiting/);
});

test('drag the clock to see where the vans will be, then go back', async ({ page }) => {
  await expect(van(page, 'Ines Duarte')).toContainText('At the depot');
  await drag(page, clockPlate(page), { x: 378, y: 0 });
  await expect(page.getByRole('heading', { name: 'On the road at 12:55' })).toBeVisible();
  await expect(van(page, 'Ines Duarte')).toContainText('On the way to Al Mamzar');
  await clockPlate(page).dblclick();
  await expect(clockPlate(page)).toHaveAttribute('aria-valuetext', '10:40');
  await clockPlate(page).press('ArrowRight');
  await expect(clockPlate(page)).toHaveAttribute('aria-valuetext', '10:55');
});

test('play the day and pause it', async ({ page }) => {
  await page.getByRole('button', { name: 'Play the day' }).click();
  await expect(clockPlate(page)).not.toHaveAttribute('aria-valuetext', '10:40');
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByRole('button', { name: 'Play the day' })).toBeVisible();
});

test('zoom keeps the hour under the pointer', async ({ page }) => {
  const stop = slip(page, 48218);
  const before = await stop.boundingBox();
  if (!before) throw new Error('not visible');
  await page.mouse.move(before.x + 1, before.y + 10);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -120);
  await page.keyboard.up('Control');
  await expect
    .poll(async () => (await stop.boundingBox())?.width)
    .toBeGreaterThan(before.width * 1.2);
  const after = await stop.boundingBox();
  expect(Math.abs((after?.x ?? 0) - before.x)).toBeLessThan(3);
});

test('resize and fold the map', async ({ page }) => {
  const map = page.getByRole('region', { name: 'Map' });
  const height = async () => (await map.boundingBox())?.height ?? 0;
  const splitter = page.getByRole('separator', { name: 'Map height' });
  const before = await height();
  await drag(page, splitter, { x: 0, y: -80 });
  await expect.poll(height).toBeGreaterThan(before + 60);
  await splitter.dblclick();
  await expect.poll(height).toBe(44);
});
