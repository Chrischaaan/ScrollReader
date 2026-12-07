import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4200/ScrollReader/',
    browserName: 'chromium',
  },
  webServer: {
    command: 'npm run serve -- --host=127.0.0.1 --port=4200',
    url: 'http://127.0.0.1:4200/ScrollReader/',
    reuseExistingServer: !process.env['CI'],
    timeout: 120_000,
  },
});
