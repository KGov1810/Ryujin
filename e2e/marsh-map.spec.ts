import type { Page } from '@playwright/test';
import type { Player } from '@ryujin/server/protocol';
import { biomeAt, describeCard, hexDistance, isReachable, neighbors, SANCTUARY, spiral } from '@ryujin/sim';
import type { Hex } from '@ryujin/sim';
import { openMap, tapPlace } from './explorer.ts';
import { expect, SHARP, test } from './test.ts';

const HOME = 90;
const places = Array.from({ length: 220 }, (_, place) => spiral(place));
const home = places.slice(0, HOME);
const keyOf = ({ q, r }: Hex): string => `${q},${r}`;
const known = new Set(home.map(keyOf));
const isOpen = (hex: Hex): boolean => isReachable(hex, (cell) => known.has(keyOf(cell)));
const isFar = (hex: Hex): boolean => hexDistance(hex, SANCTUARY) === 7 && neighbors(hex).some(isOpen);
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
  const [damp, dry] = [places.find((hex) => isOpen(hex) && biomeAt(hex) === 'marsh' && isPlain(hex))!, places.find((hex) => isOpen(hex) && biomeAt(hex) === 'forest' && isPlain(hex))!];
  await tapPlace(page, damp);
  await expect(page.locator('#sheet-title')).toContainText('au marais');
  await expect(page.locator('#sheet-ground')).toHaveText('Vaseles ennemis à pied avancent 2 fois moins vite.');
  await tapPlace(page, dry);
  await expect(page.locator('#sheet-title')).toContainText('en forêt');
  await expect(page.locator('#sheet-ground')).toBeHidden();
});

test('a den and the unknown lands say that they are in the marsh', async ({ page }) => {
  await openAs(page, home);
  const choose = (wanted: (hex: Hex) => boolean): Promise<void> => page.evaluate((hex) => window.ryujin!.atlas.choose(hex), places.find(wanted)!);
  await choose((hex) => isOpen(hex) && biomeAt(hex) === 'marsh' && describeCard(hex).den);
  await expect(page.locator('#sheet-title')).toHaveText('Tanière de l’Apothicaire');
  await expect(page.locator('#sheet-note')).toContainText('sa fiole ralentit les dragons placés côte à côte');
  await choose((hex) => isFar(hex) && biomeAt(hex) === 'marsh' && describeCard(hex).den);
  await expect(page.locator('#sheet-title')).toHaveText('Tanière de l’Apothicaire');
  await choose((hex) => isFar(hex) && biomeAt(hex) === 'marsh' && !describeCard(hex).den);
  await expect(page.locator('#sheet-title')).toHaveText('Marais inconnu');
  await choose((hex) => isFar(hex) && biomeAt(hex) === 'forest' && !describeCard(hex).den);
  await expect(page.locator('#sheet-title')).toHaveText('Terre inconnue');
});

test('the tallest card of the marsh fits small phones', async ({ page }) => {
  const tall = places.map((hex) => describeCard(hex)).find(({ biome, rule, challenge }) => biome === 'marsh' && rule === 'fury' && challenge === 'burst')!;
  await openAs(page, home);
  await page.evaluate((hex) => {
    const { atlas, game } = window.ryujin!;
    game.map.explore([[hex.q + 1, hex.r]], 6, 1, [{ hex, event: 'spirits' }]);
    atlas.choose(hex);
  }, tall.hex);
  for (const part of ['event', 'rule', 'ground']) await expect(page.locator(`#sheet-${part}`)).toBeVisible();
  for (const [width, height] of [[320, 568], [812, 375]] as const) {
    await page.setViewportSize({ width, height });
    expect(await page.locator('#sheet').evaluate((panel) => panel.scrollHeight - panel.clientHeight), `${width}×${height}`).toBeLessThanOrEqual(1);
    await expect(page.locator('#explore')).toBeInViewport({ ratio: 1 });
  }
});

test('the marsh is told from the forest at first sight, even through the mist', SHARP, async ({ page }) => {
  await openAs(page, home);
  const mean = async (hexes: readonly Hex[]): Promise<number> => {
    let sum = 0;
    for (const hex of hexes) sum += blueness(await groundAt(page, hex));
    return sum / hexes.length;
  };
  for (const isSeen of [isOpen, isFar]) {
    const [damp, dry] = (['marsh', 'forest'] as const).map((biome) => places.filter((hex) => isSeen(hex) && biomeAt(hex) === biome).slice(0, 4));
    expect(Math.min(damp!.length, dry!.length)).toBeGreaterThan(1);
    expect((await mean(damp!)) - (await mean(dry!))).toBeGreaterThan(0.05);
  }
});

test('the home forest keeps its colours when the marsh comes in sight', SHARP, async ({ page }) => {
  const near = home.slice(0, 36);
  const spots = [{ q: 0, r: 0 }, { q: 2, r: -1 }, { q: -1, r: 2 }];
  await openAs(page, near);
  const before: number[][] = [];
  for (const spot of spots) before.push(await groundAt(page, spot));
  await page.evaluate((won) => {
    const { map } = window.ryujin!.game;
    map.explore(won, 6, 1);
    for (let step = 0; step < 100; step++) map.update(0.05, 0, true);
  }, home.map(({ q, r }) => [q, r] as [number, number]));
  for (const [i, spot] of spots.entries()) (await groundAt(page, spot)).forEach((value, channel) => expect(value).toBeCloseTo(before[i]![channel]!, 2));
});
