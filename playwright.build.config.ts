import { defineConfig, devices } from '@playwright/test';

/**
 * Pre-publication gate: the same browser matrix as the deployed site, but
 * against `npm run preview` of the build produced by the `checks` job.
 */
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: [/live\.spec\.ts/, /smoke\.spec\.ts/, /damage\.spec\.ts/, /stability\.spec\.ts/],
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run preview -- --port 4173',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
  projects: [
    {
      name: 'chromium-desktop',
      testMatch: [/live\.spec\.ts/, /smoke\.spec\.ts/, /damage\.spec\.ts/, /robustness\.spec\.ts/, /stability\.spec\.ts/],
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } },
    },
    // Mobile keeps the release gate on the short suite: boot, layout and a wave
    // on a phone viewport. The 15 s real-input scenarios need more frames than a
    // software-rendered phone-sized browser gives; they run in the informative
    // `chromium-mobile-full` project.
    {
      name: 'chromium-mobile',
      testMatch: [/smoke\.spec\.ts/],
      use: { ...devices['iPhone 13'], browserName: 'chromium', viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 },
    },
    {
      name: 'chromium-mobile-full',
      use: { ...devices['iPhone 13'], browserName: 'chromium', viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 },
    },
    // WebKit runs the short suites. The long real-input scenarios need a GPU
    // to stay under their timeouts in a software-rendered Safari; they run in
    // the non-blocking `webkit` job instead.
    {
      name: 'webkit-desktop',
      testMatch: [/smoke\.spec\.ts/, /damage\.spec\.ts/, /stability\.spec\.ts/],
      use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 720 } },
    },
    {
      name: 'webkit-mobile',
      testMatch: [/smoke\.spec\.ts/, /damage\.spec\.ts/],
      use: { ...devices['iPhone 13'], browserName: 'webkit', viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 },
    },
    {
      name: 'webkit-full',
      use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 720 } },
    },
  ],
});
