import { expect, test } from '@playwright/test';

test('plan the stops of a driver: add, reorder, lock, take the best order, undo', async ({
  page,
}) => {
  const { request } = page;
  const answer = await request.post('/api/auth/sign-in/email', {
    headers: { origin: 'http://localhost:5173' },
    data: { email: 'company@jebelali.test', password: process.env.DEMO_PASSWORD },
  });
  expect(answer.ok()).toBe(true);
  // A driver, a van, a customer and a far day, all of this test's own.
  const now = Date.now();
  const day = '2028-02-01';
  const driver = `${now} Cem`;
  const person = {
    ...{ name: driver, email: `${now}.cem@jebelali.test` },
    ...{ role: 'driver', password: process.env.DEMO_PASSWORD },
  };
  expect((await request.post('/api/people', { data: person })).ok()).toBe(true);
  const people = await (await request.get('/api/people')).json();
  const { id: driverId } = people.find((p: { name: string }) => p.name === driver);
  await request.patch(`/api/drivers/${driverId}/shift`, { data: { from: 360, to: 1320 } });
  const van = { name: `Van ${now}`, capacity: 900, service: null };
  const { id: vanId } = await (await request.post('/api/vehicles', { data: van })).json();
  const move = {
    from: { driver: null, workshop: false },
    to: { driver: driverId, workshop: false },
  };
  expect((await request.post(`/api/vehicles/${vanId}/move`, { data: move })).ok()).toBe(true);
  for (const town of ['Jebel Ali', 'Deira', 'Business Bay']) {
    const order = {
      ...{ customer: `${now} Shop`, customerId: null, phone: '+971501234567', town, day },
      ...{ address: 'Shop 4', goods: '1 box', kg: 1, minutes: 15, from: 360, to: 1320 },
    };
    expect((await request.post('/api/orders', { data: order })).ok()).toBe(true);
  }

  await page.goto('/routes');
  await page.getByLabel('Day shown').fill(day);
  await page.getByRole('row', { name: driver }).click();
  const waiting = page.getByRole('grid', { name: 'Waiting orders' }).getByRole('row');
  const mine = waiting.filter({ hasText: `${now} Shop` });
  const stops = page.getByRole('grid', { name: 'Stops' }).getByRole('row');
  const towns = () =>
    stops.evaluateAll((rows) => rows.map((r) => r.querySelector('b')?.textContent));
  const saved = page.getByRole('status');
  for (const left of [2, 1, 0]) {
    await mine.first().getByRole('button', { name: /^Add/ }).click();
    await expect(mine).toHaveCount(left);
  }
  await expect(stops).toHaveCount(3);
  await expect(page.getByText('This is the best order of these stops.')).toBeVisible();
  const best = await towns();

  // The far south in between makes the day longer.
  const south = stops.filter({ hasText: 'Jebel Ali' });
  await south.dragTo(stops.nth(1), {
    targetPosition: { x: best[0] === 'Jebel Ali' ? 262 : 4, y: 60 },
  });
  await expect.poll(async () => (await towns())[1]).toBe('Jebel Ali');
  await expect(saved).toContainText(`New route for ${driver}`);
  await page.reload();
  await page.getByLabel('Day shown').fill(day);
  await page.getByRole('row', { name: driver }).click();
  await expect.poll(async () => (await towns())[1]).toBe('Jebel Ali');

  // A double click locks a stop; the button lets it go again.
  await south.locator('b').dblclick();
  await expect(south.getByRole('button', { name: 'Unlock this time' })).toBeVisible();
  const time = await south.locator('time').innerText();
  await south.getByRole('button', { name: 'Unlock this time' }).click();

  await page.getByRole('button', { name: 'Use the best order' }).click();
  await expect(page.getByText('This is the best order of these stops.')).toBeVisible();
  expect((await towns())[1]).not.toBe('Jebel Ali');
  await expect(south.locator('time')).not.toHaveText(time);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await towns())[1]).toBe('Jebel Ali');
  await expect(south.locator('time')).toHaveText(time);
});
