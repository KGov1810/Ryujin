import type { Page } from '@playwright/test';
import { buildableCells, forestEdge, sameRank } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import { waitForGame } from './explorer.ts';
import { expect, SHARP, test } from './test.ts';

const team: DragonId[] = ['okibi', 'hibana', 'nichirin', 'kurayami'];
const cells = buildableCells(forestEdge);

const start = (page: Page, dragons: DragonId[]) => page.evaluate((ranks) => window.ryujin!.start(1, ranks), sameRank(dragons, 1));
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
    window.ryujin!.game.battle.energy = 100;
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
