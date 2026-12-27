import type { Page } from '@playwright/test';
import type { Player } from '@ryujin/server/protocol';
import { biomeAt, describeCard, hexDistance, isReachable, neighbors, SANCTUARY, sameHex, spiral } from '@ryujin/sim';
import type { Biome, Hex } from '@ryujin/sim';
import { noQuests } from '../packages/client/test/players.ts';
import { openMap, tapPlace } from './explorer.ts';
import { expect, SHARP, test } from './test.ts';

const places = Array.from({ length: 220 }, (_, place) => spiral(place));
const within = (radius: number): Hex[] => places.filter((hex) => hexDistance(hex, SANCTUARY) <= radius);
const home = within(5);
const grove = within(3);
const isOpen = (hex: Hex, won: readonly Hex[] = home): boolean => isReachable(hex, (cell) => won.some((place) => sameHex(place, cell)));
const isFar = (hex: Hex, won: readonly Hex[] = home): boolean => !isOpen(hex, won) && !won.some((place) => sameHex(place, hex)) && neighbors(hex).some((near) => isOpen(near, won));
const isPlain = (hex: Hex): boolean => !describeCard(hex).den && describeCard(hex).rule === null;

const playerWith = (won: readonly Hex[]): Player => ({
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
  won: won.map(({ q, r }) => [q, r]),
});

async function openAs(page: Page, won: readonly Hex[]): Promise<void> {
  await page.route('**/api/me', (route) => route.fulfill({ json: playerWith(won) }));
  await page.route('**/api/friends', (route) => route.fulfill({ json: [] }));
  await page.goto('/?debug&drawing=page');
  await expect(page.locator('#player-name')).toHaveText('Kévin');
  await openMap(page);
  await expect.poll(() => page.evaluate(() => window.ryujin!.game.map.rises !== null), { timeout: 30_000 }).toBe(true);
}

const groundAt = (page: Page, hex: Hex): Promise<number[]> =>
  page.evaluate((cell) => {
    const { map, stage } = window.ryujin!.game;
    map.glideTo(cell, true);
    for (let step = 0; step < 6; step++) map.update(0, 0, true);
    const hidden = map.object.children.flatMap(({ children }) => children.slice(1)).filter(({ visible }) => visible);
    for (const node of hidden) node.visible = false;
    stage.isBlank = true;
    stage.render(map.camera, 0);
    for (const node of hidden) node.visible = true;
    const { x, y } = map.screenOf(cell);
    const gl = stage.renderer.getContext();
    const scale = gl.drawingBufferWidth / window.innerWidth;
    const side = Math.round(70 * scale);
    const pixels = new Uint8Array(side * side * 4);
    gl.readPixels(Math.round(x * scale - side / 2), Math.round(gl.drawingBufferHeight - y * scale - side / 2), side, side, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    return [0, 1, 2].map((channel) => pixels.filter((_, i) => i % 4 === channel).reduce((sum, value) => sum + value, 0) / (side * side) / 255);
  }, hex);

const blueness = ([red, , blue]: number[]): number => blue! - red!;

test('the card of a marsh place names the marsh and explains its mud', async ({ page }) => {
  await openAs(page, home);
  await tapPlace(page, places.find((hex) => isOpen(hex) && biomeAt(hex) === 'marsh' && isPlain(hex))!);
  await expect(page.locator('#sheet-title')).toContainText('au marais');
  await expect(page.locator('#sheet-ground')).toContainText('Eaupeu de cases, et des ennemis en sortent');
  await openAs(page, grove);
  await tapPlace(page, places.find((hex) => isOpen(hex, grove) && isPlain(hex))!);
  await expect(page.locator('#sheet-title')).toContainText('en forêt');
  await expect(page.locator('#sheet-ground')).toBeHidden();
});

test('a den and the unknown lands say that they are in the marsh', async ({ page }) => {
  await openAs(page, home);
  const choose = (wanted: (hex: Hex) => boolean): Promise<void> => page.evaluate((hex) => window.ryujin!.atlas.choose(hex), places.find(wanted)!);
  await choose((hex) => isOpen(hex) && biomeAt(hex) === 'marsh' && describeCard(hex).den);
  await expect(page.locator('#sheet-title')).toHaveText('Tanière de l’Apothicaire');
  await expect(page.locator('#sheet-note')).toContainText('sa fiole ralentit un dragon, et plus longtemps ceux qui sont côte à côte');
  await choose((hex) => isFar(hex) && biomeAt(hex) === 'marsh' && describeCard(hex).den);
  await expect(page.locator('#sheet-title')).toHaveText('Tanière de l’Apothicaire');
  await choose((hex) => isFar(hex) && biomeAt(hex) === 'marsh' && !describeCard(hex).den);
  await expect(page.locator('#sheet-title')).toHaveText('Marais inconnu');
  await openAs(page, grove);
  await choose((hex) => isFar(hex, grove));
  await expect(page.locator('#sheet-title')).toHaveText('Terre inconnue');
});

test('the tallest cards of every land fit small phones', async ({ page }) => {
  const world = Array.from({ length: 4000 }, (_, place) => describeCard(spiral(place)));
  const tall = (['marsh', 'reef', 'volcano', 'storm'] as const).flatMap((land) => [
    world.find(({ biome, rule, challenge }) => biome === land && rule === 'fury' && ['burst', 'toppled'].includes(challenge))!,
    world.find(({ biome, den }) => biome === land && den)!,
  ]);
  await openAs(page, home);
  for (const [width, height] of [[320, 568], [812, 375]] as const) {
    await page.setViewportSize({ width, height });
    for (const { hex, den, biome } of tall) {
      await page.evaluate(({ hex: cell, isPlain: plain }) => {
        const { atlas, game } = window.ryujin!;
        game.map.explore([[cell.q + 1, cell.r]], 6, 1, plain ? [{ hex: cell, event: 'spirits' }] : []);
        atlas.choose(cell);
      }, { hex, isPlain: !den });
      for (const part of den ? ['ground'] : ['event', 'rule', 'ground']) await expect(page.locator(`#sheet-${part}`)).toBeVisible();
      expect(await page.locator('#sheet').evaluate((panel) => panel.scrollHeight - panel.clientHeight), `${biome} ${width}×${height}`).toBeLessThanOrEqual(1);
      await expect(page.locator('#explore')).toBeInViewport({ ratio: 1 });
    }
  }
});

test('the marsh is told from the forest at first sight, even through the mist', SHARP, async ({ page }) => {
  const look = async (won: readonly Hex[], biome: Biome): Promise<number[]> => {
    await openAs(page, won);
    const shades: number[] = [];
    for (const isSeen of [isOpen, isFar]) {
      const shown = places.filter((hex) => isSeen(hex, won) && biomeAt(hex) === biome).slice(0, 4);
      expect(shown.length).toBeGreaterThan(1);
      let sum = 0;
      for (const hex of shown) sum += blueness(await groundAt(page, hex));
      shades.push(sum / shown.length);
    }
    return shades;
  };
  const [damp, dry] = [await look(home, 'marsh'), await look(grove, 'forest')];
  for (const [i, shade] of damp.entries()) expect(shade - dry[i]!).toBeGreaterThan(0.05);
});
