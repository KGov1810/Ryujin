import type { Page } from '@playwright/test';
import type { Player } from '@ryujin/server/protocol';
import { describeCard, hexDistance, isReachable, neighbors, sameHex, SANCTUARY, spiral } from '@ryujin/sim';
import type { Hex } from '@ryujin/sim';
import { noQuests } from '../packages/client/test/players.ts';
import { waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const team = ['okibi', 'shizuku', 'hibana'] as const;
const won: Hex[] = [{ q: 1, r: 0 }, { q: 2, r: 0 }, { q: 0, r: 1 }];
const player: Player = { name: 'Kévin', rank: 3, experience: 0, shards: 0, dragons: team.map((id) => ({ id, rank: 3, experience: 0, fusions: 0, spares: 0 })), team: [...team], sealed: 0, events: [], quests: noQuests, lesson: null, tips: [], eventsEndIn: 3_600_000, souls: [], won: won.map(({ q, r }) => [q, r]) };
const tower = { q: 1, r: 1 };
const next = { q: 2, r: -1 };
const sheet = (page: Page) => page.locator('#sheet');

const spotOf = (page: Page, hex: Hex) =>
  page.evaluate(async (cell) => {
    for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame);
    return window.ryujin!.game.map.screenOf(cell);
  }, hex);

async function settle(page: Page, hex = tower): Promise<{ x: number; y: number }> {
  let at = await spotOf(page, hex);
  await expect.poll(async () => {
    const before = at;
    await page.waitForTimeout(150);
    at = await spotOf(page, hex);
    return Math.hypot(at.x - before.x, at.y - before.y);
  }).toBeLessThan(0.1);
  return at;
}

async function touch(page: Page, hex: Hex): Promise<void> {
  await page.locator('#scene').click({ position: await settle(page, hex) });
}

async function openMap(page: Page, me = player): Promise<void> {
  await page.route('**/api/me', (route) => route.fulfill({ json: me }));
  await page.route('**/api/friends', (route) => route.fulfill({ json: [] }));
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await expect(page.locator('body')).toHaveAttribute('data-account', 'member');
  await page.locator('#play').click();
  await expect(page.locator('#map-top')).toBeVisible();
}

test('the map opens alone, and a tower shows its card', async ({ page }) => {
  expect([tower, next].every((hex) => isReachable(hex, (cell) => won.some((place) => sameHex(place, cell))))).toBe(true);
  await openMap(page);
  await settle(page);
  await expect(sheet(page)).toBeHidden();
  await touch(page, tower);
  await expect(sheet(page)).toBeVisible();
  await expect(page.locator('#sheet-level')).toContainText(`Difficulté ${describeCard(tower).difficulty}`);
  await touch(page, next);
  await expect(sheet(page)).toBeVisible();
  expect(await page.evaluate(() => window.ryujin!.atlas.chosen!.hex)).toEqual(next);
});

test('a card says when it moves the quests of the day', async ({ page }) => {
  const { difficulty } = describeCard(tower);
  const asking = (wanted: number, progress = 0): Player => ({ ...player, quests: { ...noQuests, daily: [{ id: 'explorer', dragon: null, goal: 3, difficulty: wanted, progress }] } });
  for (const [me, isUseful] of [[asking(difficulty), true], [asking(difficulty + 1), false], [asking(difficulty, 3), false]] as const) {
    await openMap(page, me);
    await touch(page, tower);
    await expect(sheet(page)).toContainText('éclats');
    await expect(page.locator('#sheet-quests')).toBeVisible({ visible: isUseful });
  }
});

test('the card closes with its cross, a second touch, a touch in the mist or a move of the map', async ({ page }) => {
  await openMap(page);
  await touch(page, tower);
  await page.getByRole('button', { name: 'Fermer' }).click();
  await expect(sheet(page)).toBeHidden();
  await touch(page, tower);
  await expect(sheet(page)).toBeVisible();
  await touch(page, tower);
  await expect(sheet(page)).toBeHidden();
  await touch(page, tower);
  await expect(sheet(page)).toBeVisible();
  await page.mouse.move(200, 200);
  await page.mouse.down();
  await page.mouse.move(205, 203);
  await expect(sheet(page)).toBeVisible();
  await page.mouse.move(240, 240, { steps: 4 });
  await page.mouse.up();
  await expect(sheet(page)).toBeHidden();
  expect(await page.evaluate(() => window.ryujin!.atlas.chosen)).toBeNull();
  await touch(page, tower);
  await expect(sheet(page)).toBeVisible();
  const mist = await page.evaluate(() => {
    const { map } = window.ryujin!.game;
    const spots = Array.from({ length: 400 }, (_, i) => ({ x: 20 + (i % 10) * 40, y: 130 + Math.trunc(i / 10) * 20 }));
    return spots.find(({ x, y }) => {
      const hex = map.hexAt(x, y);
      return document.elementFromPoint(x, y)?.id === 'scene' && hex && map.placeAt(hex) === 'hidden';
    });
  });
  await page.locator('#scene').click({ position: mist! });
  await expect(sheet(page)).toBeHidden();
});

test('opening the card moves the map only when it would hide the tower', async ({ page }) => {
  await openMap(page);
  await settle(page);
  const height = page.viewportSize()!.height;
  await page.evaluate((cell) => window.ryujin!.game.map.glideTo(cell, true), tower);
  const middle = await settle(page);
  await page.mouse.move(200, 200);
  await page.mouse.down();
  await page.mouse.move(200, 200 + 180 - middle.y, { steps: 5 });
  await page.mouse.up();
  const high = await settle(page);
  expect(high.y).toBeLessThan(height * 0.3);
  await touch(page, tower);
  await expect(sheet(page)).toBeVisible();
  const still = await settle(page);
  expect(Math.hypot(still.x - high.x, still.y - high.y)).toBeLessThan(2);
  await page.getByRole('button', { name: 'Fermer' }).click();
  await page.mouse.move(200, 200);
  await page.mouse.down();
  await page.mouse.move(200, 200 + height * 0.72 - still.y, { steps: 5 });
  await page.mouse.up();
  await touch(page, tower);
  await expect(sheet(page)).toBeVisible();
  const lifted = await settle(page);
  expect(lifted.y).toBeLessThan((await sheet(page).boundingBox())!.y - 30);
  expect(lifted.y).toBeGreaterThan(110);
});

test('the card is still there after choosing the team', async ({ page }) => {
  await openMap(page);
  await touch(page, tower);
  await page.locator('#open-squad').click();
  await expect(page.locator('#squad')).toBeVisible();
  await page.locator('#squad-done').click();
  await expect(sheet(page)).toBeVisible();
  expect(await page.evaluate(() => window.ryujin!.atlas.chosen!.hex)).toEqual(tower);
  await page.locator('#map-home').click();
  await page.locator('#play').click();
  await expect(page.locator('#map-top')).toBeVisible();
  await expect(sheet(page)).toBeHidden();
});

test('coming back from the team or turning the phone keeps the tower in sight', async ({ page }) => {
  await openMap(page);
  await touch(page, tower);
  await expect(sheet(page)).toBeVisible();
  const before = await settle(page);
  await page.locator('#open-squad').click();
  await page.locator('#squad-done').click();
  await expect(sheet(page)).toBeVisible();
  const after = await settle(page);
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(2);
  const { width, height } = page.viewportSize()!;
  for (const [wide, high] of [[812, 375], [width, height]] as const) {
    await page.setViewportSize({ width: wide, height: high });
    const { x, y } = await settle(page);
    const box = (await sheet(page).boundingBox())!;
    expect(x).toBeGreaterThan(20);
    expect(wide === 812 ? x : y).toBeLessThan(wide === 812 ? box.x - 20 : box.y - 20);
  }
});

test('the tallest card fits small phones, with its cross at hand', async ({ page }) => {
  const tall = Array.from({ length: 600 }, (_, place) => describeCard(spiral(place))).find(({ rule, challenge, difficulty }) => rule === 'fury' && challenge === 'burst' && difficulty > 5)!;
  const way = neighbors(tall.hex).sort((a, b) => hexDistance(a, SANCTUARY) - hexDistance(b, SANCTUARY))[0]!;
  await openMap(page, { ...player, rank: tall.difficulty, won: [[way.q, way.r]], events: [{ hex: tall.hex, event: 'spirits' }] });
  for (const [width, height] of [[320, 568], [812, 375]] as const) {
    await page.setViewportSize({ width, height });
    await page.locator('#map-events button').click();
    await expect(page.locator('#sheet-event')).toBeVisible();
    await expect(page.locator('#sheet-rule')).toBeVisible();
    expect(await sheet(page).evaluate((panel) => panel.scrollHeight - panel.clientHeight), `${width}×${height}`).toBeLessThanOrEqual(1);
    await expect(page.locator('#explore')).toBeInViewport({ ratio: 1 });
    await page.getByRole('button', { name: 'Fermer' }).click();
    await expect(sheet(page)).toBeHidden();
  }
});

test('the keyboard opens the next card without the map', async ({ page }) => {
  await openMap(page);
  const next = page.getByRole('button', { name: 'Carte conseillée' });
  await expect(next).toHaveCSS('clip-path', 'inset(50%)');
  await page.locator('#map-home').focus();
  await page.keyboard.press('Tab');
  await expect(next).toBeFocused();
  await expect(next).toHaveCSS('clip-path', 'none');
  await page.keyboard.press('Enter');
  await expect(sheet(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Combattre' })).toBeFocused();
});

test('a new player learns that towers can be touched', async ({ page }) => {
  await openMap(page, { ...player, won: [] });
  await expect(page.locator('#toast')).toHaveText('Touche une tour pour voir sa carte.');
  const width = page.viewportSize()!.width;
  for (const hex of [{ q: 1, r: 0 }, { q: -1, r: 0 }]) {
    const { x } = await settle(page, hex);
    expect(Math.min(x, width - x)).toBeGreaterThan(35);
  }
});
