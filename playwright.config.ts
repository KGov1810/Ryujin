import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { INVITATION } from './e2e/invitation.ts';

const chromiumPath = process.env['CHROMIUM_PATH'];
const port = process.env['E2E_PORT'] ?? '4173';
const state = (process.env['E2E_STATE'] ??= mkdtempSync(join(tmpdir(), 'ryujin-')));

export default defineConfig({
  testDir: 'e2e',
  timeout: 240_000,
  expect: { timeout: 15_000 },
  retries: process.env['CI'] ? 1 : 0,
  workers: process.env['CI'] ? 3 : 2,
  fullyParallel: true,
  use: { baseURL: `http://localhost:${port}`, screenshot: 'only-on-failure' },
  webServer: {
    command: `npm run dev -w packages/server -- --port ${port} --persist-to ${state} --var INVITE_CODE:${INVITATION}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
  },
  projects: [
    {
      name: 'android',
      use: {
        ...devices['Pixel 7'],
        deviceScaleFactor: 1,
        launchOptions: {
          args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
          ...(chromiumPath ? { executablePath: chromiumPath } : {}),
        },
      },
    },
    { name: 'iphone', use: { ...devices['iPhone 14'] }, testMatch: ['determinism.spec.ts', 'plates.spec.ts', 'scenery.spec.ts'] },
  ],
});
