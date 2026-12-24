import { defineConfig, devices } from '@playwright/test';

/** Demo mode tests against the production build. The live mode tests have their own runner: npm run test:live */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  workers: 1,
  reporter: 'list',
  use: { baseURL: process.env.BASE_URL ?? 'http://localhost:3100', locale: 'en-GB', trace: 'retain-on-failure' },
  projects: process.env.LIVE
    ? [{ name: 'live', testMatch: 'live.spec.ts', use: devices['Desktop Chrome'] }]
    : [
        { name: 'desktop', testIgnore: ['live.spec.ts', 'mobile.spec.ts'], use: devices['Desktop Chrome'] },
        { name: 'mobile', testMatch: 'mobile.spec.ts', use: devices['Pixel 7'] },
      ],
  webServer: process.env.BASE_URL ? undefined : { command: 'npx next start -p 3100', url: 'http://localhost:3100', reuseExistingServer: true },
});
