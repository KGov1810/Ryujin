import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import type { Browser } from '@playwright/test';
import { dragonIds } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import { createServer } from 'vite';

const FOLDER = 'docs/superpowers/captures/spells';
const asked = process.argv.slice(2) as DragonId[];
const chosen = asked.length > 0 ? asked : dragonIds;
const channel = process.env['BROWSER_CHANNEL'];
const CACHE = `node_modules/.vite-spells-${process.pid}`;
const server = await createServer({ root: 'packages/client', server: { port: 0, hmr: false }, cacheDir: `../../${CACHE}`, logLevel: 'error' });
await server.listen();
let browser: Browser | undefined;
let failed = false;

function save(name: string, url: string): void {
  writeFileSync(`${FOLDER}/${name}.png`, Buffer.from(url.split(',')[1]!, 'base64'));
  console.log(`${FOLDER}/${name}.png`);
}

try {
  mkdirSync(FOLDER, { recursive: true });
  browser = await chromium.launch(channel ? { channel } : {});
  const page = await browser.newPage();
  page.on('console', (message) => {
    if (!['error', 'warning'].includes(message.type()) || /GPU stall|favicon/.test(message.text() + message.location().url)) return;
    if (message.type() === 'error') failed = true;
    console.error(message.text());
  });
  await page.goto(`${server.resolvedUrls!.local[0]}spells.html`);
  await page.waitForFunction(() => 'overview' in window);
  for (const id of chosen) save(id, await page.evaluate((dragon) => (window as unknown as { sheet(id: string): Promise<string> }).sheet(dragon), id));
  if (asked.length === 0) for (const [name, isGrey] of [['all', false], ['all-grey', true]] as const) save(name, await page.evaluate((grey) => (window as unknown as { overview(isGrey: boolean): Promise<string> }).overview(grey), isGrey));
} finally {
  await browser?.close();
  await server.close();
  rmSync(CACHE, { recursive: true, force: true });
}
if (failed) process.exitCode = 1;
