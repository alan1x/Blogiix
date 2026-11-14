import { defineConfig, devices } from '@playwright/test';

const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  testDir: './tests',
  use: { baseURL: `http://127.0.0.1:4323${base}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npx --no-install astro preview --host 127.0.0.1 --port 4323',
    url: `http://127.0.0.1:4323${base}`,
    reuseExistingServer: false,
  },
});
