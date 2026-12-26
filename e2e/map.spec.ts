import { expect, test } from '@playwright/test';
import { stateOf } from './people.ts';

test.use({ storageState: stateOf('dispatcher') });

test('follow a vehicle that moves, look back, and return to live', async ({ page }) => {
  await page.goto('/map');
  await expect(page.getByRole('heading', { name: '5 vehicles on the road' })).toBeVisible();
  const vehicles = page.getByRole('grid', { name: 'Vehicles' });
  const suresh = vehicles.getByRole('row', { name: /Suresh Pillai/ });
  await expect(suresh).toContainText('Ras Al Khor');
  const map = page.getByRole('region', { name: 'Live map' });
  const truck = map.getByRole('button', { name: 'Truck 1, Suresh Pillai' });
  await suresh.click();
  await expect(truck).toHaveAttribute('aria-pressed', 'true');
  await expect(map.getByRole('tooltip')).toContainText('Suresh Pillai');
  // Following keeps the truck in the middle of the map.
  const [a, b] = [await truck.boundingBox(), await map.boundingBox()];
  if (!a || !b) throw new Error('not visible');
  await expect
    .poll(async () => {
      const at = await truck.boundingBox();
      return Math.abs((at?.x ?? 0) + a.width / 2 - b.x - b.width / 2);
    })
    .toBeLessThan(6);

  const positions = async () => (await (await page.request.get('/api/positions')).json()).points;
  await expect
    .poll(async () => new Set((await positions()).map((p: { lon: number }) => p.lon)).size)
    .toBeGreaterThan(8);

  const time = page.getByRole('slider', { name: 'Look back' });
  await time.press('PageDown');
  await expect(page.getByText('6 min ago')).toBeVisible();
  await page.getByRole('button', { name: 'Back to now' }).click();
  await expect(page.getByText('Live', { exact: true })).toBeVisible();
});

test('select the orders of an area', async ({ page }) => {
  await page.goto('/map');
  const waiting = page.getByRole('grid', { name: 'Waiting orders' });
  const map = page.getByRole('region', { name: 'Live map' });
  await map.getByText('Deira').waitFor();
  const [deira, mamzar] = [
    await map.getByText('Deira').boundingBox(),
    await map.getByText('Al Mamzar').boundingBox(),
  ];
  if (!deira || !mamzar) throw new Error('not visible');
  await page.keyboard.down('Shift');
  await page.mouse.move(deira.x - 30, mamzar.y - 12);
  await page.mouse.down();
  await page.mouse.move(mamzar.x, deira.y, { steps: 5 });
  await page.mouse.move(mamzar.x + 90, deira.y + 34, { steps: 5 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(waiting.getByRole('row', { selected: true })).toHaveCount(2);
});
