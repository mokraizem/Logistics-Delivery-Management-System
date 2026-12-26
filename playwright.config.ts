import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  use: {
    baseURL: 'http://localhost:5173',
    locale: 'en-GB',
    timezoneId: 'Asia/Dubai',
    viewport: { width: 1440, height: 900 },
  },
  projects: [
    { name: 'sign in', testMatch: 'sign-in.setup.ts' },
    { name: 'app', testMatch: '*.spec.ts', dependencies: ['sign in'] },
  ],
});
