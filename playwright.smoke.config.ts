import { defineConfig, devices } from '@playwright/test';

/**
 * Post-deployment smoke: a couple of seconds on the public URL, enough to prove
 * the published bundle boots, reports the expected commit and logs no error.
 */
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: /deployed\.spec\.ts/,
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 1,
  reporter: 'list',
  use: {
    baseURL: process.env.LIVE_URL ?? 'https://fhilejean-net.github.io/Dernier-Rempart/',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } }],
});
