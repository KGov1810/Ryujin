import { test as base } from '@playwright/test';

export { expect } from '@playwright/test';

export const SHARP = { tag: '@sharp' };
const TINY = 0.2;
const SESSION = '__Host-ryujin';

export const test = base.extend({
  page: async ({ page, context, baseURL }, use, { tags }) => {
    if (!tags.includes(SHARP.tag)) await page.addInitScript((ratio) => Object.defineProperty(window, 'devicePixelRatio', { get: () => ratio }), TINY);
    await use(page);
    if ((await context.cookies()).some(({ name }) => name === SESSION)) await context.request.delete('/api/me', { headers: { origin: baseURL! } });
  },
});
