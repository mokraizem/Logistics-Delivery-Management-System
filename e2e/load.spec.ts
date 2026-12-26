import { expect, type Page, test } from '@playwright/test';

/** A place of the picture where the mouse is on this piece. */
async function find(page: Page, piece: string) {
  const picture = page.locator('canvas');
  const box = await picture.boundingBox();
  if (!box) throw new Error('No picture');
  for (let y = 0.25; y < 0.85; y += 0.05)
    for (let x = 0.08; x < 0.95; x += 0.03) {
      const [px, py] = [box.x + box.width * x, box.y + box.height * y];
      await page.mouse.move(px, py);
      if ((await picture.getAttribute('title')) === piece) return { x: px, y: py, box };
    }
  throw new Error(`${piece} is not in the picture`);
}

test('load a van: turn, push, take out, drag, undo and pack again', async ({ page }) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { request } = page;
  const answer = await request.post('/api/auth/sign-in/email', {
    headers: { origin: 'http://localhost:5173' },
    data: { email: 'company@jebelali.test', password: process.env.DEMO_PASSWORD },
  });
  expect(answer.ok()).toBe(true);
  // A driver, a measured van and a day of this test's own.
  const now = Date.now();
  const day = '2028-03-01';
  const person = {
    ...{ name: `${now} Lea`, email: `${now}.lea@jebelali.test` },
    ...{ role: 'driver', password: process.env.DEMO_PASSWORD },
  };
  expect((await request.post('/api/people', { data: person })).ok()).toBe(true);
  const people = await (await request.get('/api/people')).json();
  const { id: driver } = people.find((p: { name: string }) => p.name === person.name);
  await request.patch(`/api/drivers/${driver}/shift`, { data: { from: 360, to: 1320 } });
  const van = {
    ...{ name: `Van ${now}`, capacity: 900, service: null },
    hold: { length: 300, width: 160, height: 180 },
  };
  const { id: vehicle } = await (await request.post('/api/vehicles', { data: van })).json();
  const free = { driver: null, workshop: false };
  await request.post(`/api/vehicles/${vehicle}/move`, {
    data: { from: free, to: { driver, workshop: false } },
  });
  const ids: number[] = [];
  for (const [i, pieces] of [1, 2].entries()) {
    const order = {
      ...{ customer: `${now} Shop`, customerId: null, phone: '+971501234567', town: 'Deira', day },
      ...{ address: 'Shop 4', goods: 'boxes', kg: 40, minutes: 15, from: 360, to: 1320 },
      size: { pieces, length: 80, width: 60, height: 60 },
    };
    const { id } = await (await request.post('/api/orders', { data: order })).json();
    ids.push(id);
    const slot = { driver: null, start: null, minutes: 15 };
    const change = {
      ...{ id, was: { ...slot, stage: 'waiting' } },
      to: { driver, start: 480 + i * 120, minutes: 15, hold: null },
    };
    const planned = await request.post('/api/board/plan', { data: { day, changes: [change] } });
    expect(planned.ok(), await planned.text()).toBe(true);
  }
  const [first, second] = ids;

  await page.goto('/load');
  await page.getByLabel('Day shown').fill(day);
  await page.getByRole('button', { name: van.name }).click();
  await expect(page.getByText('3 of 3 loaded')).toBeVisible();
  const status = page.getByRole('status');
  const piece = page.getByRole('button', { name: `Piece 1 of order ${first}` });

  // With buttons and keys.
  await piece.click();
  await page.getByRole('button', { name: 'Turn' }).click();
  await expect(status).toHaveText(`Piece 1 of order ${first} moved`);
  await piece.press('Delete');
  await expect(status).toHaveText(`Piece 1 of order ${first} is on the dock`);
  await expect(page.getByText('1 piece is on the dock')).toBeVisible();
  await page.reload();
  await page.getByLabel('Day shown').fill(day);
  await page.getByRole('button', { name: van.name }).click();
  await expect(page.getByText('1 piece is on the dock')).toBeVisible(); // it was saved

  // With the mouse: from the dock into the van.
  const at = await find(page, `Piece 1 of order ${first}`);
  await page.mouse.down();
  await page.mouse.move(at.box.x + at.box.width * 0.4, at.box.y + at.box.height * 0.5, {
    steps: 8,
  });
  await page.mouse.up();
  await expect(status).toHaveText(`Piece 1 of order ${first} moved`);
  await expect(page.getByText('3 of 3 loaded')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('1 piece is on the dock')).toBeVisible();
  await page.getByRole('button', { name: 'Pack again' }).click();
  await expect(page.getByText('3 of 3 loaded')).toBeVisible();

  // The first stop is behind the second when it stands at the cab.
  await expect(page.getByText('in the way')).toHaveCount(0);
  await page.getByLabel('Pieces loaded').fill('2');
  await expect(page.getByText('2 of 3 loaded')).toBeVisible();
  await expect(page.getByRole('button', { name: `Piece 2 of order ${second}` })).toBeVisible();
});
