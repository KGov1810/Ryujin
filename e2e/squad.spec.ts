import type { Page } from '@playwright/test';
import type { ErrorCode, Player, StartRequest, Ticket } from '@ryujin/server/protocol';
import { hexDistance, SANCTUARY, spiral, summonableIds } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import { noQuests } from '../packages/client/test/players.ts';
import { openCard, openMap, waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const MIN_TAP = 44;
const starters: DragonId[] = ['okibi', 'shizuku', 'hibana'];
const collection: DragonId[] = [...starters, 'ishigaki', 'sango', 'kurayami'];
const lands = Array.from({ length: 217 }, (_, index) => spiral(index)).filter((hex) => hexDistance(hex, SANCTUARY) > 0);

const playerOf = (rank: number, owned: readonly DragonId[], team: DragonId[], won: Player['won'] = []): Player => ({
  name: 'Kévin',
  rank,
  experience: 0,
  shards: 0,
  dragons: owned.map((id, index) => ({ id, rank: Math.max(1, rank - (index % 3)), experience: 0, fusions: index % 6, spares: 0 })),
  team,
  sealed: 0,
  events: [],
  quests: noQuests,
  lesson: null,
  tips: [],
  eventsEndIn: 3_600_000,
  souls: [],
  won,
});

interface Server {
  requests: StartRequest[];
  refusal: ErrorCode | null;
}

async function openAs(page: Page, player: Player): Promise<Server> {
  const server: Server = { requests: [], refusal: null };
  await page.route('**/api/me', (route) => route.fulfill({ json: player }));
  await page.route('**/api/friends', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/battles', (route) => {
    const request = route.request().postDataJSON() as StartRequest;
    server.requests.push(request);
    if (server.refusal) return route.fulfill({ status: 409, json: { error: server.refusal } });
    const fighters = player.dragons.filter(({ id }) => request.team.includes(id));
    const ticket: Ticket = {
      id: 'battle',
      seed: 7,
      hex: request.hex,
      ranks: Object.fromEntries(fighters.map(({ id, rank }) => [id, rank])),
      fusions: Object.fromEntries(fighters.map(({ id, fusions }) => [id, fusions])),
      souls: {},
      event: request.event,
    };
    return route.fulfill({ json: ticket });
  });
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await openMap(page);
  await openCard(page);
  return server;
}

const opener = (page: Page) => page.locator('#open-squad');
const recruit = (page: Page, name: string) => page.locator('#squad-dragons').getByRole('button', { name });
const fight = (page: Page) => page.getByRole('button', { name: 'Combattre' });
const done = (page: Page) => page.getByRole('button', { name: 'Retour à la carte' });

test('the chosen team is sent to the server and fights', async ({ page }) => {
  const server = await openAs(page, playerOf(9, collection, starters));
  await expect(opener(page)).toHaveAccessibleName('Équipe : Okibi, Shizuku, Hibana');
  await opener(page).click();
  await expect(page.locator('#squad-count')).toHaveText('3 sur 3');
  await expect(page.locator('#squad-next')).toHaveText('Une 4e place s’ouvre au niveau 10.');
  await expect(page.locator('#squad-threat')).toContainText('en forêt');
  await recruit(page, 'Shizuku').click();
  await recruit(page, 'Sango').click();
  await expect(page.locator('#squad-note')).toContainText('Sango, peu commun, coûte 6. Son jet traverse');
  await done(page).click();
  await expect(opener(page)).toHaveAccessibleName('Équipe : Okibi, Hibana, Sango');
  await fight(page).click();
  await expect(page.locator('#toast')).toHaveText('Glisse un dragon sur une case d’herbe.');
  expect(server.requests.map(({ team }) => team)).toEqual([['okibi', 'hibana', 'sango']]);
  expect(await page.locator('#tray .card').evaluateAll((cards) => cards.map((card) => (card as HTMLElement).dataset['dragon']))).toEqual(['okibi', 'hibana', 'sango']);
  expect(await page.evaluate(() => window.ryujin!.game.battle.fusions)).toEqual({ okibi: 0, hibana: 2, sango: 4 });
  await page.locator('#pause').click();
  await page.getByRole('button', { name: 'Quitter le niveau' }).click();
  await openCard(page);
  await expect(opener(page)).toHaveAccessibleName('Équipe : Okibi, Hibana, Sango');
});

test('a full team refuses one more dragon and an empty one tells what comes next', async ({ page }) => {
  await openAs(page, playerOf(9, collection, starters));
  await opener(page).click();
  await recruit(page, 'Kurayami').click();
  await expect(page.locator('#squad-alert')).toHaveText('Ton équipe est pleine : retire d’abord un dragon.');
  await expect(page.locator('#squad-note')).toContainText('Kurayami, légendaire, coûte 20.');
  await expect(recruit(page, 'Kurayami')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#squad-count')).toHaveText('3 sur 3');
  for (const name of ['Okibi', 'Shizuku', 'Hibana']) await recruit(page, name).click();
  await expect(page.locator('#squad-count')).toHaveText('0 sur 3');
  await expect(page.locator('#squad-alert')).toHaveText('Ton équipe est vide : en revenant à la carte, tu reprends Okibi, Shizuku et Hibana.');
  await recruit(page, 'Kurayami').click();
  await expect(page.locator('#squad-alert')).toContainText('tu commences avec 20 d’énergie');
  await recruit(page, 'Okibi').click();
  await expect(page.locator('#squad-alert')).toBeEmpty();
});

test('the choice survives the map, a refreshed account and a reload', async ({ page }) => {
  const server = await openAs(page, playerOf(12, collection, starters));
  await expect(opener(page)).toHaveAccessibleName('Équipe : Okibi, Shizuku, Hibana, 1 place libre');
  await opener(page).click();
  await recruit(page, 'Okibi').click();
  await recruit(page, 'Kurayami').click();
  await done(page).click();
  const chosen = 'Équipe : Shizuku, Hibana, Kurayami, 1 place libre';
  await expect(opener(page)).toHaveAccessibleName(chosen);
  server.refusal = 'unreachable';
  const refreshed = page.waitForResponse('**/api/me');
  await fight(page).click();
  await refreshed;
  await expect(page.locator('#toast')).toContainText('plus accessible');
  await expect(opener(page)).toHaveAccessibleName(chosen);
  await page.reload();
  await openMap(page);
  await openCard(page);
  await expect(opener(page)).toHaveAccessibleName(chosen);
});

test('a team refused by the server can be chosen again', async ({ page }) => {
  const server = await openAs(page, playerOf(9, collection, starters));
  await opener(page).click();
  await recruit(page, 'Okibi').click();
  await done(page).click();
  server.refusal = 'team';
  await fight(page).click();
  await expect(page.locator('#squad')).toBeVisible();
  await expect(page.locator('#squad-note')).toHaveText('Cette équipe n’est plus valable. Choisis de nouveau tes dragons.');
  await expect(page.locator('#squad-count')).toHaveText('3 sur 3');
  await done(page).click();
  server.refusal = null;
  await fight(page).click();
  await expect(page.locator('#tray .card')).toHaveCount(3);
});

for (const refusal of [null, 'unreachable'] as const) {
  test(`a battle ${refusal ? 'refused' : 'granted'} too late leaves the summon on the screen`, async ({ page }) => {
    const player = { ...playerOf(9, collection, starters), shards: 340 };
    const server = await openAs(page, player);
    server.refusal = refusal;
    let answer = (): void => {};
    const held = new Promise<void>((resolve) => {
      answer = resolve;
    });
    await page.route('**/api/battles', async (route) => {
      await held;
      await route.fallback();
    });
    await page.route('**/api/summons', (route) => {
      const isSummon = route.request().method() === 'POST';
      return route.fulfill({ json: isSummon ? { player, draws: [{ dragon: 'tsurara', fate: 'new', shards: 0, at: Date.now() }] } : { total: 0, byRarity: {}, last: [] } });
    });
    await fight(page).click();
    await page.locator('#map-home').click();
    await page.locator('#open-summon').click();
    await page.locator('#summon-one').click();
    const ceremony = page.getByRole('dialog', { name: 'Invocation' });
    await expect(ceremony).toBeVisible();
    answer();
    await expect(page.locator('#explore')).toBeEnabled();
    await expect(page.locator('body')).toHaveAttribute('data-screen', 'summon');
    await expect(ceremony).toContainText('Tsurara');
  });
}

test('Ishigaki alone is sent to the road', async ({ page }) => {
  await openAs(page, playerOf(9, collection, ['ishigaki']));
  await fight(page).click();
  await expect(page.locator('#toast')).toHaveText('Glisse un dragon sur une case du chemin.');
});

test('nine dragons fit every map sheet, upright and sideways', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openAs(page, playerOf(60, summonableIds, summonableIds.slice(3, 12), lands.map(({ q, r }) => [q, r])));
  await expect(page.locator('#squad-places [data-element]')).toHaveCount(9);
  for (const [width, height] of [[320, 568], [852, 393]] as const) {
    await page.setViewportSize({ width, height });
    const sheets = await page.evaluate(() => {
      const { atlas, game } = window.ryujin!;
      const box = (id: string) => document.getElementById(id)!.getBoundingClientRect();
      return game.map.openPlaces().map((hex) => {
        atlas.choose(hex);
        const sheet = document.getElementById('sheet')!;
        return { top: box('sheet').top, hidden: sheet.scrollHeight - sheet.clientHeight, gap: box('explore').top - box('open-squad').bottom, bottom: box('explore').bottom, tap: Math.min(box('open-squad').height, box('explore').height) };
      });
    });
    expect(sheets.length).toBeGreaterThan(40);
    expect(Math.min(...sheets.map(({ top }) => top))).toBeGreaterThanOrEqual(12);
    expect(Math.max(...sheets.map(({ hidden }) => hidden))).toBeLessThanOrEqual(1);
    expect(Math.min(...sheets.map(({ gap }) => gap))).toBeGreaterThan(0);
    expect(Math.max(...sheets.map(({ bottom }) => bottom))).toBeLessThan(height);
    expect(Math.min(...sheets.map(({ tap }) => tap))).toBeGreaterThanOrEqual(MIN_TAP);

    await opener(page).click();
    await expect(page.locator('#squad-count')).toHaveText('9 sur 9');
    await expect(page.locator('#squad-next')).toBeEmpty();
    await expect(done(page)).toBeInViewport({ ratio: 1 });
    for (const name of ['Okibi', 'Kurayami']) {
      await recruit(page, name).click();
      await expect(page.locator('#squad-alert')).toContainText('Ton équipe est pleine');
      await expect(recruit(page, name)).toBeInViewport({ ratio: 1 });
      await expect(done(page)).toBeInViewport({ ratio: 1 });
    }
    expect(await page.locator('#squad-dragons button').evaluateAll((tiles) => tiles.filter((tile) => tile.getBoundingClientRect().right > innerWidth || tile.scrollWidth > tile.clientWidth).length)).toBe(0);
    await done(page).click();
    await expect(fight(page)).toBeInViewport({ ratio: 1 });
  }
});
