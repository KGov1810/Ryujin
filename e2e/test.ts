import { test as base } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';

export { expect } from '@playwright/test';

export const SHARP = { tag: '@sharp' };
export const HASTY = { tag: '@hasty' };
const TINY = 0.2;
const UNHURRIED = 1000;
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

function spaceClicks(pause: number): void {
  const clicks = new WeakMap<Event, number>();
  const { get } = Object.getOwnPropertyDescriptor(Event.prototype, 'timeStamp')!;
  let last = 0;
  Object.defineProperty(MouseEvent.prototype, 'timeStamp', {
    get(this: MouseEvent): number {
      if (this.type !== 'click') return get!.call(this) as number;
      if (!clicks.has(this)) clicks.set(this, (last += pause));
      return clicks.get(this)!;
    },
  });
}

export const takeTime = (screen: BrowserContext | Page): Promise<unknown> => screen.addInitScript(spaceClicks, UNHURRIED);

export const test = base.extend({
  page: async ({ page, context, baseURL }, use, { tags }) => {
    if (!tags.includes(SHARP.tag)) await spareDrawing(page);
    if (!tags.includes(HASTY.tag)) await takeTime(page);
    await use(page);
    if ((await context.cookies()).some(({ name }) => name === SESSION)) await context.request.delete('/api/me', { headers: { origin: baseURL! } });
  },
});
