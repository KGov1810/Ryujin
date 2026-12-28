import { canPlace, createBattle, describeCard, fromOffset, levelOf, neighbors, spiral, VIAL } from '@ryujin/sim';
import type { Card, Hex } from '@ryujin/sim';
import { waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const den = Array.from({ length: 4000 }, (_, index) => describeCard(spiral(index))).find((card) => card.den && card.biome === 'marsh')!;

const FLIGHT_FRAMES = 14;

function sideBySide(card: Card): [Hex, Hex] {
  const level = levelOf(card);
  const battle = createBattle(level, 1);
  const isFree = (hex: Hex): boolean => ['ok', 'energy'].includes(canPlace(battle, 'okibi', hex));
  const pairs = Array.from({ length: level.columns * level.rows }, (_, index) => fromOffset(index % level.columns, Math.trunc(index / level.columns))).filter(isFree).flatMap((hex) => neighbors(hex).filter(isFree).map((other): [Hex, Hex] => [hex, other]));
  return pairs.sort(([a], [b]) => Math.abs(a.r - level.rows / 2) - Math.abs(b.r - level.rows / 2))[0]!;
}

test('the vial of the marsh boss slows the dragons that stand together, and shows it until it ends', async ({ page }) => {
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await page.evaluate(({ card, cells }) => {
    const ryujin = window.ryujin!;
    ryujin.preview(card);
    const { game } = ryujin;
    Object.assign(game.battle, { lives: 5000, energy: [99] });
    for (const [i, dragon] of (['okibi', 'hibana'] as const).entries()) game.place(dragon, cells[i]!);
  }, { card: den.hex, cells: sideBySide(den) });
  const slowed = () => page.evaluate(() => {
    const { game } = window.ryujin!;
    return (['okibi', 'hibana'] as const).filter((id) => game['vials'].has(id) && (game['views'].get(id)?.['pace'] ?? 1) < 1);
  });

  const vial = await page.evaluate(() => {
    const { game } = window.ryujin!;
    game.paused = false;
    for (let tick = 0; tick < 12_000 && game.battle.stats.widestVial === 0; tick++) game.skip(1);
    game.paused = true;
    return { widest: game.battle.stats.widestVial, dulled: game.battle.dragons.map(({ dulled }) => dulled), isSeen: game['vials'].has('okibi') };
  });
  expect(vial).toEqual({ widest: 2, dulled: [2 * VIAL.ticks, 2 * VIAL.ticks], isSeen: false });
  await expect(page.locator('#toast')).toHaveText('La fiole ralentit Okibi et Hibana\u00a0: écarte tes dragons\u00a0!');
  await expect(page.locator('#boss')).toBeVisible();
  await expect(page.locator('#boss')).toContainText('Fiole dans');
  await expect(page.locator('#boss')).not.toContainText('Le Grand Veneur');
  const cards = ['okibi', 'hibana', 'shizuku'].map((id) => page.locator(`[data-dragon=${id}]`));
  for (const card of cards.slice(0, 2)) {
    await expect(card).toHaveClass(/is-dulled/);
    await expect(card).toHaveAccessibleName(/ralenti par la fiole$/);
  }
  await expect(cards[2]!).not.toHaveClass(/is-dulled/);

  await page.evaluate((frames) => {
    const { game } = window.ryujin!;
    let now = performance.now();
    game.frame(now);
    game.paused = false;
    for (let i = 0; i < frames; i++) game.frame((now += 50));
    game.paused = true;
    game['previousFrame'] = performance.now();
  }, FLIGHT_FRAMES);
  expect(await slowed()).toEqual(['okibi', 'hibana']);
  await page.evaluate(() => window.ryujin!.game.retreat('hibana'));
  await expect.poll(slowed).toEqual(['okibi']);
  await expect(cards[1]!).not.toHaveClass(/is-dulled/);
  await page.evaluate(() => {
    const { game } = window.ryujin!;
    while (game.battle.dragons[0]!.dulled > 0) game.skip(1);
  });
  await expect.poll(slowed).toEqual([]);
  await expect(cards[0]!).not.toHaveClass(/is-dulled/);

  const flasks = await page.evaluate(() => {
    const { game } = window.ryujin!;
    const flask = game['vials']['flask'];
    const from = game.stage.scene.position.clone();
    game['vials'].cast(['okibi'], from, from);
    game['vials'].update(game.battle, 0, 0.1, 1, () => 0);
    const flying = flask.visible;
    game.restart(1, game.battle.ranks);
    return [flying, flask.visible];
  });
  expect(flasks).toEqual([true, false]);
});

test('no shader is compiled when the marsh shows its enemies, its broken cages and its vials', async ({ page }) => {
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  const compiled = await page.evaluate(({ card, cells }) => {
    const ryujin = window.ryujin!;
    ryujin.preview(card);
    const { game } = ryujin;
    const { renderer } = game.stage;
    let now = performance.now() + 1000;
    const play = (frames: number): void => {
      for (let i = 0; i < frames; i++) game.frame((now += 50));
    };
    const linked = (): number => renderer.info.programs!.length;
    Object.assign(game.battle, { lives: 5000, energy: [99] });
    for (const [i, dragon] of (['okibi', 'hibana'] as const).entries()) game.place(dragon, cells[i]!);
    game.paused = false;
    play(3);
    const before = linked();
    const met = new Set<string>();
    const show = (kind: 'cager' | 'apothecary', born: number): void => {
      const [first] = game.battle.enemies;
      game.battle.enemies = [{ ...first!, id: 900 + met.size, kind, route: 'path', progress: 6000, health: 1e8, maxHealth: 1e8, born }];
      play(2);
      met.add(game.battle.enemies[0]!.kind);
    };
    while (game.battle.enemies.length === 0) game.skip(1);
    show('cager', game.battle.tick);
    game.battle.enemies[0]!.health = 0;
    play(6);
    show('apothecary', game.battle.tick - 79);
    play(30);
    return { met: [...met], hasSplash: game['vials'].has('okibi'), added: linked() - before };
  }, { card: den.hex, cells: sideBySide(den) });
  expect(compiled).toEqual({ met: ['cager', 'apothecary'], hasSplash: true, added: 0 });
});
