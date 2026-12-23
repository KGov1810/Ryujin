import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import type { Browser } from '@playwright/test';
import { dragonIds } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import { createServer } from 'vite';

const asked = process.argv.slice(2) as DragonId[];
const chosen = asked.length > 0 ? asked : dragonIds;
const channel = process.env['BROWSER_CHANNEL'];
const server = await createServer({ root: 'packages/client', server: { port: 5199, strictPort: true }, logLevel: 'error' });
await server.listen();
let browser: Browser | undefined;
try {
  browser = await chromium.launch(channel ? { channel } : {});
  const page = await browser.newPage();
  await page.goto('http://localhost:5199/portraits.html');
  await page.waitForFunction(() => 'portrait' in window);
  for (const id of chosen) {
    const url = await page.evaluate((dragon) => (window as unknown as { portrait(id: string): Promise<string> }).portrait(dragon), id);
    const bytes = Buffer.from(url.split(',')[1]!, 'base64');
    writeFileSync(`packages/client/public/portraits/${id}.webp`, bytes);
    console.log(`${id}: ${Math.round(bytes.length / 1024)} KB`);
  }
} finally {
  await browser?.close();
  await server.close();
}
