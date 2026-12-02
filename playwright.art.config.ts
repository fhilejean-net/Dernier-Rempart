import { defineConfig } from '@playwright/test';

/**
 * Budget gate: draw calls, triangles and palette, measured on the built bundle.
 * Runs against `npm run preview` so the numbers are the ones users download.
 */
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: /art-budget\.spec\.ts/,
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] },
  },
  webServer: {
    command: 'npm run preview -- --port 4173',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
