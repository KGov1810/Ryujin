import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const hexAt = (column: number, row: number) => ({ q: column - (row - (row & 1)) / 2, r: row });

async function open(page: Page): Promise<void> {
  await page.goto('/?debug');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page.locator('#toast')).toContainText('Glisse un dragon');
}

async function screenOf(page: Page, column: number, row: number) {
  return page.evaluate((hex) => window.ryujin!.game.screenOf(hex), hexAt(column, row));
}

async function dragTo(page: Page, dragon: string, column: number, row: number): Promise<void> {
  const card = (await page.locator(`[data-dragon=${dragon}]`).boundingBox())!;
  const target = await screenOf(page, column, row);
  await page.mouse.move(card.x + card.width / 2, card.y + card.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x, target.y + 30, { steps: 3 });
  await page.mouse.move(target.x, target.y, { steps: 2 });
  await page.mouse.up();
}

const skip = (page: Page, seconds: number) => page.evaluate((ticks) => window.ryujin!.game.skip(ticks), seconds * 20);

test('three dragons dragged onto the grass win the level', async ({ page }) => {
  await open(page);
  await dragTo(page, 'hibana', 3, 3);
  await expect(page.locator('[data-dragon=hibana]')).toHaveClass(/is-placed/);
  await expect(page.locator('#energy')).toHaveText('2');
  await skip(page, 24);
  await dragTo(page, 'okibi', 2, 3);
  await expect(page.locator('[data-dragon=okibi]')).toHaveClass(/is-placed/);
  await skip(page, 20);
  await dragTo(page, 'shizuku', 3, 7);
  await expect(page.locator('[data-dragon=shizuku]')).toHaveClass(/is-placed/);
  await skip(page, 400);
  await expect(page.locator('#result-title')).toHaveText('Victoire');
  await expect(page.locator('#result-code')).toHaveText(/^[0-9A-F]{8}$/);
  await page.getByRole('button', { name: 'Rejouer' }).click();
  await expect(page.locator('#lives')).toHaveText('20');
});

test('one badly placed dragon loses the level', async ({ page }) => {
  await open(page);
  await dragTo(page, 'shizuku', 6, 9);
  await skip(page, 400);
  await expect(page.locator('#result-title')).toHaveText('Défaite');
});

test('the path refuses a dragon and says why', async ({ page }) => {
  await open(page);
  await dragTo(page, 'okibi', 3, 2);
  await expect(page.locator('#toast')).toContainText('case d’herbe libre');
  await expect(page.locator('[data-dragon=okibi]')).not.toHaveClass(/is-placed/);
});

test('missing energy refuses a dragon and says why', async ({ page }) => {
  await open(page);
  await dragTo(page, 'okibi', 3, 3);
  await dragTo(page, 'hibana', 2, 5);
  await expect(page.locator('#toast')).toContainText('Pas assez d’énergie');
});

test('a tap selects, places, inspects and removes a dragon', async ({ page }) => {
  await open(page);
  await page.locator('[data-dragon=okibi]').click();
  const cell = await screenOf(page, 3, 3);
  await page.mouse.click(cell.x, cell.y);
  await expect(page.locator('[data-dragon=okibi]')).toHaveClass(/is-placed/);
  await page.mouse.click(cell.x, cell.y);
  await expect(page.locator('#details-name')).toHaveText('Okibi');
  await page.locator('#retreat').click();
  await expect(page.locator('[data-dragon=okibi]')).not.toHaveClass(/is-placed/);
  await expect(page.locator('#energy')).toHaveText('3');
});

test('pause freezes the battle and speed doubles it', async ({ page }) => {
  await open(page);
  await dragTo(page, 'okibi', 3, 3);
  await page.locator('#speed').click();
  await expect(page.locator('#speed')).toHaveText('×2');
  await page.locator('#pause').click();
  const before = await page.evaluate(() => window.ryujin!.game.battle.tick);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.ryujin!.game.battle.tick)).toBe(before);
  await page.locator('#resume').click();
  await expect.poll(() => page.evaluate(() => window.ryujin!.game.battle.tick)).toBeGreaterThan(before);
});
