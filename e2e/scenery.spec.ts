import type { Page } from '@playwright/test';
import { buildableCells, forestEdge, hexKey, sameRank, trainingLevel } from '@ryujin/sim';
import type { DragonId, Level } from '@ryujin/sim';
import { waitForGame } from './explorer.ts';
import { expect, SHARP, test } from './test.ts';

const team: DragonId[] = ['okibi', 'hibana', 'nichirin', 'kurayami'];
const cells = buildableCells(forestEdge);

const start = (page: Page, dragons: DragonId[]) => page.evaluate((ranks) => window.ryujin!.start(1, ranks), sameRank(dragons, 1));
const wetland = trainingLevel('horde', 8, 0, 'marsh');
const isStill = (page: Page) => page.evaluate(() => window.ryujin!.game.stage.isStill);

const compare = (page: Page, isShaken = false) => page.evaluate((shaken) => {
  const { stage, rig } = window.ryujin!.game;
  const gl = stage.renderer.getContext();
  const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
  const draw = (isBusy: boolean) => {
    for (let i = 0; i < 3; i++) stage.render(rig.camera, 0, isBusy);
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    return { pixels, calls: stage.renderer.info.render.calls };
  };
  const differing = (a: Uint8Array, b: Uint8Array) => a.filter((value, i) => Math.abs(value - b[i]!) > 24).length / a.length;
  const rest = draw(false);
  if (shaken) rig.jolt();
  rig.update(0.02);
  const alive = draw(false);
  stage.refreshShadows();
  const still = draw(true);
  rig.update(1);
  return { moved: differing(rest.pixels, alive.pixels), changed: differing(alive.pixels, still.pixels), saved: alive.calls - still.calls };
}, isShaken);

test('the phone draws a battle, by a worker or by the page', async ({ page }) => {
  await page.goto('/?debug');
  await waitForGame(page);
  await page.evaluate(() => window.ryujin!.start(42));
  await expect.poll(() => page.evaluate(() => window.ryujin!.game.place('okibi', { q: 2, r: 3 }))).toBe('placed');
  await expect.poll(() => page.evaluate(() => window.ryujin!.game.battle.tick)).toBeGreaterThan(5);
});

test('the scenery stands still with four dragons, without changing the picture', SHARP, async ({ page }) => {
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await start(page, team.slice(0, 3));
  await page.waitForTimeout(500);
  expect(await isStill(page)).toBe(false);
  await start(page, team);
  await expect.poll(() => isStill(page)).toBe(true);
  const placed = await page.evaluate(({ dragons, hexes }) => {
    window.ryujin!.game.battle.energy[0] = 100;
    return dragons.map((dragon, i) => window.ryujin!.game.place(dragon, hexes[i * 7]!));
  }, { dragons: team, hexes: cells });
  expect(placed).toEqual(team.map(() => 'ok'));

  const calm = await compare(page);
  expect(calm.changed).toBeLessThan(0.005);
  expect(calm.saved).toBeGreaterThan(20);
  const shaken = await compare(page, true);
  expect(shaken.moved).toBeGreaterThan(0.05);
  expect(shaken.changed).toBeLessThan(0.01);
  expect(shaken.saved).toBeGreaterThan(20);

  await page.evaluate(async () => {
    const { renderer } = window.ryujin!.game.stage;
    const once = (type: string) => new Promise((resolve) => renderer.domElement.addEventListener(type, () => window.setTimeout(resolve), { once: true }));
    const [lost, restored] = [once('webglcontextlost'), once('webglcontextrestored')];
    renderer.forceContextLoss();
    await lost;
    renderer.forceContextRestore();
    await restored;
  });
  await page.waitForTimeout(1000);
  expect((await compare(page)).changed).toBeLessThan(0.005);
});

const enter = (page: Page, level: Level) => page.evaluate((chosen) => {
  const { game } = window.ryujin!;
  const { battle } = game;
  game.open(chosen);
  game.restart(1, battle.ranks);
}, level);

test('the scenery of the marsh stands still too', SHARP, async ({ page }) => {
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await start(page, team);
  await enter(page, wetland);
  await expect.poll(() => isStill(page)).toBe(true);
  const calm = await compare(page);
  expect(calm.changed).toBeLessThan(0.005);
  expect(calm.saved).toBeGreaterThan(20);
});

test('mud darkens its cells of the road and no other', SHARP, async ({ page }) => {
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await start(page, team.slice(0, 3));
  await enter(page, wetland);
  await page.waitForTimeout(500);
  const light = await page.evaluate((path) => {
    const { game } = window.ryujin!;
    const { stage, rig } = game;
    const gl = stage.renderer.getContext();
    stage.render(rig.camera, 0);
    return path.map((hex) => {
      const { x, y } = game.screenOf(hex);
      const [scale, side] = [stage.sharpness, 16];
      const pixels = new Uint8Array(side * side * 4);
      gl.readPixels(Math.round(x * scale - side / 2), Math.round(gl.drawingBufferHeight - y * scale - side / 2), side, side, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return pixels.reduce((sum, value, i) => sum + (i % 4 < 3 ? value : 0), 0) / (side * side * 3);
    });
  }, wetland.path.slice(1, -1));
  const muddy = new Set(wetland.mud!.map(hexKey));
  const lightOf = (wanted: boolean) => light.filter((_, i) => muddy.has(hexKey(wetland.path[i + 1]!)) === wanted);
  expect(lightOf(true)).toHaveLength(muddy.size);
  expect(Math.max(...lightOf(true))).toBeLessThan(Math.min(...lightOf(false)) * 0.75);
});

test('the forest looks the same after a battle in the marsh', SHARP, async ({ page }) => {
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await start(page, team.slice(0, 3));
  await page.waitForTimeout(500);
  const seen = await page.evaluate(({ forest, marsh }) => {
    const { game } = window.ryujin!;
    const { stage, rig } = game;
    const gl = stage.renderer.getContext();
    const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
    const draw = (level: Level) => {
      game.open(level);
      stage.render(rig.camera, 0);
      const pixels = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return { pixels, programs: stage.renderer.info.programs!.length };
    };
    const differing = (a: Uint8Array, b: Uint8Array) => a.filter((value, i) => Math.abs(value - b[i]!) > 24).length / a.length;
    const [before, wet, after] = [draw({ ...forest, id: 'before' }), draw(marsh), draw({ ...forest, id: 'after' })];
    return { changed: differing(before.pixels, wet.pixels), kept: differing(before.pixels, after.pixels), left: after.programs - before.programs };
  }, { forest: forestEdge, marsh: wetland });
  expect(seen.changed).toBeGreaterThan(0.25);
  expect(seen.kept).toBe(0);
  expect(seen.left).toBeLessThanOrEqual(0);
});
