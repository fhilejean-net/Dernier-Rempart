import { defineConfig, devices } from '@playwright/test';

const LIVE_URL = process.env.LIVE_URL;

// This config runs the regression suite against the deployed GitHub Pages build.
// Locally: LIVE_URL=https://fhilejean-net.github.io/Dernier-Rempart/ npx playwright test -c playwright.live.config.ts
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: /live\.spec\.ts/,
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: LIVE_URL ?? 'https://fhilejean-net.github.io/Dernier-Rempart/',
    trace: 'retain-on-failure',
    // WebKit rejects Chromium-only flags such as --autoplay-policy: keep launch
    // options per-project so Safari can actually start in CI.
  },
  projects: [
    {
      name: 'chromium-desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } },
    },
    {
      name: 'chromium-mobile',
      use: { ...devices['iPhone 13'], browserName: 'chromium', viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 },
    },
    {
      name: 'webkit-desktop',
      use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 720 } },
    },
    {
      name: 'webkit-mobile',
      use: { ...devices['iPhone 13'], browserName: 'webkit', viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 },
    },
  ],
});
