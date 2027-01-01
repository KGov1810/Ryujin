import type { Page } from '@playwright/test';
import type { Player } from '@ryujin/server/protocol';
import { dragonIds } from '@ryujin/sim';
import { noQuests } from '../packages/client/test/players.ts';
import { openMap, startCard, waitForGame } from './explorer.ts';
import { expect, HASTY, test } from './test.ts';

const player: Player = {
  name: 'Kévin',
  rank: 12,
  experience: 0,
  shards: 340,
  dragons: dragonIds.map((id) => ({ id, rank: 12, experience: 0, fusions: 1, spares: 1 })),
  team: ['okibi', 'shizuku', 'hibana'],
  sealed: 0,
  events: [],
  quests: noQuests,
  lesson: null,
  tips: [],
  eventsEndIn: 3_600_000,
  souls: [{ id: 1, soul: 'ryujin', dragon: null }],
  won: [[1, 0]],
};

async function openHome(page: Page): Promise<void> {
  await page.route('**/api/me', (route) => route.fulfill({ json: player }));
  await page.route('**/api/friends', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/summons', (route) => route.fulfill({ json: { total: 0, byRarity: {}, last: [] } }));
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await expect(page.locator('#player-name')).toHaveText(player.name);
}

function countRequests(page: Page, method: string, path: RegExp): string[] {
  const sent: string[] = [];
  page.on('request', (request) => {
    if (request.method() === method && path.test(request.url())) sent.push(request.url());
  });
  return sent;
}

async function tapTwice(page: Page, selector: string): Promise<void> {
  const { x, y, width, height } = (await page.locator(selector).boundingBox())!;
  const [left, top] = [x + width / 2, y + height / 2];
  await page.touchscreen.tap(left, top);
  await page.waitForTimeout(120);
  await page.touchscreen.tap(left, top);
  await page.waitForTimeout(700);
}

test('a double tap opens the summons without spending a shard', HASTY, async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const devtools = await page.context().newCDPSession(page);
  await devtools.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 24, bottom: 16 } });
  await openHome(page);
  await page.evaluate(() => document.fonts.ready);
  const spent = countRequests(page, 'POST', /summons/);
  const { y, height } = (await page.locator('#open-summon').boundingBox())!;
  await tapTwice(page, '#open-summon');
  await expect(page.locator('#summon')).toBeVisible();
  const under = (await page.locator('#summon-one').boundingBox())!;
  expect(under.y < y + height && y < under.y + under.height).toBe(true);
  expect(spent).toEqual([]);
  await page.route('**/api/summons', (route) => route.abort());
  await page.locator('#summon-one').tap();
  await expect.poll(() => spent.length).toBe(1);
});

test('a double tap never confirms what cannot be undone', HASTY, async ({ page }) => {
  await openHome(page);
  const erased = countRequests(page, 'DELETE', /\/api\/me/);
  const recycled = countRequests(page, 'POST', /recycle/);
  await page.locator('#open-account').click();
  await tapTwice(page, '#erase');
  await expect(page.locator('#erase')).toHaveText('Confirmer : tout effacer');
  await page.locator('#account .return').click();
  await page.locator('#open-hoard').click();
  await page.locator('#hoard-tab-owned').click();
  await page.locator('.lot:visible').first().click();
  await tapTwice(page, '#lot-recycle');
  await expect(page.locator('#lot-recycle')).toHaveClass(/is-armed/);
  expect([erased, recycled]).toEqual([[], []]);
  await page.locator('#lot-recycle').tap();
  await expect.poll(() => recycled.length).toBe(1);
});

test('two fingers never enlarge the page, and one still scrolls it', async ({ page }) => {
  await openHome(page);
  const devtools = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number; id: number }[]) => devtools.send('Input.dispatchTouchEvent', { type, touchPoints });
  await page.locator('#open-collection').click();
  const fingers = (gap: number) => [{ x: 190 - gap, y: 500, id: 1 }, { x: 190 + gap, y: 500, id: 2 }];
  await touch('touchStart', fingers(40));
  for (let gap = 50; gap <= 150; gap += 10) {
    await touch('touchMove', fingers(gap));
    await page.waitForTimeout(16);
  }
  await touch('touchEnd', []);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => visualViewport!.scale)).toBe(1);
  const list = page.locator('#gallery .page:visible');
  await page.setViewportSize({ width: 320, height: 568 });
  await touch('touchStart', [{ x: 160, y: 480, id: 1 }]);
  for (let y = 460; y >= 260; y -= 20) {
    await touch('touchMove', [{ x: 160, y, id: 1 }]);
    await page.waitForTimeout(16);
  }
  await touch('touchEnd', []);
  await expect.poll(() => list.evaluate((node) => node.scrollTop)).toBeGreaterThan(50);
});

test('the back button of the phone goes back one step, and pauses a battle', async ({ page }) => {
  const screen = page.locator('body');
  await openHome(page);
  await page.locator('#open-handbook').click();
  await page.goBack();
  await expect(page.locator('#handbook')).toBeHidden();
  await expect(screen).toHaveAttribute('data-screen', 'home');
  await page.locator('#open-collection').click();
  await page.locator('#gallery').getByRole('button', { name: /^Okibi,/ }).click();
  await expect(page.locator('#dossier')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#dossier')).toBeHidden();
  await expect(screen).toHaveAttribute('data-screen', 'collection');
  await page.goBack();
  await expect(screen).toHaveAttribute('data-screen', 'home');
  await page.route('**/api/battles', (route) => route.fulfill({ status: 201, json: { id: 'alone', seed: 4, hex: { q: 0, r: 1 }, event: null, ranks: { okibi: 12 }, fusions: {}, souls: {} } }));
  await openMap(page);
  await startCard(page);
  for (let times = 0; times < 2; times++) {
    await page.goBack();
    await expect(page.locator('#veil')).toBeVisible();
    await expect(screen).toHaveAttribute('data-screen', 'play');
  }
  await page.locator('#quit').click();
  await page.goBack();
  await expect(screen).toHaveAttribute('data-screen', 'home');
  await page.goBack();
  expect(page.url()).toBe('about:blank');
});
