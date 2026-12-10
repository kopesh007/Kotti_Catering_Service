import { defineConfig, devices } from '@playwright/test';

const localUrl = 'http://127.0.0.1:4189';
const deployedUrl = process.env.KOTTI_BROWSER_ORIGIN;

export default defineConfig({
  testDir: './tests/browser',
  workers: 2,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: deployedUrl || localUrl,
    timezoneId: 'Asia/Kolkata',
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: deployedUrl ? undefined : {
    command: 'npm exec -- vite preview --host 127.0.0.1 --port 4189 --strictPort',
    url: localUrl,
  },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1920, height: 1080 } } },
    { name: 'desktop-firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1024, height: 768 } } },
    { name: 'compact-android', use: { ...devices['Pixel 7'], viewport: { width: 320, height: 640 } } },
    { name: 'iphone', use: devices['iPhone 13'] },
    { name: 'ipad-landscape', use: devices['iPad Mini landscape'] },
  ],
});
