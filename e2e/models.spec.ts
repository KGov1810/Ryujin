import type { Page } from '@playwright/test';
import { waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

async function placeOkibi(page: Page): Promise<void> {
  await waitForGame(page);
  await page.evaluate(() => {
    window.ryujin!.start(42);
    window.ryujin!.game.place('okibi', { q: 1, r: 3 });
  });
  await expect(page.locator('[data-dragon=okibi]')).toHaveClass(/is-placed/);
}

test('the game plays without the dragon models', async ({ page }) => {
  await page.route('**/models/**', (route) => route.abort());
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?debug&drawing=page');
  await placeOkibi(page);
  expect(errors).toEqual([]);
});

test('the security policy lets the dragon models load', async ({ page }) => {
  const blocked: string[] = [];
  page.on('console', (message) => {
    if (/Content Security Policy|Model .* is unavailable/.test(message.text())) blocked.push(message.text());
  });
  await page.goto('/?debug&drawing=page');
  await page.waitForLoadState('networkidle');
  await placeOkibi(page);
  expect(blocked).toEqual([]);
});

test('a dragon is drawn lighter from afar, and whole when the player zooms in', async ({ page }) => {
  await page.goto('/?debug&drawing=page');
  await placeOkibi(page);
  const triangles = () => page.evaluate(() => {
    const { views } = window.ryujin!.game as unknown as { views: Map<string, { statue: { mesh: { geometry: { index: { count: number } } } } | null }> };
    return (views.get('okibi')?.statue?.mesh.geometry.index.count ?? 0) / 3;
  });
  await expect.poll(async () => Math.round((await triangles()) / 1000)).toBe(5);
  await page.evaluate(() => window.ryujin!.game.zoomBy(10));
  await expect.poll(triangles).toBe(12_000);
});
