import type { Page } from '@playwright/test';
import { waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const PHONES = [{ width: 320, height: 568 }, { width: 393, height: 852 }, { width: 852, height: 393 }];
const MIN_TAP = 44;
const TITLES = ['Combat', 'Carte du monde', 'Tenkaku', 'Dragons', 'Âmes', 'Quêtes et partie'];

const handbook = (page: Page) => page.getByRole('dialog', { name: 'Guide' });
const chapter = (page: Page, title: string) => handbook(page).locator('details').filter({ has: page.getByRole('heading', { name: title, exact: true, level: 3 }) });
const openTitles = (page: Page) => handbook(page).locator('details[open] h3').allTextContents();

async function openGame(page: Page): Promise<void> {
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
}

test('the handbook opens from Home, even without a game, one chapter at a time', async ({ page }) => {
  await openGame(page);
  await expect(page.locator('#open-join')).toBeVisible();
  await page.getByRole('button', { name: 'Guide', exact: true }).click();
  await expect(handbook(page).locator('h3')).toHaveText(TITLES);
  expect(await openTitles(page)).toEqual([]);
  await chapter(page, 'Âmes').locator('summary').click();
  await expect(chapter(page, 'Âmes')).toContainText('Force Ses attaques et son pouvoir font 8\u00a0% de dégâts en plus.');
  await handbook(page).getByRole('button', { name: 'Retour' }).click();
  await expect(handbook(page)).toBeHidden();
  await page.getByRole('button', { name: 'Guide', exact: true }).click();
  expect(await openTitles(page)).toEqual([]);
});

test('the pause opens it on the battle, and finds the battle still stopped', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    const { game, start } = window.ryujin!;
    start(42);
    game.place('okibi', { q: 2, r: 3 });
  });
  await page.getByRole('button', { name: 'Pause' }).click();
  const tick = await page.evaluate(() => window.ryujin!.game.battle.tick);
  await page.locator('#pause-handbook').click();
  expect(await openTitles(page)).toEqual(['Combat']);
  await expect(chapter(page, 'Combat')).toContainText('Glisse sa carte sur une case libre');
  await page.keyboard.press('Escape');
  await expect(handbook(page)).toBeHidden();
  await expect(page.locator('#veil')).toBeVisible();
  expect(await page.evaluate(() => window.ryujin!.game.battle.tick)).toBe(tick);
  await page.getByRole('button', { name: 'Reprendre' }).last().click();
  await expect.poll(() => page.evaluate(() => window.ryujin!.game.battle.tick)).toBeGreaterThan(tick);
});

test('every chapter fits on every phone, and so do its two doors', async ({ page }) => {
  await openGame(page);
  for (const phone of PHONES) {
    await page.setViewportSize(phone);
    for (const link of await page.locator('.links .link:visible').all()) await expect(link).toBeInViewport({ ratio: 1 });
    expect((await page.locator('#open-handbook').boundingBox())!.height).toBeGreaterThanOrEqual(MIN_TAP);
    await page.locator('#open-handbook').click();
    for (const summary of await handbook(page).locator('summary').all()) {
      await summary.click();
      expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(MIN_TAP);
    }
    expect(await openTitles(page)).toEqual(TITLES);
    const cut = await handbook(page).evaluate((book) => [...book.querySelectorAll('h2, h3, h4, p, li')].filter((part) => part.scrollWidth > part.clientWidth + 1 || part.getBoundingClientRect().right > window.innerWidth).map((part) => part.textContent));
    expect(cut, `at ${phone.width}`).toEqual([]);
    await handbook(page).getByRole('button', { name: 'Retour' }).click();
  }
});
