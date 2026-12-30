import type { Page } from '@playwright/test';
import type { Player } from '@ryujin/server/protocol';
import type { TipId } from '@ryujin/sim';
import { noQuests } from '../packages/client/test/players.ts';
import { waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const PHONES = [{ width: 320, height: 568 }, { width: 393, height: 852 }, { width: 852, height: 393 }];
const MIN_TAP = 44;
const team = (['shizuku', 'hibana', 'wakaba'] as const).map((id) => ({ id, rank: 7, experience: 140, fusions: 0, spares: 0 }));
const player: Player = { name: 'Alexandre-Louis', rank: 7, experience: 140, shards: 12_345, dragons: team, team: team.map(({ id }) => id), sealed: 1, events: [], quests: noQuests, lesson: null, tips: [], eventsEndIn: 3_600_000, souls: [], won: [[0, 1]] };
const busy: Player = { ...player, quests: { ...noQuests, daily: (['caster', 'bulwark', 'companion'] as const).map((id) => ({ id, dragon: id === 'companion' ? 'wakaba' : null, goal: 1, difficulty: 15, progress: 1 })), news: { count: 12, shards: 335 } } };
const EYES = 0.27;

type Status = 'member' | 'guest' | 'offline';

async function openHome(page: Page, status: Status, tips: TipId[] = [], me = player): Promise<void> {
  await page.route('**/api/me', (route) => {
    if (status === 'offline') return route.abort();
    return route.fulfill(status === 'guest' ? { status: 401, json: { error: 'signed-out' } } : { json: { ...me, tips } });
  });
  await page.route('**/api/friends', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/tips', (route) => route.fulfill({ json: { ...player, tips: [] } }));
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await expect(page.locator('body')).toHaveAttribute('data-account', status);
}

const measure = (page: Page) =>
  page.locator('#home').evaluate((home) => {
    const look = getComputedStyle(home, '::before');
    const board = home.querySelector('#board')!.getBoundingClientRect();
    const buttons = [...home.querySelectorAll('button')].map((button) => button.getBoundingClientRect()).filter(({ height }) => height > 0);
    return {
      picture: look.backgroundImage,
      tall: Number.parseFloat(look.height),
      sunk: -Number.parseFloat(look.marginBottom),
      above: Number.parseFloat(look.marginTop) + Number.parseFloat(look.height) + Number.parseFloat(look.marginBottom) + home.getBoundingClientRect().top + Number.parseFloat(getComputedStyle(home).paddingTop) - board.top,
      spill: [home.scrollHeight - home.clientHeight, home.scrollWidth - home.clientWidth],
      smallest: Math.min(...buttons.map(({ height }) => height)),
      isInside: buttons.every(({ top, bottom, left, right }) => top >= board.top && bottom <= board.bottom && left >= board.left && right <= board.right),
      isWhole: board.top >= 0 && board.bottom <= window.innerHeight,
    };
  });

for (const status of ['member', 'guest', 'offline'] as const) {
  test(`Ryujin stands on the plank of a ${status}`, async ({ page }) => {
    await openHome(page, status);
    for (const phone of PHONES) {
      await page.setViewportSize(phone);
      const { picture, tall, sunk, above, spill, smallest, isInside, isWhole } = await measure(page);
      const at = `at ${phone.width}`;
      expect(picture, at).toContain('ryujin');
      expect(tall, at).toBeGreaterThan(130);
      expect(spill, at).toEqual([0, 0]);
      expect(smallest, at).toBeGreaterThanOrEqual(MIN_TAP);
      expect({ isInside, isWhole }, at).toEqual({ isInside: true, isWhole: true });
      if (phone.height < phone.width) continue;
      expect(sunk, at).toBeGreaterThan(0);
      expect(Math.abs(above), at).toBeLessThan(1);
    }
  });
}

test('the tip of the quests has no outline, the others keep theirs', async ({ page }) => {
  await openHome(page, 'member', ['quests']);
  await expect(page.locator('#open-quests')).toHaveClass(/is-pointed/);
  await expect(page.locator('#open-quests')).toHaveCSS('outline-style', 'none');
  await page.keyboard.press('Tab');
  await page.locator('#open-quests').focus();
  await expect(page.locator('#open-quests')).toHaveCSS('outline-style', 'solid');
  await openHome(page, 'member', ['souls']);
  await expect(page.locator('#open-hoard')).toHaveClass(/is-pointed/);
  await expect(page.locator('#open-hoard')).toHaveCSS('outline-style', 'solid');
});

test('no tip covers the eyes of Ryujin', async ({ page }) => {
  await openHome(page, 'member', ['souls']);
  await expect(page.locator('#toast')).toHaveClass(/is-visible/);
  await expect.poll(() => page.locator('#home').evaluate((home) => getComputedStyle(home, '::before').scale)).toBe('0.72');
  for (const [width, height] of [[320, 568], [360, 560], [375, 553], [393, 852]] as const) {
    await page.setViewportSize({ width, height });
    const { tall, sunk } = await measure(page);
    const board = (await page.locator('#board').boundingBox())!;
    const tip = (await page.locator('#toast').boundingBox())!;
    expect(tip.y + tip.height, `at ${width}`).toBeLessThanOrEqual(board.y + sunk - 0.72 * tall * (1 - EYES));
  }
});

test('the news of the quests stay in their row', async ({ page }) => {
  await openHome(page, 'member', [], busy);
  const strip = page.locator('#open-quests');
  await expect(strip).toHaveAttribute('data-news', '12');
  await expect(page.locator('#home .profile')).toHaveCSS('border-image-source', 'none');
  for (const phone of PHONES) {
    await page.setViewportSize(phone);
    const look = await strip.evaluate((row) => ({ position: getComputedStyle(row, '::after').position, spill: row.scrollWidth - row.clientWidth, lines: Math.round(row.querySelector('#quest-count')!.clientHeight / Number.parseFloat(getComputedStyle(row).fontSize) / 1.2) }));
    expect(look, `at ${phone.width}`).toEqual({ position: 'static', spill: 0, lines: 1 });
  }
});

test('the quests keep the frame of a button', async ({ page }) => {
  await openHome(page, 'member');
  for (const phone of PHONES) {
    await page.setViewportSize(phone);
    const look = await page.locator('#open-quests').evaluate((row) => ({ frame: getComputedStyle(row).borderImageSource, shadow: getComputedStyle(row).boxShadow, inset: row.querySelector('b')!.getBoundingClientRect().left - row.getBoundingClientRect().left }));
    expect(look.frame, `at ${phone.width}`).toContain('burnt-frame');
    expect(look.shadow, `at ${phone.width}`).not.toBe('none');
    expect(look.inset, `at ${phone.width}`).toBeGreaterThan(8);
  }
});

test('the report on the phone is readable and can be reached', async ({ page }) => {
  await openHome(page, 'member');
  await page.locator('#check-report').evaluate((report) => {
    Object.assign(report, { hidden: false, textContent: 'Compatible : 1 000 parties identiques, en 42 secondes. Ce téléphone calcule les combats comme le serveur.' }).dataset['state'] = 'ok';
  });
  await expect(page.locator('#check-report')).toHaveCSS('background-color', 'rgb(26, 10, 5)');
  for (const phone of [...PHONES, { width: 568, height: 320 }]) {
    await page.setViewportSize(phone);
    const [top, bottom] = await page.locator('#home').evaluate((home) => {
      const board = home.querySelector('#board')!;
      home.scrollTop = 0;
      const first = board.getBoundingClientRect().top;
      home.scrollTop = home.scrollHeight;
      return [first, board.getBoundingClientRect().bottom - window.innerHeight];
    });
    expect(top, `at ${phone.width}`).toBeGreaterThanOrEqual(0);
    expect(bottom, `at ${phone.width}`).toBeLessThanOrEqual(0);
  }
});

test('Ryujin breathes, except with reduced motion', async ({ page }) => {
  const motion = () => page.locator('#home').evaluate((home) => getComputedStyle(home, '::before').animationName);
  await openHome(page, 'member');
  expect(await motion()).toBe('home-breath');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await motion()).toBe('none');
});
