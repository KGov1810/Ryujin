import { test as base } from '@playwright/test';

export { expect } from '@playwright/test';

export const SHARP = { tag: '@sharp' };
const TINY = 0.2;

export const test = base.extend({
  page: async ({ page }, use, { tags }) => {
    if (!tags.includes(SHARP.tag)) await page.addInitScript((ratio) => Object.defineProperty(window, 'devicePixelRatio', { get: () => ratio }), TINY);
    await use(page);
  },
});
