import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import type { Browser } from '@playwright/test';
import { dragonIds } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import { createServer } from 'vite';

const FOLDER = 'docs/superpowers/captures/dragons';
const flags = process.argv.slice(2).filter((word) => word.startsWith('--'));
const asked = process.argv.slice(2).filter((word) => !word.startsWith('--')) as DragonId[];
const chosen = asked.length > 0 ? asked : dragonIds;
const channel = process.env['BROWSER_CHANNEL'];
const CACHE = `node_modules/.vite-portraits-${process.pid}`;
const server = await createServer({ root: 'packages/client', server: { port: 0, hmr: false }, cacheDir: `../../${CACHE}`, logLevel: 'error' });
await server.listen();
let browser: Browser | undefined;
try {
  browser = await chromium.launch(channel ? { channel } : {});
  const page = await browser.newPage();
  await page.goto(`${server.resolvedUrls!.local[0]}portraits.html`);
  await page.waitForFunction(() => 'portrait' in window);
  const ask = async (name: 'portrait' | 'lineup' | 'shadows' | 'greys', ids: DragonId[] = []): Promise<Buffer> => {
    const url = await page.evaluate(([call, dragons]) => (window as unknown as Record<string, (...ids: string[]) => Promise<string>>)[call]!(...dragons), [name, ids] as const);
    return Buffer.from(url.split(',')[1]!, 'base64');
  };
  const keep = (name: string, bytes: Buffer): void => {
    mkdirSync(FOLDER, { recursive: true });
    writeFileSync(`${FOLDER}/${name}.png`, bytes);
    console.log(`${FOLDER}/${name}.png`);
  };
  if (flags.includes('--shadows')) keep('shadows', await ask('shadows'));
  else if (flags.includes('--greys')) keep(`greys-${asked[0]!}`, await ask('greys', asked));
  else if (flags.includes('--lineup')) keep(asked[0]!, await ask('lineup', asked));
  else for (const id of chosen) {
    const bytes = await ask('portrait', [id]);
    writeFileSync(`packages/client/public/portraits/${id}.webp`, bytes);
    console.log(`${id}: ${Math.round(bytes.length / 1024)} KB`);
  }
} finally {
  await browser?.close();
  await server.close();
  rmSync(CACHE, { recursive: true, force: true });
}
