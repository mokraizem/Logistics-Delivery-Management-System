import { expect, type Page, test } from '@playwright/test';
import { people, stateOf } from './people.ts';

async function signIn(page: Page, email: string) {
  await page.goto('/');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(process.env.DEMO_PASSWORD ?? '');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
}

for (const who of people)
  test(who, async ({ page }) => {
    await signIn(page, `${who}@${who === 'super' ? 'demo' : 'quoz'}.test`);
    await page.context().storageState({ path: stateOf(who) });
  });
