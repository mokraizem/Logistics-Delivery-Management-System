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

const showDriver = (page: Page, name: string) =>
  page
    .getByRole('region', { name })
    .evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }));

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
  await showDriver(page, driver);
  const from = await center(l);
  const box = await l.boundingBox();
  const row = await center(page.getByRole('region', { name: driver }));
  const hour = await page.getByText(`${time}`, { exact: true }).first().boundingBox();
  if (!box || !hour) throw new Error('not visible');
  // The slip lands by its left edge, up to 120 px from the pointer.
  await drag(page, l, { x: hour.x + Math.min(from.x - box.x, 120) - from.x, y: row.y - from.y });
}

// Only the demo orders: other tests make their own at the same time.
const saved = async (page: Page) =>
  (await (await page.request.get('/api/board')).json()).orders.filter(
    (o: { id: number }) => o.id <= 48226,
  );
let before: unknown;

test.beforeEach(async ({ page }) => {
  before = await saved(page);
  await page.goto('/board');
  await page.getByRole('region', { name: 'Plan' }).waitFor();
  await page.waitForLoadState('networkidle');
});

// The plan is saved, so every test puts it back for the next one.
test.afterEach(async ({ page }) => {
  const undo = page.getByRole('button', { name: /^(Undo|تراجع)$/ });
  while ((await undo.isVisible()) && (await undo.isEnabled())) await undo.click();
  await expect.poll(() => saved(page)).toEqual(before);
});

test('drag a waiting order to a driver, then undo', async ({ page }) => {
  await Promise.all([
    page.waitForResponse('**/api/board/plan'),
    dragToLane(page, slip(page, 48221), 'Ines Duarte', '14:00'),
  ]);
  await expect(status(page)).toContainText('Order 48221 assigned to Ines Duarte, 14:00');
  await expect(slip(page, 48221)).toHaveAccessibleName(/Assigned, 14:00/);
  // A colleague sees it too.
  const colleague = await page.context().newPage();
  await colleague.goto('/board');
  await expect(slip(colleague, 48221)).toHaveAccessibleName(/Assigned, 14:00/);
  await page.keyboard.press('Control+z');
  await expect(slip(page, 48221)).toHaveAccessibleName(/Waiting/);
});

test('a refused drop says why and changes nothing', async ({ page }) => {
  await dragToLane(page, slip(page, 48224), 'Ines Duarte', '16:00');
  await expect(status(page)).toContainText('200 kg overweight');
  await expect(slip(page, 48224)).toHaveAccessibleName(/Waiting/);
});

test('drag between times and back to waiting', async ({ page }) => {
  await showDriver(page, 'Suresh Pillai');
  await showHour(page, '12:00');
  await drag(page, slip(page, 48217), { x: 168, y: 0 });
  await expect(slip(page, 48217)).toHaveAccessibleName(/13:00/);
  const tray = await center(page.getByRole('complementary', { name: 'Waiting orders' }));
  const at = await center(slip(page, 48217));
  await drag(page, slip(page, 48217), { x: tray.x - at.x, y: tray.y - at.y });
  await expect(slip(page, 48217)).toHaveAccessibleName(/Waiting/);
});

test('stretch the end of a stop', async ({ page }) => {
  await showDriver(page, 'Suresh Pillai');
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
  await expect(page.getByRole('menu')).toHaveCount(0);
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

test.describe('Arabic', () => {
  test.use({ storageState: stateOf('dispatcher') });

  test('the words change and the layout stays where it is', async ({ page }) => {
    await page.goto('/board');
    const stop = page.locator('[data-id="48219"]'); // Ines Duarte, 13:00
    await stop.waitFor();
    const english = await stop.boundingBox();
    await page.getByRole('button', { name: 'العربية' }).click();
    await expect(page.getByRole('heading', { name: 'لوحة التوزيع' })).toBeVisible();
    await expect(page.locator('html')).toHaveCSS('direction', 'ltr');
    const box = await stop.boundingBox();
    if (!box) throw new Error('not visible');
    expect(box).toEqual(english);

    await page.mouse.move(box.x + 60, box.y + 26);
    await page.mouse.down();
    await page.mouse.move(box.x + 144, box.y + 26, { steps: 6 }); // 30 minutes
    await page.mouse.up();
    await expect(stop).toHaveAccessibleName(/13:30/);
    await stop.focus();
    await page.keyboard.press('Shift+ArrowLeft');
    await expect(stop).toHaveAccessibleName(/13:15/);
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    await expect(stop).toHaveAccessibleName(/13:00/);
    await expect.poll(() => saved(page)).toEqual(before);

    await page.getByRole('link', { name: 'الطلبات' }).click();
    const [first, last] = [/^الطلب/, /^السائق/].map((name) =>
      page.getByRole('columnheader', { name }),
    );
    expect((await first?.boundingBox())?.x).toBeLessThan((await last?.boundingBox())?.x ?? 0);
  });
});

test('drop an order on a vehicle of the live map', async ({ page }) => {
  await page.goto('/map');
  const van = page
    .getByRole('region', { name: 'Live map' })
    .getByRole('button', { name: 'Van 09, Ines Duarte' });
  await page.getByRole('row', { name: /48221/ }).dragTo(van, { force: true });
  await expect(status(page)).toContainText('Order 48221 assigned to Ines Duarte');
  await expect(page.getByRole('row', { name: /48221/ })).toBeHidden();
});

test.describe('Operations Manager', () => {
  test.use({ storageState: stateOf('operations') });

  test('sees what needs someone, and gives it to a driver', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: '7 orders need you' })).toBeVisible();
    const list = page.getByRole('grid', { name: 'Orders that need you' });
    await expect(list.getByRole('row').first()).toContainText('no loading access');
    const drivers = page.getByRole('grid', { name: 'Drivers today' });
    const bay = list.getByRole('row', { name: /48225/ });

    await bay.dragTo(drivers.getByRole('row', { name: 'Joy Adeyemi' }));
    await expect(page.getByRole('status')).toContainText('Order 48225 assigned to Joy Adeyemi');
    await expect(bay).toBeHidden();
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(bay).toBeVisible();

    // The same by keyboard.
    await bay.click();
    await page.keyboard.press('ArrowRight'); // onto the drag button
    await page.keyboard.press('Enter');
    await expect(page.locator(':focus')).toHaveAccessibleName(/^Drop on/);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status')).toContainText('Order 48225 assigned to');
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(bay).toBeVisible();

    await list.getByRole('row', { name: /48224/ }).click();
    await expect(page.getByRole('complementary', { name: 'Order 48224' })).toBeVisible();
    await drivers.getByRole('button', { name: /Assign to Khalid Mansoor/ }).click();
    await expect(page.getByRole('status')).toContainText('assigned to Khalid Mansoor');
    await expect(page.getByRole('heading', { name: '6 orders need you' })).toBeVisible();
  });

  test('looks ahead in time', async ({ page }) => {
    await page.goto('/today');
    const ines = page.getByRole('row', { name: 'Ines Duarte' });
    await expect(ines).toContainText('At the depot');
    const time = page.getByRole('slider', { name: 'Time shown' });
    await time.press('PageUp');
    await expect(ines).toContainText('Unloading in Bur Dubai');
    await time.dblclick();
    await expect(time).toHaveAttribute('aria-valuetext', '10:40');
  });
});

// ---- Problems: here, because these tests change the same plan ----

const column = (page: Page, name: string) => page.getByRole('grid', { name, exact: true });

test.describe('Operations Manager', () => {
  test.use({ storageState: stateOf('operations') });

  test('hands a problem to a colleague, takes one, and cannot call it solved', async ({ page }) => {
    await page.goto('/problems');
    const deira = page.getByRole('row', { name: /48226/ });
    await deira.dragTo(column(page, 'Priya Nair'));
    await expect(status(page)).toHaveText('Priya Nair takes care of order 48226');
    await expect(column(page, 'Priya Nair').getByText('Deira, 48226')).toBeVisible();
    await deira.dragTo(column(page, 'Solved today'));
    await expect(status(page)).toHaveText(/^Not solved yet. Nobody drives it yet/);
    await page.goto('/today');
    await expect(page.getByRole('row', { name: /48226/ })).toContainText('Priya Nair takes care');
    await page.goto('/problems');
    await deira.dragTo(column(page, 'New'));
    await expect(status(page)).toHaveText('Nobody takes care of order 48226 now');

    const quoz = page.getByRole('row', { name: /48222/ });
    await quoz.getByRole('button', { name: 'I take it' }).click();
    await expect(column(page, 'You').getByText('Al Quoz, 48222')).toBeVisible();
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(column(page, 'New').getByText('Al Quoz, 48222')).toBeVisible();
  });
});

test.describe('Dispatcher', () => {
  test.use({ storageState: stateOf('dispatcher') });

  test('one click on the suggestion solves it, and the solver is named', async ({ page }) => {
    await page.goto('/problems');
    const bay = page.getByRole('row', { name: /48225/ });
    // The list notices a scroll one frame later; a person never clicks sooner than that.
    await bay.scrollIntoViewIfNeeded();
    await bay.getByRole('button', { name: 'I take it' }).click();
    await expect(column(page, 'You').getByText(/48225/)).toBeVisible();
    await bay.getByRole('button', { name: /^Give to / }).click();
    await expect(column(page, 'Solved today').getByText(/48225/)).toBeVisible();
    await expect(bay).toContainText('Priya Nair took care of it');
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(column(page, 'You').getByText(/48225/)).toBeVisible();
    await bay.dragTo(column(page, 'New'));
    await expect(column(page, 'New').getByText(/48225/)).toBeVisible();
    await page.reload(); // so the clean-up below does not take this back
  });
});
