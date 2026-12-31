import type { Page } from '@playwright/test';
import type { Chronicle, Draw, Player } from '@ryujin/server/protocol';
import { dragonIds, dragons, rarities, soulIds } from '@ryujin/sim';
import { noQuests } from '../packages/client/test/players.ts';
import { openMap, openTab, waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const PHONES = [{ width: 320, height: 568 }, { width: 393, height: 852 }, { width: 852, height: 393 }];
const MIN_TAP = 44;
const MOST_SCREENS = 1.35;
const pages = {
  summon: ['draw', 'odds', 'past'],
  hoard: ['opening', 'owned', 'chances'],
  collection: rarities,
  training: ['fight', 'team', 'souls'],
  quests: ['daily', 'journey', 'success'],
} as const;
const prefixOf = (id: string): string => (id === 'collection' ? 'gallery' : id);

const player: Player = {
  name: 'Alexandre-Louis',
  rank: 40,
  experience: 31,
  shards: 12_340,
  dragons: dragonIds.map((id, place) => ({ id, rank: 40, experience: 0, fusions: place % 4, spares: place % 9 })),
  team: dragonIds.slice(0, 7),
  sealed: 12,
  events: [],
  quests: noQuests,
  lesson: null,
  tips: [],
  eventsEndIn: 3_600_000,
  souls: Array.from({ length: 400 }, (_, place) => ({ id: place + 1, soul: soulIds[place % soulIds.length]!, dragon: null })),
  won: [[1, 0]],
};
const last: Draw[] = Array.from({ length: 100 }, (_, place) => ({ dragon: dragonIds[(place * 5) % dragonIds.length]!, fate: 'spare', shards: 0, at: Date.now() - place * 40_000_000 }));
const chronicle: Chronicle = { total: 1400, byRarity: { common: 700, uncommon: 392, rare: 210, epic: 77, legendary: 21 }, last };

async function openAs(page: Page, part: Partial<Player> = {}): Promise<void> {
  await page.route('**/api/me', (route) => route.fulfill({ json: { ...player, ...part } }));
  await page.route('**/api/friends', (route) => route.fulfill({ json: [{ name: 'Sam', rank: 20, hex: { q: 1, r: 0 } }, { name: 'Tom', rank: 12, hex: null }] }));
  await page.route('**/api/summons', (route) => route.fulfill({ json: chronicle }));
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await expect(page.locator('#player-name')).toHaveText(player.name);
}

const tabs = (page: Page) => page.getByRole('tab');
const shown = (page: Page) => page.getByRole('tabpanel');

for (const id of Object.keys(pages) as (keyof typeof pages)[]) {
  test(`#${id} shows one part at a time, and stays short for a player who owns everything`, async ({ page }) => {
    await openAs(page);
    await page.locator(`#open-${id}`).click();
    await expect(tabs(page)).toHaveCount(pages[id].length);
    for (const phone of PHONES) {
      await page.setViewportSize(phone);
      for (const tab of pages[id]) {
        const name = `${id}/${tab} at ${phone.width}`;
        await openTab(page, `${prefixOf(id)}/${tab}`);
        await expect(shown(page), name).toHaveCount(1);
        await expect(page.locator('[role=tab][aria-selected=true]:visible'), name).toHaveAttribute('id', `${prefixOf(id)}-tab-${tab}`);
        const { spill, screens } = await shown(page).evaluate((part) => ({ spill: part.scrollWidth - part.clientWidth, screens: part.scrollHeight / part.clientHeight }));
        expect(spill, name).toBeLessThanOrEqual(0);
        if (phone.width === 393) expect(screens, name).toBeLessThan(MOST_SCREENS);
      }
      for (const tab of await tabs(page).all()) {
        const { x, width, height } = (await tab.boundingBox())!;
        expect(height).toBeGreaterThanOrEqual(MIN_TAP);
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x + width).toBeLessThanOrEqual(phone.width);
        expect(await tab.evaluate((part) => part.scrollWidth - part.clientWidth), `${id} at ${phone.width}`).toBeLessThanOrEqual(0);
      }
    }
  });
}

test('the arrows of a keyboard go round the tabs', async ({ page }) => {
  await openAs(page);
  await page.locator('#open-quests').click();
  await tabs(page).first().focus();
  for (const name of ['Voyage', 'Succès', 'Du jour']) {
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name })).toBeFocused();
    await expect(page.getByRole('tabpanel', { name })).toBeVisible();
  }
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('tabpanel', { name: 'Succès' })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(tabs(page).nth(0)).not.toBeFocused();
});

test('a page opens again on its first part, the collection where it was left', async ({ page }) => {
  await openAs(page);
  for (const [id, tab] of [['summon', 'past'], ['quests', 'success'], ['training', 'team'], ['hoard', 'chances']] as const) {
    await page.locator(`#open-${id}`).click();
    await openTab(page, `${id}/${tab}`);
    await page.locator(`#${id} [data-home]`).click();
    await page.locator(`#open-${id}`).click();
    await expect(tabs(page).first(), id).toHaveAttribute('aria-selected', 'true');
    await page.locator(`#${id} [data-home]`).click();
  }
  await page.locator('#open-collection').click();
  await openTab(page, 'gallery/epic');
  await page.locator('#gallery [data-home]').click();
  await page.locator('#open-collection').click();
  await expect(page.locator('#gallery-tab-epic')).toHaveAttribute('aria-selected', 'true');
});

test('without any egg to open, the souls page starts with the souls', async ({ page }) => {
  await openAs(page, { sealed: 0 });
  await page.locator('#open-hoard').click();
  await expect(page.getByRole('tabpanel', { name: 'Mes âmes' })).toBeVisible();
  await expect(page.locator('.lot:visible')).toHaveCount(soulIds.length);
});

test('each rarity tells how many dragons can be fused, until they are', async ({ page }) => {
  await openAs(page, { dragons: [{ id: 'okibi', rank: 1, experience: 0, fusions: 0, spares: 1 }, { id: 'sango', rank: 1, experience: 0, fusions: 1, spares: 1 }] });
  await page.route('**/api/fusions', (route) => route.fulfill({ json: { ...player, dragons: [{ id: 'okibi', rank: 1, experience: 0, fusions: 1, spares: 0 }] } }));
  await page.locator('#open-collection').click();
  const common = page.locator('#gallery-tab-common');
  await expect(common).toHaveAccessibleName('Commun, 1 dragon à fusionner');
  await expect(page.locator('#gallery-tab-uncommon')).toHaveAccessibleName('Peu commun');
  await page.locator('#gallery').getByRole('button', { name: new RegExp(`^${dragons.okibi.name},`) }).click();
  await page.locator('#dossier-fuse').click();
  await page.locator('#dossier-close').click();
  await expect(common).toHaveAccessibleName('Commun');
  await expect(common).toHaveAttribute('data-news', '');
});

test('the friends and the tower face the events, on the same line and at the same size', async ({ page }) => {
  await openAs(page, { events: [{ hex: { q: 1, r: 0 }, event: 'rain' }, { hex: { q: -1, r: 0 }, event: 'spirits' }] });
  await openMap(page);
  await expect(page.locator('#map-friends')).toHaveAccessibleName('2 amis');
  for (const phone of PHONES) {
    await page.setViewportSize(phone);
    const places = await page.locator('#map-top .badge').evaluateAll((badges) => badges.map((badge) => badge.getBoundingClientRect()).map(({ left, right, top, width, height }) => ({ left, right, top, width, height })));
    expect(places).toHaveLength(4);
    expect(new Set(places.map(({ top, width, height }) => `${top} ${width} ${height}`)).size, `at ${phone.width}`).toBe(1);
    expect(places[0]!.left, `at ${phone.width}`).toBeCloseTo(phone.width - places[3]!.right, 0);
    expect(places[2]!.left).toBeGreaterThan(places[1]!.right + 20);
  }
  await page.setViewportSize(PHONES[1]!);
  await page.locator('#map-friends').click();
  await expect(page.locator('#friends')).toBeVisible();
  await expect(page.locator('#friends')).toContainText('Sam');
  await page.locator('#map-tenkaku').click();
  await expect(page.locator('#tenkaku')).toBeVisible();
});
