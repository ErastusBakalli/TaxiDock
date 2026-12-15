import { defineConfig, devices } from '@playwright/test';

const channel = process.env.TAXIDOCK_TEST_BROWSER === 'msedge' ? 'msedge' : undefined;
const port = process.env.TAXIDOCK_TEST_PORT ?? '4173';
if (!/^\d+$/.test(port)) throw new Error('TAXIDOCK_TEST_PORT must be a numeric port.');
const baseURL = 'http://127.0.0.1:' + port;
export default defineConfig({
  testDir: './tests/e2e',
  workers: 2,
  use: { baseURL, trace: 'retain-on-failure', launchOptions: { args: ['--use-fake-device-for-media-stream'] } },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel } },
    { name: 'iphone-viewport', use: { ...devices['iPhone 15 Pro Max'], defaultBrowserType: 'chromium', channel, viewport: { width: 440, height: 956 } } },
    { name: 'android-viewport', use: { ...devices['Pixel 7'], channel } },
  ],
  webServer: {
    command: 'node node_modules/vite/bin/vite.js preview --configLoader runner --host 127.0.0.1 --strictPort --port ' + port,
    url: baseURL,
    reuseExistingServer: false,
  },
});
