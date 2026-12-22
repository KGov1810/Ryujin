import { defineConfig, devices } from '@playwright/test';

const chromiumPath = process.env['CHROMIUM_PATH'];

export default defineConfig({
  testDir: 'e2e',
  timeout: 240_000,
  retries: process.env['CI'] ? 1 : 0,
  use: { baseURL: 'http://localhost:4173', screenshot: 'only-on-failure' },
  webServer: { command: 'npm run preview -w packages/client', url: 'http://localhost:4173', reuseExistingServer: true },
  projects: [
    {
      name: 'android',
      use: {
        ...devices['Pixel 7'],
        launchOptions: {
          args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
          ...(chromiumPath ? { executablePath: chromiumPath } : {}),
        },
      },
    },
    { name: 'iphone', use: { ...devices['iPhone 14'] }, testMatch: 'determinism.spec.ts' },
  ],
});
