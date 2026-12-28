import type { Page } from '@playwright/test';
import { forestEdge, formatFingerprint, parseRecording, replay, starterRanks } from '@ryujin/sim';
import { expect, test } from './test.ts';

const hexAt = (column: number, row: number) => ({ q: column - (row - (row & 1)) / 2, r: row });

async function open(page: Page): Promise<void> {
  await page.goto('/?debug&drawing=page');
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

const fightWithPowers = (page: Page, seconds: number) =>
  page.evaluate((ticks) => {
    const { game } = window.ryujin!;
    for (let tick = 0; tick < ticks && game.battle.status === 'running'; tick++) {
      if (game.battle.enemies.length >= 5) for (const { id } of [...game.battle.dragons]) game.unleash(id);
      game.skip(1);
    }
  }, seconds * 20);

test('three dragons and their powers win the level, and the server rules agree', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.ryujin!.start(42));
  await dragTo(page, 'hibana', 3, 3);
  await expect(page.locator('[data-dragon=hibana]')).toHaveClass(/is-placed/);
  await expect(page.locator('#energy')).toHaveText('2');
  await skip(page, 24);
  await dragTo(page, 'okibi', 2, 3);
  await expect(page.locator('[data-dragon=okibi]')).toHaveClass(/is-placed/);
  await skip(page, 20);
  await dragTo(page, 'shizuku', 3, 7);
  await expect(page.locator('[data-dragon=shizuku]')).toHaveClass(/is-placed/);
  await fightWithPowers(page, 400);
  await expect(page.locator('#result-title')).toHaveText('Victoire');
  const recording = parseRecording(await page.evaluate(() => JSON.parse(JSON.stringify(window.ryujin!.game.recording)) as unknown));
  const battle = replay(forestEdge, 42, starterRanks, recording!);
  expect(battle.status).toBe('won');
  await expect(page.locator('#result-code')).toHaveText(formatFingerprint(battle.fingerprint));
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
  await page.evaluate(() => (window.ryujin!.game.paused = true));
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
  await expect(page.locator('#details-name')).toHaveText('Okibi, niveau 1');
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

test('a placed dragon unleashes its power from its card, then recharges', async ({ page }) => {
  await open(page);
  await dragTo(page, 'okibi', 3, 3);
  const card = page.locator('[data-dragon=okibi]');
  await card.click();
  await expect(page.locator('#toast')).toContainText('Pas assez d’énergie');
  await page.evaluate(() => (window.ryujin!.game.battle.energy[0] = 40));
  await skip(page, 14);
  await expect(card).toHaveClass(/is-ready/);
  await expect(card).toContainText('Brasier');
  const looping = await card.evaluate((button) => button.getAnimations({ subtree: true })
    .map(({ effect }) => effect as KeyframeEffect)
    .filter((effect) => effect.getTiming().iterations === Infinity)
    .flatMap((effect) => effect.getKeyframes().flatMap(Object.keys)));
  expect(looping).toContain('opacity');
  expect(looping).not.toContain('boxShadow');
  await card.click();
  await expect(card).not.toHaveClass(/is-ready/);
  await expect(card.locator('.card-timer')).toHaveText(/^\d+$/);
  await page.evaluate(() => (window.ryujin!.game.paused = true));
  await card.click();
  await expect(page.locator('#toast')).toContainText('se recharge');
});

test('a charged power keeps its colour while no enemy is within its reach', async ({ page }) => {
  await open(page);
  await page.evaluate((ages) => {
    window.ryujin!.start(42);
    window.ryujin!.game.battle.ahead = -ages;
  }, 100_000);
  await dragTo(page, 'okibi', 3, 3);
  const card = page.locator('[data-dragon=okibi]');
  await expect(card).toHaveClass(/is-placed/);
  await expect(card).not.toHaveClass(/is-ready/);
  await page.evaluate(() => (window.ryujin!.game.battle.energy[0] = 40));
  await expect(card).toHaveClass(/is-ready/);
  expect(await page.evaluate(() => window.ryujin!.game.battle.enemies.length)).toBe(0);
  await card.click();
  await expect(page.locator('#toast')).toContainText('Aucun ennemi à portée');
  expect(await page.evaluate(() => window.ryujin!.game.battle.energy[0])).toBe(40);
});

test('the dragon sheet explains and fires the power', async ({ page }) => {
  await open(page);
  await dragTo(page, 'shizuku', 3, 3);
  await expect(page.locator('[data-dragon=shizuku]')).toHaveClass(/is-placed/);
  await page.evaluate((secondWave) => {
    const { game } = window.ryujin!;
    game.battle.energy[0] = 40;
    game.skip(secondWave - game.battle.tick);
  }, 26 * 20);
  const cell = await screenOf(page, 3, 3);
  await page.mouse.click(cell.x, cell.y);
  await expect(page.locator('#details-power')).toContainText('Déluge');
  await page.locator('#unleash').click();
  await expect(page.locator('[data-dragon=shizuku]')).not.toHaveClass(/is-ready/);
});
