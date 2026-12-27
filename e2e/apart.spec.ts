import type { Page } from '@playwright/test';
import type { Draw, Player } from '@ryujin/server/protocol';
import { describeCard, spiral } from '@ryujin/sim';
import { noQuests } from '../packages/client/test/players.ts';
import { waitForGame } from './explorer.ts';
import { expect, SHARP, test } from './test.ts';

const player: Player = { name: 'Lointain', rank: 5, experience: 0, shards: 400, dragons: (['okibi', 'shizuku', 'hibana'] as const).map((id) => ({ id, rank: 5, experience: 0, fusions: 0, spares: 0 })), team: ['okibi', 'shizuku', 'hibana'], sealed: 0, events: [], quests: noQuests, lesson: null, tips: [], eventsEndIn: 3_600_000, souls: [], won: [[1, 0]] };
const MOST_DIFFERENT = 0.01;
const LONG_FRAME = 300;
const marsh = Array.from({ length: 300 }, (_, i) => spiral(i)).find((hex) => describeCard(hex).biome === 'marsh')!;

async function open(page: Page, search = '?debug'): Promise<void> {
  await page.route('**/api/me', (route) => route.fulfill({ json: player }));
  await page.route('**/api/friends', (route) => route.fulfill({ json: [{ name: 'Hana', rank: 4, hex: { q: 1, r: -1 } }] }));
  await page.goto(`/${search}`);
  await waitForGame(page);
  await expect(page.locator('body')).toHaveAttribute('data-account', 'member');
}

const battle = (page: Page) =>
  page.evaluate(() => {
    const { tick, dragons, status } = window.ryujin!.game.battle;
    return { tick, dragons: dragons.map(({ id }) => id), status, orders: window.ryujin!.game.recording.length };
  });

const cellAt = (page: Page, q: number, r: number) => page.evaluate((hex) => window.ryujin!.game.screenOf(hex), { q, r });

async function dropCard(page: Page, dragon: string, hex: { q: number; r: number }): Promise<void> {
  await page.locator(`[data-dragon=${dragon}]`).hover();
  const { x, y } = await cellAt(page, hex.q, hex.r);
  await page.mouse.down();
  await page.mouse.move(x, y + 60, { steps: 4 });
  await page.mouse.move(x, y, { steps: 2 });
  await page.mouse.up();
}

const ONLY_SCENE = 'body > :not(#scene) { visibility: hidden !important; }';
const pictureOf = (page: Page): Promise<Buffer> => page.locator('#scene').screenshot({ style: ONLY_SCENE });

function differenceOf(page: Page, one: Buffer, other: Buffer): Promise<number> {
  return page.evaluate(async (pictures) => {
    const [a, b] = await Promise.all(pictures.map(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
      const pen = canvas.getContext('2d')!;
      pen.drawImage(image, 0, 0);
      return pen.getImageData(0, 0, image.width, image.height).data;
    }));
    let different = 0;
    for (let i = 0; i < a!.length; i += 4) if (Math.abs(a![i]! - b![i]!) + Math.abs(a![i + 1]! - b![i + 1]!) + Math.abs(a![i + 2]! - b![i + 2]!) > 60) different += 1;
    return (different * 4) / a!.length;
  }, [one.toString('base64'), other.toString('base64')]);
}

async function stillPicture(page: Page): Promise<Buffer> {
  let last = await pictureOf(page);
  await expect.poll(async () => {
    const previous = last;
    await page.waitForTimeout(700);
    last = await pictureOf(page);
    return differenceOf(page, previous, last);
  }, { timeout: 60_000 }).toBeLessThan(0.001);
  return last;
}

async function removeChance(page: Page): Promise<void> {
  const steady = `Math.random = () => 0.5; { let beat = 0; const next = self.requestAnimationFrame; self.requestAnimationFrame = (draw) => next(() => draw((beat += ${LONG_FRAME}))); }`;
  await page.addInitScript(steady);
  await page.route('**/assets/worker-*.js', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: `${steady}${await response.text()}` });
  });
}

test('a battle drawn by a worker obeys the finger, the pause and the speed', async ({ page }) => {
  await open(page);
  expect(page.workers()).toHaveLength(1);
  await page.evaluate(() => window.ryujin!.start(42));
  await dropCard(page, 'okibi', { q: 2, r: 3 });
  await expect.poll(async () => (await battle(page)).dragons).toEqual(['okibi']);
  await expect.poll(async () => (await battle(page)).tick).toBeGreaterThan(10);
  await expect(page.locator('[data-dragon=okibi]')).toHaveClass(/is-placed/);
  const at = await cellAt(page, 2, 3);
  await page.mouse.click(at.x, at.y);
  await expect(page.locator('#details')).toBeVisible();
  await page.locator('#pause').click();
  await expect(page.locator('#details')).toBeHidden();
  let tick = -1;
  await expect(async () => {
    tick = (await battle(page)).tick;
    await page.waitForTimeout(700);
    expect((await battle(page)).tick).toBe(tick);
  }).toPass();
  await page.locator('#resume').click();
  await page.locator('#speed').click();
  await expect.poll(async () => (await battle(page)).tick).toBeGreaterThan(tick);
  await page.evaluate(() => window.ryujin!.game.skip(20_000));
  await expect(page.locator('#result-title')).toHaveText('Défaite');
  await page.locator('#replay').click();
  await expect.poll(() => battle(page)).toMatchObject({ tick: 0, dragons: [], orders: 0, status: 'running' });
});

test('the map drawn by a worker opens the place under the finger', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Jouer', exact: true }).click();
  await expect(page.locator('#map-top')).toBeVisible();
  await page.waitForTimeout(1500);
  const home = await page.evaluate(() => window.ryujin!.game.map.screenOf({ q: 1, r: 0 }));
  await page.mouse.click(home.x, home.y);
  await expect(page.locator('#sheet-title')).toHaveText('Carte gagnée');
  await page.mouse.move(200, 300);
  await page.mouse.down();
  await page.mouse.move(150, 260, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => {
    const moved = await page.evaluate(() => window.ryujin!.game.map.screenOf({ q: 1, r: 0 }));
    return Math.hypot(moved.x - home.x, moved.y - home.y);
  }).toBeGreaterThan(20);
  const next = await page.evaluate(() => window.ryujin!.game.map.screenOf({ q: 2, r: 0 }));
  await page.mouse.click(next.x, next.y);
  await expect(page.getByRole('button', { name: 'Combattre' })).toBeVisible();
});

test('the sanctuary drawn by a worker welcomes a summon, then gives the terrain back', async ({ page }) => {
  await open(page);
  const draws: Draw[] = [{ dragon: 'sango', fate: 'new', shards: 0, at: Date.now() }];
  await page.route('**/api/summons', (route) => route.fulfill({ json: route.request().method() === 'GET' ? { total: 0, byRarity: { common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 0 }, last: [] } : { player: { ...player, shards: 300 }, draws } }));
  await page.locator('#open-summon').click();
  await expect(page.locator('body')).toHaveClass(/has-sanctuary/, { timeout: 30_000 });
  await page.locator('#summon-one').click();
  await expect(page.locator('#ceremony')).toBeVisible();
  await expect(page.locator('#ceremony')).toHaveAttribute('data-phase', 'reveal', { timeout: 20_000 });
  await page.locator('#ceremony-next').click();
  await expect(page.locator('#ceremony')).toBeHidden();
  await page.locator('#summon [data-home]').first().click();
  await expect(page.locator('body')).not.toHaveClass(/has-sanctuary/);
});

test('both ways of drawing give the same picture', SHARP, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await removeChance(page);
  const steps: [string, () => Promise<void>][] = [
    ['home', async () => {}],
    ['map', () => page.getByRole('button', { name: 'Jouer', exact: true }).click()],
    ['battle', () => page.evaluate(() => window.ryujin!.start(42))],
    ['marsh', () => page.evaluate((hex) => window.ryujin!.preview(hex), marsh)],
  ];
  await open(page, '?debug&drawing=page');
  await page.waitForFunction(() => window.ryujin!.game.stage.scene.children.some(({ quaternion, visible }) => visible && quaternion.w < 0.99));
  const expected = new Map<string, Buffer>();
  for (const [screen, go] of steps) {
    await go();
    expected.set(screen, await stillPicture(page));
  }
  await page.evaluate(() => sessionStorage.clear());
  await open(page);
  expect(page.workers()).toHaveLength(1);
  for (const [screen, go] of steps) {
    await go();
    await expect.poll(async () => differenceOf(page, expected.get(screen)!, await pictureOf(page)), { message: screen, timeout: 60_000 }).toBeLessThan(MOST_DIFFERENT);
  }
});

test('the page draws the game itself when the worker does not arrive', async ({ page }) => {
  await page.route('**/assets/worker-*.js', (route) => route.abort());
  await open(page);
  expect(page.workers()).toHaveLength(0);
  await page.evaluate(() => window.ryujin!.start(42));
  await dropCard(page, 'okibi', { q: 2, r: 3 });
  await expect.poll(async () => (await battle(page)).tick).toBeGreaterThan(5);
});

test('the game starts again without the worker when it cannot draw', async ({ page }) => {
  await page.addInitScript(() => {
    const post = Worker.prototype.postMessage as (message: object) => void;
    Worker.prototype.postMessage = function postMessage(this: Worker, message: object) {
      if ('canvas' in message) this.dispatchEvent(new MessageEvent('message', { data: { failure: 'No graphics' } }));
      else post.call(this, message);
    };
  });
  await open(page);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('ryujin.drawing'))).toBe('page');
  await waitForGame(page);
  expect(page.workers()).toHaveLength(0);
  await page.evaluate(() => window.ryujin!.start(42));
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'play');
});
