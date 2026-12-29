import type { Page } from '@playwright/test';
import type { Player } from '@ryujin/server/protocol';
import { describeCard, hexDistance, isReachable, neighbors, SANCTUARY, spiral } from '@ryujin/sim';
import type { Hex } from '@ryujin/sim';
import { noQuests } from '../packages/client/test/players.ts';
import { openMap, tapPlace } from './explorer.ts';
import { expect, SHARP, test } from './test.ts';

type Won = Player['won'];

const playerWith = (won: Won, rank = 6, climbed: number[] = []): Player => ({
  name: 'Kévin',
  rank,
  experience: 0,
  shards: 0,
  dragons: [{ id: 'okibi', rank, experience: 0, fusions: 0, spares: 0 }],
  team: ['okibi'],
  sealed: 0,
  events: [],
  quests: { ...noQuests, feats: { ...noQuests.feats, climbed } },
  lesson: null,
  tips: [],
  eventsEndIn: 3_600_000,
  souls: [],
  won,
});

const keyOf = ({ q, r }: Hex): string => `${q},${r}`;

function landsOf(won: Won): { open: Hex[]; far: Hex[] } {
  const known = new Set(won.map(([q, r]) => `${q},${r}`));
  const isOpen = (hex: Hex): boolean => isReachable(hex, (cell) => known.has(keyOf(cell)));
  const cells = Array.from({ length: 169 }, (_, index) => spiral(index));
  const open = cells.filter(isOpen);
  const far = cells.filter((hex) => hexDistance(hex, SANCTUARY) > 0 && !isOpen(hex) && !known.has(keyOf(hex)) && neighbors(hex).some(isOpen));
  return { open, far };
}

async function openHome(page: Page, player: Player, drawing = '&drawing=page'): Promise<void> {
  await page.route('**/api/me', (route) => route.fulfill({ json: player }));
  await page.route('**/api/friends', (route) => route.fulfill({ json: [] }));
  await page.goto(`/?debug${drawing}`);
  await expect(page.locator('#player-name')).toHaveText(player.name);
}

const countOf = (page: Page, part: string): Promise<number> =>
  page.evaluate((name) => (window.ryujin!.game.map.object.getObjectByName(name) as { count?: number } | undefined)?.count ?? 0, part);

const towersReady = (page: Page): Promise<void> => expect.poll(() => countOf(page, 'siege-crown'), { timeout: 30_000 }).toBeGreaterThan(0);

const colorAt = (page: Page, hex: Hex): Promise<number[]> =>
  page.evaluate((cell) => {
    const { map, stage } = window.ryujin!.game;
    map.update(0, 0);
    stage.isBlank = true;
    stage.render(map.camera, 0);
    const { x, y } = map.screenOf(cell);
    const gl = stage.renderer.getContext();
    const scale = gl.drawingBufferWidth / window.innerWidth;
    const side = 12;
    const pixels = new Uint8Array(side * side * 4);
    gl.readPixels(Math.round(x * scale - side / 2), Math.round(gl.drawingBufferHeight - y * scale - side / 2), side, side, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    return [0, 1, 2].map((channel) => pixels.filter((_, i) => i % 4 === channel).reduce((sum, value) => sum + value, 0) / (side * side) / 255);
  }, hex);

const lightness = (color: number[]): number => color.reduce((sum, value) => sum + value, 0) / 3;

test('the towers are asked for when the map opens, not before', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => request.url().includes('/towers/') && asked.push(new URL(request.url()).pathname));
  await openHome(page, playerWith([]));
  await page.waitForTimeout(500);
  expect(asked).toEqual([]);
  await openMap(page);
  await towersReady(page);
  await expect.poll(() => countOf(page, 'pagoda-foot'), { timeout: 30_000 }).toBe(1);
  expect(asked.sort()).toEqual(['/towers/pagoda-light.webp', '/towers/pagoda.glb', '/towers/pagoda.webp', '/towers/towers-light.webp', '/towers/towers.glb', '/towers/towers.webp']);
});

const upTo = (floor: number): number[] => Array.from({ length: floor }, (_, i) => i + 1);
const roofsOf = (page: Page): Promise<number[]> => Promise.all(['pagoda-lit', 'pagoda-dark', 'pagoda-crown-dark'].map((part) => countOf(page, part)));

test('the pagoda lights one roof for each boss of Tenkaku', async ({ page }) => {
  await openHome(page, playerWith([], 6, upTo(9)));
  await openMap(page);
  await expect.poll(() => roofsOf(page), { timeout: 30_000 }).toEqual([2, 2, 1]);
  await page.evaluate((climbed) => window.ryujin!.game.map.explore([], 6, 1, [], climbed), upTo(12));
  await expect.poll(() => roofsOf(page)).toEqual([3, 1, 1]);
});

test('the towers stand even without the pagoda', async ({ page }) => {
  await page.route('**/towers/pagoda*', (route) => route.abort());
  await openHome(page, playerWith([]));
  await openMap(page);
  await towersReady(page);
  expect(await countOf(page, 'pagoda-foot')).toBe(0);
});

test('every open place has its tower, and the next ones all look the same', async ({ page }) => {
  await openHome(page, playerWith([]));
  await openMap(page);
  await towersReady(page);
  const { open, far } = landsOf([]);
  const threats = open.map((hex) => describeCard(hex).threat);
  expect(await countOf(page, 'stampede-crown')).toBe(threats.filter((threat) => threat === 'stampede').length);
  expect(await countOf(page, 'horde-crown')).toBe(threats.filter((threat) => threat === 'horde').length);
  expect(await countOf(page, 'siege-crown')).toBe(far.length);
  expect(await countOf(page, 'fire')).toBe(0);
});

test('a den stands out in the mist, a won tower burns', async ({ page }) => {
  const den = Array.from({ length: 700 }, (_, index) => spiral(index)).find((hex) => describeCard(hex).den)!;
  const way: Hex[] = [];
  let at: Hex = SANCTUARY;
  while (hexDistance(at, den) > 2) {
    at = neighbors(at).sort((a, b) => hexDistance(a, den) - hexDistance(b, den))[0]!;
    way.push(at);
  }
  await openHome(page, playerWith(way.map(({ q, r }) => [q, r])));
  await openMap(page);
  await towersReady(page);
  expect(await countOf(page, 'den')).toBeGreaterThan(0);
  expect(await countOf(page, 'fire')).toBe(way.length);
  await tapPlace(page, den);
  await expect(page.locator('#sheet-title')).toHaveText('Tanière du Harponneur');
});

test('towers that arrive late leave the choice and the camera alone', async ({ page }) => {
  let release = (): void => undefined;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/towers/**', async (route) => {
    await held;
    await route.continue();
  });
  await openHome(page, playerWith([]));
  await openMap(page);
  await tapPlace(page, { q: 0, r: 1 });
  const look = () => page.evaluate(() => ({ title: document.querySelector('#sheet-title')!.textContent, at: window.ryujin!.game.map.screenOf({ q: 0, r: 1 }) }));
  const leftToGlide = () => page.evaluate(() => window.ryujin!.game.map['target'].distanceTo(window.ryujin!.game.map['wanted']));
  await expect.poll(leftToGlide, { timeout: 20_000 }).toBeLessThan(0.001);
  const before = await look();
  expect(await countOf(page, 'horde-crown')).toBe(0);
  release();
  await towersReady(page);
  const after = await look();
  expect(after.title).toBe(before.title);
  expect(after.at.x).toBeCloseTo(before.at.x, 0);
  expect(after.at.y).toBeCloseTo(before.at.y, 0);
});

test('the mist is pale grey over a dark forest', SHARP, async ({ page }) => {
  await openHome(page, playerWith([]));
  await openMap(page);
  await towersReady(page);
  await page.waitForTimeout(800);
  const mist = await colorAt(page, { q: 0, r: -3 });
  expect(Math.max(...mist) - Math.min(...mist)).toBeLessThan(0.08);
  expect(lightness(mist)).toBeGreaterThan(0.4);
  expect(lightness(mist)).toBeLessThan(0.95);
  expect(lightness(await colorAt(page, { q: -0.3, r: 0.6 }))).toBeLessThan(0.35);
});

test('moving the map compiles no shader again and never leaves it bare', async ({ page }) => {
  await page.addInitScript(() => {
    const context = WebGL2RenderingContext.prototype;
    const { linkProgram } = context;
    Object.assign(window, { links: 0 });
    context.linkProgram = function (program) {
      (window as unknown as { links: number }).links++;
      linkProgram.call(this, program);
    };
  });
  await openHome(page, playerWith([]));
  await openMap(page);
  await towersReady(page);
  const links = await page.evaluate(async () => {
    const { map, stage } = window.ryujin!.game;
    const count = (): number => (window as unknown as { links: number }).links;
    let isBare = false;
    const draw = async (): Promise<void> => {
      for (let frame = 0; frame < 10; frame++) {
        await new Promise(requestAnimationFrame);
        isBare ||= !map.object.getObjectByName('siege-crown');
      }
    };
    await draw();
    stage.isBlank = true;
    const before = count();
    const ground = (): string => map.object.children.map(({ children }) => children[0]?.uuid).join();
    const land = ground();
    for (const q of [3, 0]) {
      map.glideTo({ q, r: 0 }, true);
      await draw();
    }
    return { moved: ground() !== land, compiled: count() - before, isBare };
  });
  expect(links).toEqual({ moved: true, compiled: 0, isBare: false });
});

const east: Won = [[1, 0], [2, 0], [3, 0], [4, 0]];
const tall = { q: 5, r: 0 };

const spotOf = (page: Page, hex: Hex, [x, y, z]: [number, number, number]): Promise<{ x: number; y: number; under: string }> =>
  page.evaluate(async ({ cell, shift }) => {
    for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame);
    const { map } = window.ryujin!.game;
    map.glideTo(cell, true);
    map.glide(0);
    const point = map.camera.position.clone().set((cell.q + cell.r / 2) * 1.732 + shift[0]!, shift[1]!, cell.r * 1.5 + shift[2]!);
    const eye = map.camera.position;
    const along = eye.y / (eye.y - point.y);
    const ground = { x: eye.x + (point.x - eye.x) * along, z: eye.z + (point.z - eye.z) * along };
    const r = Math.round(ground.z / 1.5);
    const under = `${Math.round(ground.x / 1.732 - r / 2)},${r}`;
    point.project(map.camera);
    return { x: ((point.x + 1) / 2) * window.innerWidth, y: ((1 - point.y) / 2) * window.innerHeight, under };
  }, { cell: hex, shift: [x, y, z] });

async function openEast(page: Page): Promise<void> {
  await openHome(page, playerWith(east));
  await openMap(page);
  await towersReady(page);
}

test('a tap on a roof chooses that tower, not the place behind', async ({ page }) => {
  await openEast(page);
  const { x, y, under } = await spotOf(page, tall, [0, 0.78, -0.17]);
  expect(under).not.toBe('5,0');
  expect(await page.evaluate(([left, top]) => window.ryujin!.game.map.hexAt(left!, top!), [x, y])).toEqual(tall);
  await tapPlace(page, { q: 2, r: 0 });
  await expect(page.locator('#sheet-title')).toHaveText('Carte gagnée');
  const roof = await spotOf(page, tall, [0, 0.78, -0.17]);
  await page.locator('#scene').click({ position: roof });
  await expect(page.locator('#sheet-level')).toContainText('Difficulté 5');
});

test('a tap on a plate chooses its tower, even over the roof in front', async ({ page }) => {
  await openEast(page);
  const found = await page.evaluate((cell) => {
    const { map } = window.ryujin!.game;
    map.glideTo(cell, true);
    map.update(0, 0);
    const plate = map.object.getObjectByName(`plate ${cell.q},${cell.r}`)!;
    const at = plate.getWorldPosition(map.camera.position.clone()).project(map.camera);
    const [x, y] = [((at.x + 1) / 2) * window.innerWidth, ((1 - at.y) / 2) * window.innerHeight];
    return [-20, 0, 20].map((shift) => map.hexAt(x + shift, y));
  }, tall);
  expect(found).toEqual([tall, tall, tall]);
});

test('a tap on the ground still chooses its place', async ({ page }) => {
  await openHome(page, playerWith([]));
  await openMap(page);
  await towersReady(page);
  const { x, y } = await spotOf(page, { q: 1, r: 0 }, [0, 0, 0.92]);
  expect(await page.evaluate(([left, top]) => window.ryujin!.game.map.hexAt(left!, top!), [x, y])).toEqual({ q: 1, r: 0 });
});

const win = (page: Page, won: Won): Promise<void> => page.evaluate((places) => window.ryujin!.game.map.explore(places, 6, 1), won);
const shareOf = (page: Page): Promise<number> => page.evaluate(() => (window.ryujin!.game.map as unknown as { unveil: { share: { value: number } } }).unveil.share.value);

test('draws the mist back after a victory, while the map stays in use', SHARP, async ({ page }) => {
  await openHome(page, playerWith([]));
  await openMap(page);
  await towersReady(page);
  const gained = { q: -0.565, r: 1.533 };
  const home = { q: -0.3, r: 0.6 };
  const before = await colorAt(page, gained);
  await win(page, [[0, 1]]);
  expect(await shareOf(page)).toBeLessThan(0.3);
  expect(Math.abs(lightness(await colorAt(page, gained)) - lightness(before))).toBeLessThan(0.12);
  expect(lightness(await colorAt(page, home))).toBeLessThan(0.35);
  await page.evaluate(() => window.ryujin!.game.map.glideTo({ q: 4, r: 0 }, true));
  await page.evaluate(() => window.ryujin!.game.map.glideTo({ q: 0, r: 0 }, true));
  expect(lightness(await colorAt(page, home))).toBeLessThan(0.35);
  await tapPlace(page, { q: 1, r: 0 });
  await expect(page.locator('#sheet-title')).toHaveText('Cavalcade en forêt');
  await expect.poll(() => shareOf(page), { timeout: 20_000 }).toBe(1);
  expect(lightness(await colorAt(page, gained))).toBeLessThan(lightness(before) - 0.1);
  expect(lightness(await colorAt(page, home))).toBeLessThan(0.35);
});

test('nothing moves back when the map opens on past victories', async ({ page }) => {
  await openEast(page);
  expect(await shareOf(page)).toBe(1);
});

test('the band of the status bar matches the mist below it', SHARP, async ({ page }) => {
  await openHome(page, playerWith([]));
  await openMap(page);
  await towersReady(page);
  const { band, mist } = await page.evaluate(() => {
    const { map, stage } = window.ryujin!.game;
    map.update(0, 0);
    stage.isBlank = true;
    stage.render(map.camera, 0);
    const gl = stage.renderer.getContext();
    const [width, height] = [gl.drawingBufferWidth, Math.round((gl.drawingBufferHeight * 40) / window.innerHeight)];
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(0, gl.drawingBufferHeight - height, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    const mean = [0, 1, 2].map((channel) => pixels.filter((_, i) => i % 4 === channel).reduce((sum, value) => sum + value, 0) / (width * height));
    return { band: getComputedStyle(document.body).backgroundColor.match(/\d+/g)!.slice(0, 3).map(Number), mist: mean };
  });
  for (const channel of [0, 1, 2]) expect(Math.abs(band[channel]! - mist[channel]!)).toBeLessThan(24);
});

test('the map plays without its towers, and asks for them again', async ({ page }) => {
  await page.route('**/towers/**', (route) => route.abort());
  await openHome(page, playerWith([]));
  await openMap(page);
  await expect.poll(() => page.evaluate(() => window.ryujin!.game.map.object.getObjectByName('plate 0,1') !== undefined)).toBe(true);
  await tapPlace(page, { q: 1, r: 0 });
  await expect(page.locator('#sheet-title')).toHaveText('Cavalcade en forêt');
  await expect(page.getByRole('button', { name: 'Combattre' })).toBeEnabled();
  expect(await countOf(page, 'stampede-crown')).toBe(0);
  await page.unroute('**/towers/**');
  await page.locator('#map-home').click();
  await openMap(page);
  await towersReady(page);
});

test('the mist stands still with reduced motion', SHARP, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openHome(page, playerWith([]));
  await openMap(page);
  await towersReady(page);
  await page.evaluate(() => {
    for (let step = 0; step < 100; step++) window.ryujin!.game.map.update(0.05, 0, true);
  });
  const picture = (): Promise<string> =>
    page.evaluate(() => {
      const { map, stage } = window.ryujin!.game;
      stage.isBlank = true;
      stage.render(map.camera, 0);
      return stage.renderer.domElement.toDataURL();
    });
  const before = await picture();
  await page.waitForTimeout(1000);
  expect((await picture()) === before).toBe(true);
});

test('the towers come back after the phone took its graphics away', SHARP, async ({ page }) => {
  await openHome(page, playerWith([]));
  await openMap(page);
  await towersReady(page);
  const spot = { q: 0, r: 0.95 };
  const before = await colorAt(page, spot);
  const lose = await page.locator('#scene').evaluateHandle((node) => (node as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!);
  await lose.evaluate((graphics) => graphics.loseContext());
  await expect(page.locator('#loading')).toBeVisible();
  await lose.evaluate((graphics) => graphics.restoreContext());
  await expect(page.locator('#loading')).toBeHidden();
  expect(await countOf(page, 'horde-crown')).toBeGreaterThan(0);
  const after = await colorAt(page, spot);
  for (const channel of [0, 1, 2]) expect(Math.abs(after[channel]! - before[channel]!)).toBeLessThan(0.06);
});

test('towers drawn by a worker answer the finger too', async ({ page }) => {
  await openHome(page, playerWith(east), '');
  expect(page.workers()).toHaveLength(1);
  await openMap(page);
  await expect.poll(() => page.evaluate(() => window.ryujin!.game.map.rises?.has('siege-crown') ?? false), { timeout: 30_000 }).toBe(true);
  await page.evaluate(() => window.ryujin!.game.map.glideTo({ q: 0, r: 0 }, true));
  await page.waitForTimeout(500);
  const { x, y, under } = await spotOf(page, tall, [0, 0.78, -0.17]);
  expect(under).not.toBe('5,0');
  await page.locator('#scene').click({ position: { x, y } });
  await expect(page.locator('#sheet-level')).toContainText('Difficulté 5');
});
