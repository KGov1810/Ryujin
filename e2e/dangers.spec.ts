import type { Page } from '@playwright/test';
import { buildableCells, describeCard, hexDistance, isScorched, LAVA, levelOf, LIGHTNING, sameHex, spiral, TIDE } from '@ryujin/sim';
import type { Biome, Card, DragonId, Hex, Level } from '@ryujin/sim';
import { waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const world = Array.from({ length: 3000 }, (_, index) => describeCard(spiral(index)));
const cardOf = (biome: Biome, den = false): Card => world.find((card) => card.biome === biome && card.den === den && card.rule === null)!;

async function open(page: Page, card: Card): Promise<Level> {
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await page.evaluate((hex) => {
    const { ryujin } = window;
    ryujin!.preview(hex);
    Object.assign(ryujin!.game.battle, { lives: 5000, energy: [99] });
  }, card.hex);
  return levelOf(card);
}

const place = (page: Page, dragon: DragonId, hex: Hex): Promise<void> => page.evaluate(({ dragon: id, hex: cell }) => void window.ryujin!.game.place(id, cell), { dragon, hex });

const skipTo = (page: Page, tick: number): Promise<void> =>
  page.evaluate((until) => {
    const { game } = window.ryujin!;
    game.paused = true;
    game.skip(until - game.battle.tick);
  }, tick);

const cardFor = (page: Page, dragon: DragonId) => page.locator(`[data-dragon=${dragon}]`);

test('the tide stops the dragon on the wet sand, and its card says so', async ({ page }) => {
  const level = await open(page, cardOf('reef'));
  const dry = buildableCells(level).find((hex) => !level.shoals!.some((shoal) => sameHex(shoal, hex)))!;
  await place(page, 'okibi', level.shoals![0]!);
  await place(page, 'hibana', dry);
  await skipTo(page, TIDE.first + 5);
  await expect(cardFor(page, 'okibi')).toHaveAttribute('data-halt', 'tide');
  await expect(cardFor(page, 'okibi')).toHaveAccessibleName(/arrêté par la marée$/);
  await expect(cardFor(page, 'hibana')).toHaveAttribute('data-halt', '');
  await skipTo(page, TIDE.first + TIDE.ticks);
  await expect(cardFor(page, 'okibi')).toHaveAttribute('data-halt', '');
});

test('the lava stops the dragon beside the road, not the one further away', async ({ page }) => {
  const level = await open(page, cardOf('volcano'));
  const step = 5;
  const tick = LAVA.first + step * LAVA.pace + 5;
  const [near, far] = [1, 2].map((away) => buildableCells(level).find((hex) => Math.min(...level.path.map((cell) => hexDistance(cell, hex))) === away && isScorched(level, hex, tick) === (away === 1))!);
  await place(page, 'okibi', near!);
  await place(page, 'hibana', far!);
  await skipTo(page, tick);
  await expect(cardFor(page, 'okibi')).toHaveAttribute('data-halt', 'lava');
  await expect(cardFor(page, 'hibana')).toHaveAttribute('data-halt', '');
});

test('the lightning is explained the first time it strikes a dragon', async ({ page }) => {
  const level = await open(page, cardOf('storm'));
  await place(page, 'okibi', level.rods![0]!);
  await skipTo(page, LIGHTNING.first);
  await expect(page.locator('#toast')).toHaveText('La foudre frappe ton dragon\u00a0: il attaque 2 fois plus vite\u00a0!');
});

test('the enemies out of the water and the cage bearer that come together are both explained, one after the other', async ({ page }) => {
  await open(page, cardOf('marsh'));
  const told = await page.evaluate(() => {
    const { game } = window.ryujin!;
    game.paused = true;
    const start = performance.now() + 10_000;
    performance.now = () => start + game.battle.tick * 50;
    const messages: [string, number][] = [];
    for (let tick = 0; tick < 1500; tick++) {
      game.skip(1);
      const message = document.getElementById('toast')!.textContent!;
      if (messages.at(-1)?.[0] !== message) messages.push([message, game.battle.tick]);
    }
    return messages;
  });
  const [ambush, cager] = ['sortent de l’eau', 'Porte-cages'].map((words) => told.findIndex(([message]) => message.includes(words)));
  expect(Math.min(ambush!, cager!)).toBeGreaterThanOrEqual(0);
  for (const [i, [, tick]] of told.slice(1).entries()) if (i >= Math.min(ambush!, cager!)) expect(tick - told[i]![1]).toBeGreaterThanOrEqual(79);
});

test('the harpooner sends a dragon back, and it is put down again for nothing', async ({ page }) => {
  const level = await open(page, cardOf('reef', true));
  const [first, second] = buildableCells(level).filter((hex) => !level.shoals!.some((shoal) => sameHex(shoal, hex)));
  await place(page, 'okibi', first!);
  const rangeSize = () => page.evaluate(() => window.ryujin!.game['reach'].object.count);
  await page.evaluate(() => window.ryujin!.game.inspect('okibi'));
  expect(await rangeSize()).toBeGreaterThan(5);
  await page.evaluate(() => {
    const { game } = window.ryujin!;
    game.paused = true;
    for (let tick = 0; tick < 12_000 && game.battle.returned.length === 0; tick++) game.skip(1);
    game.battle.energy[0] = 0;
  });
  await expect(page.locator('#toast')).toHaveText('Le harpon te renvoie Okibi\u00a0: repose-le, c’est gratuit\u00a0!');
  expect(await rangeSize()).toBe(0);
  await expect(page.locator('#boss')).toContainText('Le Harponneur');
  await expect(page.locator('#boss')).toContainText(/Harpon dans \d+ s/);
  const card = cardFor(page, 'okibi');
  await expect(card).not.toHaveClass(/is-placed/);
  await expect(card).toHaveClass(/is-ready/);
  await expect(card).toContainText('Reposer');
  await expect(card).toHaveAccessibleName(/^Reposer Okibi, gratuit/);
  await place(page, 'okibi', second!);
  await expect(card).toHaveClass(/is-placed/);
  await expect(card).not.toContainText('Reposer');
  expect(await page.evaluate(() => window.ryujin!.game.battle.energy[0])).toBe(0);
});

for (const [biome, name, skill] of [['volcano', 'Le Forgeron', /Armure dans \d+ s/], ['storm', 'Raiko', 'Il vole']] as const) {
  test(`${name} is announced with what he does`, async ({ page }) => {
    const level = await open(page, cardOf(biome, true));
    const boss = level.waves.at(-1)!.groups[0]!.enemy;
    await page.evaluate((kind) => {
      const { game } = window.ryujin!;
      game.paused = true;
      for (let tick = 0; tick < 12_000 && !game.battle.enemies.some((enemy) => enemy.kind === kind); tick++) game.skip(1);
    }, boss);
    await expect(page.locator('#boss')).toContainText(name);
    await expect(page.locator('#boss')).toContainText(skill);
  });
}
