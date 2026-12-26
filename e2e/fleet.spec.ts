import { expect, type Page, test } from '@playwright/test';

// A company of its own, so the vehicles the board tests plan with stay where they are.
const PASSWORD = process.env.DEMO_PASSWORD ?? '';

/** Two new drivers and a new van, all of this test's own. */
async function start(page: Page) {
  const { request } = page;
  const answer = await request.post('/api/auth/sign-in/email', {
    headers: { origin: 'http://localhost:5173' },
    data: { email: 'company@jebelali.test', password: PASSWORD },
  });
  expect(answer.ok()).toBe(true);
  const now = Date.now();
  const names = [`${now} Ada`, `${now} Ben`] as const; // side by side in the list
  for (const name of names) {
    const email = `${name.replace(' ', '.').toLowerCase()}@jebelali.test`;
    await request.post('/api/people', {
      data: { name, email, role: 'driver', password: PASSWORD },
    });
  }
  await page.goto('/fleet');
  const van = `Van ${now}`;
  await page.getByRole('button', { name: 'Add vehicle' }).click();
  await page.getByLabel(/^Name/).fill(van);
  await page.getByLabel('It can carry, in kg').fill('900');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('status')).toHaveText(`${van} added`);
  await expect(page.getByRole('complementary')).toHaveCount(0); // its room goes to the lanes
  const drivers = page.getByRole('grid', { name: 'Drivers' });
  const [ada, ben] = names.map((name) => drivers.getByRole('row', { name }));
  if (!ada || !ben) throw new Error('No drivers');
  const yard = page.getByRole('grid', { name: 'Depot yard' });
  return { names, van, ada, ben, yard, it: yard.getByRole('row', { name: van }) };
}

test('a vehicle goes to a driver, changes hands, and ends in the workshop', async ({ page }) => {
  const { names, van, ada, ben, it } = await start(page);
  await ada.scrollIntoViewIfNeeded();
  await ben.scrollIntoViewIfNeeded();
  await page.waitForTimeout(100); // the list notices that it was scrolled
  await it.dragTo(ada);
  await expect(page.getByRole('status')).toHaveText(`${names[0]} drives ${van}`);
  await expect(ada).toContainText(van);
  await ada.dragTo(ben);
  await expect(ben).toContainText(van);
  await expect(ada).toContainText('No vehicle');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(ada).toContainText(van);

  const workshop = page.getByRole('grid', { name: 'Workshop' });
  await ada.dragTo(workshop);
  await expect(workshop.getByRole('row', { name: van })).toBeVisible();
  await expect(ada).toContainText('No vehicle');
});

test('stretch a shift, undo it, and give a day off', async ({ page }) => {
  const { names, ada } = await start(page);
  await ada.scrollIntoViewIfNeeded();
  const shift = page.getByRole('button', { name: new RegExp(`${names[0]} works \\d`) });
  await expect(shift).toHaveText('08:0017:00');
  const box = await shift.boundingBox();
  if (!box) throw new Error('not visible');
  const hour = box.width / 9;
  await page.mouse.move(box.x + box.width - 5, box.y + 14);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 5 + 2 * hour, box.y + 14, { steps: 6 });
  await page.mouse.up();
  await expect(shift).toHaveText('08:0019:00');
  await expect(page.getByRole('status')).toHaveText(`${names[0]} works 08:00 to 19:00`);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(shift).toHaveText('08:0017:00');

  const today = page.getByRole('button', { name: new RegExp(`${names[0]} works on`) }).first();
  await today.click();
  await expect(ada).toContainText('Day off');
  await page.getByRole('button', { name: new RegExp(`${names[0]} is off on`) }).click();
  await expect(ada).not.toContainText('Day off');
});
