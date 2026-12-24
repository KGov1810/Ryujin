import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { Draw, Player } from '@ryujin/server/protocol';
import { dragons } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import { waitForGame } from './explorer.ts';

const FILES = '**/summon/*.{glb,webp}';
const ROOF_IN_OPENINGS = 1.71;
const iphone = { width: 390, height: 844 };
const drawOf = (dragon: DragonId): Draw => ({ dragon, fate: 'new', at: Date.now(), shards: 0 });
const ten = Array.from({ length: 10 }, () => drawOf('okibi'));

async function visit(page: Page, draws: Draw[]): Promise<void> {
  const player: Player = { name: 'Élève', rank: 7, experience: 0, shards: 5340, dragons: [], team: [], sealed: 0, souls: [], won: [] };
  await page.route('**/api/me', (route) => route.fulfill({ json: player }));
  await page.route('**/api/summons', (route) => route.fulfill({ json: route.request().method() === 'GET' ? { total: 0, byRarity: { common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 0 }, last: [] } : { player, draws } }));
  await page.goto('/?debug');
  await waitForGame(page);
  await expect(page.locator('#player-shards')).toHaveText(/5\s340/);
}

const body = (page: Page) => page.locator('body');
const ceremony = (page: Page) => page.getByRole('dialog', { name: 'Invocation' });
const open = (page: Page) => page.locator('#open-summon').click();
const goHome = (page: Page) => page.locator('#summon').getByRole('button', { name: 'Accueil' }).click();
const next = (page: Page, label: string) => ceremony(page).getByRole('button', { name: label, exact: true }).click();
const pictures = (page: Page) => page.evaluate(() => window.ryujin!.game.stage.renderer.info.render.frame);

async function isStill(page: Page): Promise<boolean> {
  await page.waitForTimeout(300);
  const before = await pictures(page);
  await page.waitForTimeout(500);
  return (await pictures(page)) === before;
}

async function redrawsOnce(page: Page, change: () => Promise<unknown>): Promise<void> {
  const before = await pictures(page);
  await change();
  await expect.poll(() => pictures(page)).toBeGreaterThan(before);
  expect(await isStill(page)).toBe(true);
}

async function openSanctuary(page: Page): Promise<void> {
  await open(page);
  await expect(body(page)).toHaveClass(/has-sanctuary/);
}

async function summon(page: Page, dragon: DragonId): Promise<void> {
  await page.locator('#summon-one').click();
  await expect(ceremony(page)).toBeVisible();
  await expect(page.locator('#ceremony-name')).toHaveText(dragons[dragon].name);
  await next(page, 'Continuer');
  await expect(ceremony(page)).toBeHidden();
}

const lookAtGate = (page: Page) => page.evaluate(async () => {
  for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame);
  const { camera } = window.ryujin!.scenery['shrine']!;
  const spot = (x: number) => {
    const at = camera.position.clone().set(x, 0, 0).project(camera);
    return { x: ((at.x + 1) / 2) * window.innerWidth, y: ((1 - at.y) / 2) * window.innerHeight };
  };
  const ball = document.querySelector('#stage')!.getBoundingClientRect();
  return { ...spot(0), width: spot(1).x - spot(-1).x, ball: { x: ball.x, y: ball.y } };
});

test('the sanctuary is asked for once, when the summon opens, and the battle comes back the same', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => /\/summon\/[^/]+$/.test(request.url()) && asked.push(request.url()));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await visit(page, [drawOf('okibi')]);
  const battle = () => page.evaluate(async () => {
    window.ryujin!.start(1);
    await new Promise((resolve) => window.setTimeout(resolve, 1500));
    const { stage, rig } = window.ryujin!.game;
    stage.render(rig.camera, 0);
    const gl = stage.renderer.getContext();
    const pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
    gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    const kept = window as unknown as { before?: Uint8Array };
    const { before } = kept;
    kept.before = pixels;
    return { sharpness: stage.sharpness, changed: before ? pixels.filter((value, i) => Math.abs(value - before[i]!) > 8).length / pixels.length : 0, isLit: pixels.some((value, i) => i % 4 < 3 && value > 60) };
  });
  const before = await battle();
  expect(before.isLit).toBe(true);
  expect(asked).toEqual([]);

  await page.locator('#pause').click();
  await page.locator('#quit').click();
  await openSanctuary(page);
  expect(new Set(asked).size).toBe(5);
  await summon(page, 'okibi');
  await goHome(page);
  await expect(body(page)).not.toHaveClass(/has-sanctuary/);
  await openSanctuary(page);
  expect(asked).toHaveLength(5);
  await goHome(page);

  const after = await battle();
  expect(after.changed).toBeLessThan(0.005);
  expect(after.sharpness).toBe(before.sharpness);
});

test('without its files the drawn gate stays, the summon goes on, and the next opening tries again', async ({ page }) => {
  await visit(page, [drawOf('okibi')]);
  await page.route(FILES, (route) => route.abort());
  await open(page);
  await expect(page.locator('.gateway .gate')).toBeVisible();
  await summon(page, 'okibi');
  await goHome(page);

  await page.unroute(FILES);
  await page.route('**/summon/shrine.glb', (route) => route.fulfill({ body: 'broken' }));
  const sky = page.waitForResponse('**/summon/sky.webp');
  await open(page);
  await sky;
  await summon(page, 'okibi');
  await expect(page.locator('.gateway .gate')).toBeVisible();
  await expect(body(page)).not.toHaveClass(/has-sanctuary/);
  await goHome(page);

  await page.unroute('**/summon/shrine.glb');
  await openSanctuary(page);
  await expect(page.locator('.gateway .gate')).toBeHidden();
});

test('a sanctuary that arrives during the animation waits for its end', async ({ page }) => {
  await visit(page, [drawOf('okibi')]);
  let release = (): void => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(FILES, async (route) => {
    await held;
    await route.continue();
  });
  await open(page);
  await page.locator('#summon-one').click();
  await expect(ceremony(page)).toHaveAttribute('data-phase', 'climb');
  release();
  await page.waitForFunction(() => window.ryujin!.scenery['shrine'] !== null);
  await expect(page.locator('#ceremony-name')).toHaveText(dragons.okibi.name);
  await expect(body(page)).not.toHaveClass(/has-sanctuary/);
  await next(page, 'Continuer');
  await expect(body(page)).toHaveClass(/has-sanctuary/);
});

test('the ball of light stays in the gate when the phone turns, and the roof is whole', async ({ page }) => {
  await page.setViewportSize(iphone);
  await visit(page, [drawOf('kurayami')]);
  await openSanctuary(page);
  await page.locator('#summon-one').click();
  await expect(ceremony(page)).toHaveAttribute('data-phase', 'climb');
  await page.waitForTimeout(1000);
  for (const size of [iphone, { width: 844, height: 390 }, { width: 320, height: 568 }]) {
    await page.setViewportSize(size);
    const { x, y, width, ball } = await lookAtGate(page);
    expect(Math.hypot(x - ball.x, y - ball.y)).toBeLessThan(4);
    expect(y - ROOF_IN_OPENINGS * width).toBeGreaterThanOrEqual(0);
  }
  await expect(ceremony(page)).toHaveAttribute('data-phase', 'climb');
});

test('the gate stands under the title, with the buttons and the rates in sight', async ({ page }) => {
  await page.setViewportSize(iphone);
  await visit(page, []);
  await page.evaluate(() => {
    document.documentElement.style.setProperty('--safe-top', '47px');
    document.documentElement.style.setProperty('--safe-bottom', '34px');
  });
  await openSanctuary(page);
  const approved = await lookAtGate(page);
  for (const [value, expected] of [[approved.x, 195], [approved.y, 296], [approved.width, 92]] as const) expect(Math.abs(value - expected)).toBeLessThan(1);
  await expect(page.getByRole('heading', { name: 'Tes chances' })).toBeInViewport({ ratio: 1 });

  for (const size of [{ width: 320, height: 568 }, { width: 852, height: 393 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(size);
    for (const button of ['#summon-one', '#summon-ten']) await expect(page.locator(button)).toBeInViewport({ ratio: 1 });
    const { x, y, width } = await lookAtGate(page);
    const title = await page.evaluate(() => {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector('#summon h2')!);
      return range.getBoundingClientRect();
    });
    const isBeside = x - 1.3 * width > title.right;
    expect(y - ROOF_IN_OPENINGS * width).toBeGreaterThanOrEqual(isBeside ? 0 : title.bottom - 8);
  }
});

test('nothing is drawn again behind the rates nor behind the ten dragons', async ({ page }) => {
  await page.setViewportSize(iphone);
  await visit(page, ten);
  await openSanctuary(page);
  expect(await isStill(page)).toBe(false);
  await page.locator('#summon').evaluate((panel) => (panel.scrollTop = panel.scrollHeight));
  expect(await isStill(page)).toBe(true);
  await page.locator('#summon').evaluate((panel) => (panel.scrollTop = 0));
  expect(await isStill(page)).toBe(false);

  await page.locator('#summon-ten').click();
  await expect(ceremony(page)).toBeVisible();
  await next(page, 'Tout passer');
  await expect(ceremony(page)).toHaveAttribute('data-phase', 'haul');
  expect(await isStill(page)).toBe(true);
  const drawn = await pictures(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(() => pictures(page)).toBeGreaterThan(drawn);
  expect(await isStill(page)).toBe(true);
  await next(page, 'C’est bon');
  expect(await isStill(page)).toBe(false);
});

test('reduced motion draws the sanctuary again only when its picture changes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(iphone);
  await visit(page, [drawOf('okibi'), drawOf('nichirin')]);
  await openSanctuary(page);
  expect(await isStill(page)).toBe(true);
  await redrawsOnce(page, () => page.locator('#summon .gateway').evaluate((gateway) => (gateway.style.marginTop = '20px')));
  await redrawsOnce(page, () => page.setViewportSize({ width: 844, height: 390 }));

  await redrawsOnce(page, () => page.locator('#summon-ten').click());
  await expect(page.locator('#ceremony-name')).toHaveText(dragons.okibi.name);
  await redrawsOnce(page, () => next(page, 'Continuer'));
  await expect(page.locator('#ceremony-name')).toHaveText(dragons.nichirin.name);
  await redrawsOnce(page, () => next(page, 'Continuer'));
  await redrawsOnce(page, () => next(page, 'C’est bon'));

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  expect(await isStill(page)).toBe(false);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await isStill(page)).toBe(true);
});

test('a lost graphics context brings the drawn gate back until it returns, but never during the animation', async ({ page }) => {
  await visit(page, [drawOf('okibi')]);
  await openSanctuary(page);
  const lose = () => page.evaluate(() => window.ryujin!.game.stage.renderer.forceContextLoss());
  const restore = () => page.evaluate(() => window.ryujin!.game.stage.renderer.forceContextRestore());
  await lose();
  await expect(page.locator('.gateway .gate')).toBeVisible();
  await restore();
  await expect(body(page)).toHaveClass(/has-sanctuary/);

  await page.locator('#summon-one').click();
  await expect(ceremony(page)).toHaveAttribute('data-phase', 'climb');
  await lose();
  await page.waitForTimeout(300);
  await expect(body(page)).toHaveClass(/has-sanctuary/);
  await restore();
  await expect(page.locator('#ceremony-name')).toHaveText(dragons.okibi.name);
  await next(page, 'Continuer');
  const drawn = await pictures(page);
  await expect.poll(() => pictures(page)).toBeGreaterThan(drawn);
});
