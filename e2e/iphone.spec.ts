import type { Page } from '@playwright/test';
import { noQuests } from '../packages/client/test/players.ts';
import { openMap, waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const player = { name: 'Aperçu', rank: 2, experience: 109, shards: 60, dragons: ['okibi', 'shizuku', 'hibana'].map((id) => ({ id, rank: 2, experience: 109, fusions: 0, spares: 0 })), team: ['okibi', 'shizuku', 'hibana'], sealed: 0, events: [], quests: noQuests, lesson: null, tips: [], eventsEndIn: 3_600_000, souls: [], won: [[0, 1]] };

interface Phone {
  height: number;
  top: number;
}

async function openFromIcon(page: Page, { height, top }: Phone): Promise<void> {
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setDeviceMetricsOverride', { width: 393, height, deviceScaleFactor: 1, mobile: true, screenWidth: 393, screenHeight: 852 });
  await session.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, bottom: 34 } });
  await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true, configurable: true }));
  await page.route('**/api/me', (route) => route.fulfill({ json: player }));
  await page.route('**/api/friends', (route) => route.fulfill({ json: [] }));
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
}

const boxOf = async (page: Page, selector: string) => (await page.locator(selector).boundingBox())!;

async function expectMistAtTheTop(page: Page, panel: string): Promise<void> {
  const [band, shade] = await page.evaluate((selector) => [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.querySelector(selector)!).backgroundImage], panel);
  expect(band).toBe('rgb(188, 208, 203)');
  expect(shade).toMatch(/^linear-gradient\(rgba\(30, 34, 51, 0\) 59px/);
}

test('the entry page leaves room for the dragon above the title', async ({ page }) => {
  for (const phone of [{ height: 852, top: 59 }, { height: 793, top: 0 }, { height: 734, top: 0 }]) {
    await openFromIcon(page, phone);
    await expect(page.locator('#player-name')).toHaveText(player.name);
    const first = (await page.locator('#home .kanji').isVisible()) ? '#home .kanji' : '#home h1';
    expect((await boxOf(page, first)).y - phone.top).toBeGreaterThan(135);
    const last = await boxOf(page, '#check');
    expect(last.y + last.height).toBeLessThanOrEqual(phone.height - 34);
  }
});

test('the band of the status bar melts into the picture', async ({ page }) => {
  await openFromIcon(page, { height: 793, top: 0 });
  await openMap(page);
  await expect(page.locator('#edge')).toBeVisible();
  const [band, sky] = await page.evaluate(() => [getComputedStyle(document.body).backgroundColor, `#${(window.ryujin!.game.stage.scene.background as unknown as { getHexString(): string }).getHexString()}`]);
  expect(band).toBe('rgb(138, 145, 152)');
  expect(sky).toBe('#bcd0cb');
  await openFromIcon(page, { height: 852, top: 59 });
  await expect(page.locator('#edge')).toBeHidden();
  await openMap(page);
  await expect(page.locator('#edge')).toBeVisible();
  const edge = await boxOf(page, '#edge');
  expect(edge.y).toBe(0);
  expect(edge.height).toBeGreaterThan(59 + 40);
  await page.locator('#map-home').click();
  await page.getByRole('button', { name: 'Mon compte' }).click();
  await expect(page.locator('#account')).toBeVisible();
  const [plank, board] = await page.evaluate(() => [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.querySelector('#account')!).backgroundImage]);
  expect(plank).toBe('rgb(156, 114, 72)');
  expect(board).toContain('cedar');
  await page.evaluate(() => {
    const { game, start } = window.ryujin!;
    start(42);
    game.place('okibi', { q: 2, r: 3 });
  });
  await page.locator('#pause').click();
  await expect(page.locator('#veil')).toBeVisible();
  await expectMistAtTheTop(page, '#veil');
});

test('the loading screen shows before the game is downloaded', async ({ page }) => {
  await page.route('**/*.js', (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('#loading')).toBeVisible();
  await expect(page.locator('#loading .kanji')).toBeVisible();
});

test('the game comes back after the phone took its graphics away', async ({ page }) => {
  await openFromIcon(page, { height: 852, top: 59 });
  const canvas = page.locator('#scene');
  const lose = await canvas.evaluateHandle((node) => (node as HTMLCanvasElement).getContext('webgl2')!.getExtension('WEBGL_lose_context')!);
  await lose.evaluate((graphics) => graphics.loseContext());
  await expect(page.locator('#loading')).toBeVisible();
  await lose.evaluate((graphics) => graphics.restoreContext());
  await expect(page.locator('#loading')).toBeHidden();
});

test('the game reloads by itself when its graphics never come back', async ({ page }) => {
  await openFromIcon(page, { height: 852, top: 59 });
  await page.evaluate(() => {
    document.body.dataset['visit'] = 'first';
    document.querySelector<HTMLCanvasElement>('#scene')!.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext();
  });
  await expect(page.locator('body')).not.toHaveAttribute('data-visit', 'first', { timeout: 20_000 });
  await waitForGame(page);
  await expect(page.locator('#player-name')).toHaveText(player.name);
});
