import { test as base } from '@playwright/test';
import type { Page } from '@playwright/test';

export { expect } from '@playwright/test';

export const SHARP = { tag: '@sharp' };
const TINY = 0.2;
const SESSION = '__Host-ryujin';
const DRAW_NOTHING = "for (const draw of ['drawArrays', 'drawArraysInstanced', 'drawElements', 'drawElementsInstanced', 'drawRangeElements']) WebGL2RenderingContext.prototype[draw] = () => {};";

async function spareDrawing(page: Page): Promise<void> {
  await page.addInitScript((ratio) => Object.defineProperty(window, 'devicePixelRatio', { get: () => ratio }), TINY);
  await page.addInitScript({ content: DRAW_NOTHING });
  await page.route('**/assets/worker-*.js', async (route) => {
    const script = await route.fetch();
    await route.fulfill({ response: script, body: `${DRAW_NOTHING}\n${await script.text()}` });
  });
}

export const test = base.extend({
  page: async ({ page, context, baseURL }, use, { tags }) => {
    if (!tags.includes(SHARP.tag)) await spareDrawing(page);
    await use(page);
    if ((await context.cookies()).some(({ name }) => name === SESSION)) await context.request.delete('/api/me', { headers: { origin: baseURL! } });
  },
});
