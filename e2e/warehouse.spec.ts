import { expect, type Page, test } from '@playwright/test';

/** A place of the picture where the mouse is on this package. */
async function find(page: Page, words: string) {
  const box = await page.locator('canvas').boundingBox();
  if (!box) throw new Error('No picture');
  for (let y = 0.3; y < 0.9; y += 0.05)
    for (let x = 0.06; x < 0.95; x += 0.02) {
      await page.mouse.move(box.x + box.width * x, box.y + box.height * y);
      if ((await page.getByRole('status').textContent())?.startsWith(words)) return box;
    }
  throw new Error(`${words} is not in the picture`);
}

test('receive, store, count and send on a package, with buttons and with the mouse', async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const answer = await page.request.post('/api/auth/sign-in/email', {
    headers: { origin: 'http://localhost:5173' },
    data: { email: 'company@jebelali.test', password: process.env.DEMO_PASSWORD },
  });
  expect(answer.ok()).toBe(true);
  const now = Date.now();
  const [first, second] = [`${now} North`, `${now} South`];
  const far = await page.request.post('/api/warehouses', {
    data: { name: second, town: 'Deira', racks: 1 },
  });
  expect(far.ok()).toBe(true);

  await page.goto('/warehouse');
  await page.getByRole('button', { name: 'Add warehouse' }).click();
  await page.getByLabel('Name', { exact: true }).fill(first);
  await page.getByLabel(/^Racks/).fill('2');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('button', { name: first }).click();
  await expect(page.getByRole('button', { name: first })).toContainText('0 of 24 shelves in use');

  await page.getByRole('button', { name: 'Expect a package' }).click();
  await page.getByLabel('What is it?').fill('Lamps');
  await page.getByLabel('Pieces').fill('8');
  await page.getByRole('button', { name: 'Save' }).click();
  const status = page.getByRole('status');
  await expect(status).toHaveText('Lamps saved');
  await page.getByRole('button', { name: 'Receive' }).click();
  await expect(status).toHaveText('Lamps: Incoming dock');
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('button', { name: 'Receive' }).click();
  await page.getByRole('button', { name: 'Store' }).click();
  await expect(status).toHaveText('Lamps: Shelf A1');

  // From the shelf to another one, drawn from the middle of the picture.
  const box = await find(page, 'Lamps, ');
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.62, box.y + box.height * 0.55, { steps: 8 });
  await expect(status).toHaveText(/^Shelf B\d+$/);
  const shelf = (await status.textContent()) ?? '';
  await page.mouse.up();
  await expect(status).toHaveText(`Lamps: ${shelf}`);
  await page.reload();
  await page.getByRole('button', { name: first }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Lamps' })).toContainText(
    shelf.replace('Shelf ', ''),
  ); // it was saved

  // Onto the tab of the other warehouse, and it is expected there.
  await find(page, 'Lamps, ');
  await page.mouse.down();
  const tab = page.getByRole('button', { name: second });
  const at = await tab.boundingBox();
  if (!at) throw new Error('No tab');
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(status).toHaveText(`Lamps: ${second}`);
  await tab.click();
  await expect(page.getByRole('listitem')).toContainText(`from ${first}`);

  await page.getByRole('button', { name: 'Receive' }).click();
  await page.getByRole('button', { name: 'Lamps' }).click();
  const panel = page.getByRole('complementary');
  await panel.getByLabel('Pieces').first().fill('5');
  await panel.getByRole('button', { name: 'Save' }).click();
  await expect(panel).toContainText('Counted: 8 before, 5 now');
  await panel.getByLabel('Move to').selectOption('Shelf A7');
  await expect(panel).toContainText('Put on shelf A7');
});
