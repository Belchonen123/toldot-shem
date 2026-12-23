import { defineConfig, devices } from '@playwright/test';
import os from 'node:os';
import path from 'node:path';

// End-to-end checks of the published build (docs/) in three browser engines
// and two phone profiles. Run with `npm run test:e2e` after `npm run build:pages`.
export default defineConfig({
  testDir: 'e2e',
  // Kept short and outside the project: Firefox and WebKit cannot save a download
  // when the folder's full path passes Windows' 260-character limit.
  outputDir: path.join(os.tmpdir(), 'toldot-shem-e2e'),
  timeout: 150_000,
  expect: { timeout: 20_000 },
  workers: 1,            // one study at a time: Sefaria limits bursts
  fullyParallel: false,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:5181/toldot-shem/', trace: 'off' },
  webServer: { command: 'node e2e/serve.mjs', url: 'http://localhost:5181/toldot-shem/', reuseExistingServer: true },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'iphone', use: { ...devices['iPhone 14'] } },
    { name: 'pixel', use: { ...devices['Pixel 7'] } },
  ],
});
