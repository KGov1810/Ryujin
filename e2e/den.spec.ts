import type { Page } from '@playwright/test';
import type { Friend, Player } from '@ryujin/server/protocol';
import { canPlace, createBattle, describeCard, fromOffset, hexDistance, levelOf, neighbors, SANCTUARY, spiral } from '@ryujin/sim';
import type { Card, Hex } from '@ryujin/sim';
import { noQuests } from '../packages/client/test/players.ts';
import { openMap, tapPlace, waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const den = Array.from({ length: 700 }, (_, index) => describeCard(spiral(index))).find((card) => card.den && card.biome === 'forest')!;

function wayTo(target: Hex): Hex[] {
  const way: Hex[] = [];
  let at: Hex = SANCTUARY;
  while (hexDistance(at, target) > 1) {
    at = neighbors(at).sort((a, b) => hexDistance(a, target) - hexDistance(b, target))[0]!;
    way.push(at);
  }
  return way;
}

function freeCell(card: Card): Hex {
  const level = levelOf(card);
  const battle = createBattle(level, 1);
  return Array.from({ length: level.columns * level.rows }, (_, index) => fromOffset(index % level.columns, Math.trunc(index / level.columns)))
    .filter((hex) => canPlace(battle, 'okibi', hex) === 'ok' || canPlace(battle, 'okibi', hex) === 'energy')
    .sort((a, b) => Math.abs(a.r - level.rows / 2) - Math.abs(b.r - level.rows / 2))[0]!;
}

async function openAs(page: Page, player: Player, friends: Friend[]): Promise<void> {
  await page.route('**/api/me', (route) => route.fulfill({ json: player }));
  await page.route('**/api/friends', (route) => route.fulfill({ json: friends }));
  await page.goto('/?debug&drawing=page');
  await expect(page.locator('#player-name')).toHaveText(player.name);
  await openMap(page);
}

const explorer: Player = {
  name: 'Kévin',
  rank: 6,
  experience: 0,
  shards: 0,
  dragons: [{ id: 'okibi', rank: 6, experience: 0, fusions: 0, spares: 0 }],
  team: ['okibi'],
  sealed: 0,
  events: [],
  quests: noQuests,
  lesson: null,
  tips: [],
  eventsEndIn: 3_600_000,
  souls: [],
  won: wayTo(den.hex).map(({ q, r }) => [q, r]),
};

test('a den announces its boss on the map', async ({ page }) => {
  await openAs(page, explorer, []);
  await tapPlace(page, den.hex);
  await expect(page.locator('#sheet-title')).toHaveText('Tanière du Grand Veneur');
  await expect(page.locator('#sheet')).toContainText('+60');
  await expect(page.locator('#map-friends')).toBeHidden();
});

test('the net of the boss is removed with a tap on the dragon or on its card', async ({ page }) => {
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await page.evaluate(({ card, cell }) => {
    const ryujin = window.ryujin!;
    ryujin.preview(card);
    const { game } = ryujin;
    game.battle.lives = 5000;
    while (game.place('okibi', cell) === 'energy') game.skip(1);
  }, { card: den.hex, cell: freeCell(den) });
  const waitForNet = () =>
    page.evaluate(() => {
      const { game } = window.ryujin!;
      game.paused = false;
      for (let tick = 0; tick < 12_000 && !game.isHeld('okibi'); tick++) game.skip(1);
      game.paused = true;
      return game.isHeld('okibi');
    });
  const freed = () => page.evaluate(() => window.ryujin!.game.battle.stats.freed);

  expect(await waitForNet()).toBe(true);
  await expect(page.locator('#boss')).toBeVisible();
  await expect(page.locator('#boss')).toContainText('Le Grand Veneur');
  const card = page.locator('[data-dragon=okibi]');
  await expect(card).toContainText('Libérer');
  const at = await page.evaluate((cell) => window.ryujin!.game.screenOf(cell), freeCell(den));
  await page.locator('#scene').click({ position: at });
  await expect.poll(freed).toBe(1);
  await expect(card).not.toHaveClass(/is-held/);

  expect(await waitForNet()).toBe(true);
  await card.click();
  await expect.poll(freed).toBe(2);

  expect(await waitForNet()).toBe(true);
  const netsLeft = await page.evaluate(() => {
    const { game } = window.ryujin!;
    game.retreat('okibi');
    return game['nets'].object.children.length;
  });
  expect(netsLeft).toBe(0);
});

test('friends show on the map without revealing the lands around them', async ({ page }) => {
  const faraway = { q: 0, r: -40 };
  await openAs(page, explorer, [
    { name: 'Aiko', rank: 12, hex: faraway },
    { name: 'Ren', rank: 1, hex: null },
  ]);
  const button = page.getByRole('button', { name: '2 amis' });
  await button.click();
  const list = page.locator('#friends');
  await expect(list).toContainText('Kévin (toi)');
  await expect(list).toContainText('Niveau 12, difficulté 40');
  await expect(list).toContainText('au sanctuaire');
  await list.getByRole('button', { name: /Aiko/ }).click();
  await expect(list).toBeHidden();
  await expect(page.locator('#sheet-title')).toHaveText('Aiko');
  await expect(page.locator('#sheet-note')).toContainText('cachées par la brume');
  await expect(page.getByRole('button', { name: 'Combattre' })).toBeHidden();
  await tapPlace(page, faraway);
  await expect(page.locator('#sheet')).toBeHidden();
  await button.click();
  await list.getByRole('button', { name: /toi/ }).click();
  await tapPlace(page, den.hex);
  await expect(page.locator('#sheet-title')).toHaveText('Tanière du Grand Veneur');
});

test('friends stay within reach with the phone on its side', async ({ page }) => {
  await page.setViewportSize({ width: 780, height: 360 });
  await openAs(page, explorer, [{ name: 'Aiko', rank: 12, hex: { q: 1, r: 0 } }]);
  await page.getByRole('button', { name: '1 ami' }).click();
  await page.locator('#friends').getByRole('button', { name: /Aiko/ }).click();
  await expect(page.locator('#friends')).toBeHidden();
  await expect(page.locator('#sheet-title')).not.toHaveText('Aiko');
});
