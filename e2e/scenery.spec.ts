import { expect, test } from '@playwright/test';
import { buildableCells, forestEdge, sameRank } from '@ryujin/sim';
import type { DragonId, Hex } from '@ryujin/sim';
import { waitForGame } from './explorer.ts';

test('the scenery stands still from the fourth dragon on, without changing the picture', async ({ page }) => {
  await page.goto('/?debug');
  await waitForGame(page);
  const team: DragonId[] = ['okibi', 'hibana', 'nichirin', 'kurayami'];
  await page.evaluate((ranks) => window.ryujin!.start(1, ranks), sameRank(team, 1));
  const cells = buildableCells(forestEdge);
  const place = (dragon: DragonId, hex: Hex) => page.evaluate(([id, cell]) => {
    window.ryujin!.game.battle.energy = 100;
    return window.ryujin!.game.place(id, cell);
  }, [dragon, hex] as const);
  const isStill = () => page.evaluate(() => window.ryujin!.game.stage.isStill);
  for (const [i, dragon] of team.slice(0, 3).entries()) expect(await place(dragon, cells[i * 7]!)).toBe('ok');
  await page.waitForTimeout(500);
  expect(await isStill()).toBe(false);
  expect(await place(team[3]!, cells[21]!)).toBe('ok');
  await expect.poll(isStill).toBe(true);

  const compare = () => page.evaluate(() => {
    const { stage, rig } = window.ryujin!.game;
    const gl = stage.renderer.getContext();
    const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
    const draw = (isBusy: boolean) => {
      for (let i = 0; i < 3; i++) stage.render(rig.camera, 0, isBusy);
      const pixels = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      return { pixels, calls: stage.renderer.info.render.calls };
    };
    const alive = draw(false);
    const still = draw(true);
    const changed = alive.pixels.filter((value, i) => Math.abs(value - still.pixels[i]!) > 24).length;
    return { changed: changed / alive.pixels.length, saved: alive.calls - still.calls };
  });
  const first = await compare();
  expect(first.changed).toBeLessThan(0.005);
  expect(first.saved).toBeGreaterThan(20);

  await page.evaluate(async () => {
    const { renderer } = window.ryujin!.game.stage;
    const restored = new Promise((resolve) => renderer.domElement.addEventListener('webglcontextrestored', resolve, { once: true }));
    renderer.forceContextLoss();
    await new Promise((resolve) => setTimeout(resolve, 100));
    renderer.forceContextRestore();
    await restored;
  });
  await page.waitForTimeout(1000);
  expect((await compare()).changed).toBeLessThan(0.005);
});
