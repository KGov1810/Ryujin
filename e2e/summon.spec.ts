import type { Page } from '@playwright/test';
import type { Chronicle, Draw, ErrorCode, Player, SummonRequest } from '@ryujin/server/protocol';
import { dragonIds, dragons, rarities, recycledShards } from '@ryujin/sim';
import type { DragonId, Fate, Rarity } from '@ryujin/sim';
import { noQuests } from '../packages/client/test/players.ts';
import { openTab, waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const CALM = 600;
const MIN_TAP = 44;
const day = 86_400_000;
const nobody: Record<Rarity, number> = { common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 0 };
const empty: Chronicle = { total: 0, byRarity: nobody, last: [] };

const drawOf = (dragon: DragonId, fate: Fate = 'new', at = Date.now()): Draw => ({ dragon, fate, at, shards: fate === 'shards' ? recycledShards[dragons[dragon].rarity] : 0 });

const ten = [drawOf('okibi', 'spare'), drawOf('tsurara'), drawOf('okibi', 'shards'), drawOf('kazan'), drawOf('hibana', 'spare'), drawOf('suigin'), drawOf('wakaba', 'spare'), drawOf('nichirin'), drawOf('sango', 'spare'), drawOf('tsurara', 'spare')];

interface Server {
  shards: number;
  draws: Draw[];
  chronicle: Chronicle | null;
  isCut: boolean;
  refusal: ErrorCode | null;
  requests: SummonRequest[];
}

const serve = (part: Partial<Server> = {}): Server => ({ shards: 340, draws: [drawOf('tsurara')], chronicle: empty, isCut: false, refusal: null, requests: [], ...part });

async function openSummon(page: Page, server: Server): Promise<void> {
  const player = (): Player => ({ name: 'Élève', rank: 7, experience: 0, shards: server.shards, dragons: [], team: [], sealed: 0, events: [], quests: noQuests, lesson: null, tips: [], eventsEndIn: 3_600_000, souls: [], won: [] });
  await page.clock.install();
  await page.route('**/api/me', (route) => route.fulfill({ json: player() }));
  await page.route('**/api/summons', (route) => {
    if (route.request().method() === 'GET') return server.chronicle ? route.fulfill({ json: server.chronicle }) : route.abort();
    const request = route.request().postDataJSON() as SummonRequest;
    const isKnown = server.requests.some(({ id }) => id === request.id);
    server.requests.push(request);
    if (server.refusal) return route.fulfill({ status: 500, json: { error: server.refusal } });
    if (!isKnown) server.shards -= request.count * 100;
    return server.isCut ? route.abort() : route.fulfill({ json: { player: player(), draws: server.draws } });
  });
  await visitSummon(page);
}

async function visitSummon(page: Page): Promise<void> {
  await page.clock.resume();
  await page.goto('/');
  await waitForGame(page);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 20_000));
  await page.locator('#open-summon').click();
}

const ceremony = (page: Page) => page.getByRole('dialog', { name: 'Invocation' });
const words = (page: Page) => ceremony(page).getByRole('status');
const one = (page: Page) => page.getByRole('button', { name: 'Invoquer, 100 éclats' });
const many = (page: Page) => page.getByRole('button', { name: /^Invoquer 10, 1\s000 éclats$/ });
const pending = (page: Page) => page.evaluate(() => localStorage.getItem('ryujin.summon'));

async function tapSky(page: Page): Promise<void> {
  await page.clock.fastForward(CALM);
  await page.mouse.click(200, 300);
}

const endEntrance = (page: Page) => page.evaluate(() => {
  for (const animation of document.querySelector('#ceremony')!.getAnimations({ subtree: true })) if (animation.effect!.getComputedTiming().iterations !== Infinity) animation.finish();
});

test('a single summon climbs, reveals a new dragon and only then shows the shards', async ({ page }) => {
  const server = serve();
  await openSummon(page, server);
  await expect(page.locator('#tally-note')).toContainText('Le premier t’attend');
  await one(page).click();
  await expect(ceremony(page)).toBeVisible();
  await expect(ceremony(page).getByRole('button', { name: 'Passer' })).toBeFocused();
  await expect(words(page)).toHaveText('');
  await expect(page.locator('#summon-shards')).toHaveText('340');
  expect(await pending(page)).toContain(server.requests[0]!.id);

  await page.clock.fastForward(4900);
  await expect(words(page)).toHaveText('');
  await page.clock.fastForward(100);
  await expect(words(page)).toContainText('Peu commun');
  await expect(words(page)).toContainText('Tsurara');
  await expect(words(page)).toContainText('Nouveau dragon !');
  expect(await pending(page)).toBeNull();
  await expect(page.locator('#summon-shards')).toHaveText('340');

  server.chronicle = { total: 1, byRarity: { ...nobody, uncommon: 1 }, last: server.draws };
  await page.clock.fastForward(CALM);
  await ceremony(page).getByRole('button', { name: 'Continuer' }).click();
  await expect(ceremony(page)).toBeHidden();
  await expect(page.locator('#summon-shards')).toHaveText('240');
  await expect(page.locator('#tally-note')).toHaveText('1 dragon invoqué');
  await expect(page.locator('#tally [data-rarity=uncommon]')).toContainText('100 %');
  await expect(page.locator('#history-days li')).toHaveCount(1);
  await expect(one(page)).toBeFocused();
  await openTab(page, 'summon/past');
  await expect(page.getByRole('heading', { name: 'Aujourd’hui' })).toBeVisible();
  expect(server.requests.map(({ count }) => count)).toEqual([1]);
});

test('a tap skips the climb, another goes on, and Escape does the same', async ({ page }) => {
  await openSummon(page, serve({ draws: [drawOf('kurayami', 'shards')] }));
  await one(page).click();
  await expect(ceremony(page)).toBeVisible();
  await page.mouse.click(200, 300);
  await expect(words(page)).toHaveText('');
  await tapSky(page);
  await expect(words(page)).toContainText('Kurayami');
  await expect(words(page)).toContainText('Doublon en trop : +100 éclats');
  await page.mouse.click(200, 300);
  await expect(ceremony(page)).toBeVisible();
  await tapSky(page);
  await expect(ceremony(page)).toBeHidden();

  await one(page).click();
  await expect(ceremony(page)).toBeVisible();
  await page.clock.fastForward(CALM);
  await page.keyboard.press('Escape');
  await expect(words(page)).toContainText('Légendaire');
  await page.clock.fastForward(CALM);
  await page.keyboard.press('Escape');
  await expect(ceremony(page)).toBeHidden();
});

test('coming back from the background finds the dragon', async ({ page }) => {
  await openSummon(page, serve({ draws: [drawOf('kurayami')] }));
  await one(page).click();
  await expect(ceremony(page)).toBeVisible();
  await page.clock.fastForward(20_000);
  await expect(ceremony(page)).toHaveAttribute('data-phase', 'reveal');
  await expect(words(page)).toContainText('Kurayami');
});

test('ten summons play one after the other, then fit in a summary', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const server = serve({ shards: 1240, draws: ten });
  await openSummon(page, server);
  await expect(page.locator('#player-shards')).toHaveText('1 240');
  await many(page).click();
  await expect(page.locator('#ceremony-count')).toHaveText('1 sur 10');
  await tapSky(page);
  await expect(words(page)).toContainText('Okibi');
  await tapSky(page);
  await expect(page.locator('#ceremony-count')).toHaveText('2 sur 10');
  await expect(words(page)).toHaveText('');
  await page.clock.fastForward(1900);
  await expect(words(page)).toHaveText('');
  await page.clock.fastForward(100);
  await expect(words(page)).toContainText('Tsurara');
  expect(await pending(page)).not.toBeNull();

  await page.getByRole('button', { name: 'Tout passer' }).click();
  await expect(words(page)).toContainText('Tes 10 dragons');
  await expect(words(page)).toContainText('4 nouveaux, 5 doublons, +10 éclats');
  const tiles = page.locator('#ceremony-haul li');
  await expect(tiles).toHaveCount(10);
  await expect(tiles.nth(7)).toHaveAttribute('data-rarity', 'legendary');
  await expect(tiles.nth(7)).toContainText('Nichirin');
  await expect(tiles.nth(7)).toContainText('Nouveau');
  await expect(tiles.nth(2)).toContainText('+10 éclats');
  expect(await pending(page)).toBeNull();
  expect(await tiles.evaluateAll((all) => all.filter((tile) => tile.scrollWidth > tile.clientWidth).length)).toBe(0);
  await page.clock.fastForward(CALM);
  await page.mouse.click(160, 200);
  await expect(ceremony(page)).toBeVisible();
  await page.getByRole('button', { name: 'C’est bon' }).click();
  await expect(ceremony(page)).toBeHidden();
  await expect(page.locator('#summon-shards')).toHaveText('240');
  expect(server.requests.map(({ count }) => count)).toEqual([10]);
});

test('missing shards are told kindly', async ({ page }) => {
  const server = serve({ shards: 60 });
  await openSummon(page, server);
  await expect(one(page)).toBeDisabled();
  await expect(many(page)).toBeDisabled();
  await expect(page.locator('#summon-note')).toContainText('Encore 40 éclats et tu pourras invoquer un dragon');
  server.shards = 340;
  await visitSummon(page);
  await expect(one(page)).toBeEnabled();
  await expect(many(page)).toBeDisabled();
  await expect(page.locator('#summon-note')).toContainText('Encore 660 éclats');
});

test('a cut keeps the summon, and the same request brings its dragon back', async ({ page }) => {
  const server = serve({ isCut: true });
  await openSummon(page, server);
  await one(page).click();
  await expect(page.locator('#summon-note')).toContainText('Ton invocation est gardée');
  await expect(one(page)).toBeDisabled();
  await expect(page.locator('#summon-shards')).toHaveText('340');
  await page.getByRole('button', { name: 'Réessayer' }).click();
  await expect.poll(() => server.requests.length).toBe(2);
  await expect(page.locator('#summon-note')).toContainText('Ton invocation est gardée');

  server.isCut = false;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(ceremony(page)).toBeVisible();
  await tapSky(page);
  await expect(words(page)).toContainText('Tsurara');
  await tapSky(page);
  await expect(page.locator('#summon-shards')).toHaveText('240');
  await expect(page.locator('#summon-retry')).toBeHidden();
  await expect(one(page)).toBeEnabled();
  expect(server.requests).toHaveLength(3);
  expect(new Set(server.requests.map(({ id }) => id)).size).toBe(1);
});

test('a kept summon comes back by itself, and Home tells that it is waiting', async ({ page }) => {
  const server = serve({ isCut: true });
  await openSummon(page, server);
  await one(page).click();
  await expect(page.locator('#summon-note')).toContainText('Ton invocation est gardée');
  await page.locator('#summon').getByRole('button', { name: 'Accueil' }).click();
  await expect(page.locator('#open-summon')).toHaveAccessibleName('Invoquer, une invocation en attente');
  await page.locator('#open-summon').click();
  await expect.poll(() => server.requests.length).toBe(2);
  await expect(page.locator('#summon-note')).toContainText('Ton invocation est gardée');
  server.isCut = false;
  await page.clock.fastForward(6000);
  await expect(ceremony(page)).toBeVisible();
  await tapSky(page);
  await tapSky(page);
  await expect(ceremony(page)).toBeHidden();
  await page.locator('#summon').getByRole('button', { name: 'Accueil' }).click();
  await expect(page.locator('#open-summon')).toHaveAccessibleName('Invoquer');
  expect(new Set(server.requests.map(({ id }) => id)).size).toBe(1);
});

test('a late recovery code closes the summon instead of hiding it', async ({ page }) => {
  const server = serve();
  await openSummon(page, server);
  let answer = (): void => {};
  const held = new Promise<void>((resolve) => {
    answer = resolve;
  });
  await page.route('**/api/recovery-code', async (route) => {
    await held;
    await route.fulfill({ json: { recovery: 'ABCD-EFGH-JKLM-NPQR' } });
  });
  await page.locator('#summon').getByRole('button', { name: 'Accueil' }).click();
  await page.locator('#open-account').click();
  await page.locator('#renew').click();
  await page.locator('#account').getByRole('button', { name: 'Accueil' }).click();
  await page.locator('#open-summon').click();
  await one(page).click();
  await expect(ceremony(page)).toBeVisible();
  answer();
  await expect(page.locator('#code-value')).toHaveText('ABCD-EFGH-JKLM-NPQR');
  await expect(ceremony(page)).toBeHidden();
  await page.getByRole('button', { name: 'C’est noté' }).click();
  await expect(page.locator('#home')).toBeVisible();
});

test('a summon kept before the game was closed plays when the screen opens again', async ({ page }) => {
  const server = serve();
  await openSummon(page, server);
  await one(page).click();
  await expect(ceremony(page)).toBeVisible();
  await visitSummon(page);
  await expect(ceremony(page)).toBeVisible();
  await tapSky(page);
  await expect(words(page)).toContainText('Tsurara');
  expect(server.requests).toHaveLength(2);
  expect(server.requests[1]).toEqual(server.requests[0]);
});

test('a server error keeps the summon without insisting, a refusal gives it up', async ({ page }) => {
  const server = serve({ refusal: 'internal' });
  await openSummon(page, server);
  await one(page).click();
  await expect(page.locator('#summon-note')).toContainText('Le serveur a rencontré un problème. Réessaie dans un instant. Ton invocation est gardée.');
  await page.clock.fastForward(20_000);
  expect(server.requests).toHaveLength(1);
  server.refusal = 'shards';
  server.shards = 40;
  await page.getByRole('button', { name: 'Réessayer' }).click();
  await expect(page.locator('#summon-note')).toContainText('Il te manque des éclats');
  await expect(page.locator('#summon-shards')).toHaveText('40');
  await expect(page.locator('#summon-retry')).toBeHidden();
  await expect(one(page)).toBeDisabled();
  expect(await pending(page)).toBeNull();
  expect(server.requests).toHaveLength(2);
});

test('a double tap summons once, and leaving the screen keeps the animation for later', async ({ page }) => {
  const server = serve();
  await openSummon(page, server);
  let answer = (): void => {};
  const held = new Promise<void>((resolve) => {
    answer = resolve;
  });
  await page.route('**/api/summons', async (route) => {
    if (route.request().method() === 'POST') await held;
    await route.fallback();
  });
  await page.locator('#summon-one').evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await expect(one(page)).toBeDisabled();
  await page.locator('#summon').getByRole('button', { name: 'Accueil' }).click();
  answer();
  await expect(page.locator('#player-shards')).toHaveText('240');
  await expect(ceremony(page)).toBeHidden();
  expect(server.requests).toHaveLength(1);
  await page.locator('#open-summon').click();
  await expect(ceremony(page)).toBeVisible();
  expect(server.requests[1]!.id).toBe(server.requests[0]!.id);
});

test('every rate is displayed and they add up to 100 %', async ({ page }) => {
  await openSummon(page, serve({ chronicle: null }));
  await expect(page.locator('#tally-note')).toContainText('Ton historique s’affichera au retour du réseau');
  await expect(page.locator('#history')).toBeHidden();
  const sumOf = async (selector: string): Promise<number> => (await page.locator(selector).allTextContents()).reduce((sum, text) => sum + Number(text.replace(/[^\d,]/g, '').replace(',', '.')), 0);
  await expect(page.locator('#odds .fold-head b')).toHaveCount(rarities.length);
  expect(await sumOf('#odds .fold-head b')).toBe(100);
  expect(await sumOf('#summon-rates b')).toBe(100);
  await page.getByRole('button', { name: /^Tes chances/ }).click();
  await expect(page.getByRole('heading', { name: 'Tes chances' })).toBeVisible();
  await expect(page.locator('#odds .summon-tile')).toHaveCount(dragonIds.length);
  expect(Math.abs((await sumOf('#odds .summon-tile span')) - 100)).toBeLessThan(0.1);
  await expect(page.locator('#odds .fold[data-rarity=epic]')).toContainText(/5,5\s%/);
  await expect(page.locator('#odds .fold[data-rarity=legendary]')).toContainText('+100 éclats');
});

test('the light climbs a colour at a time and never betrays the next one', async ({ page }) => {
  await page.route('**/summon/shrine.glb', (route) => route.abort());
  await openSummon(page, serve({ draws: [drawOf('kurayami')] }));
  await one(page).click();
  await expect(ceremony(page)).toBeVisible();
  const seen = await page.evaluate((moments) => moments.map((moment) => {
    for (const animation of document.getAnimations()) {
      animation.pause();
      animation.currentTime = moment;
    }
    return [...document.querySelectorAll<HTMLElement>('#stage [data-rarity]')].filter((light) => Number(getComputedStyle(light).opacity) > 0).map((light) => light.dataset['rarity']);
  }), [1900, 2900, 3900, 5400, 6900, 7700]);
  expect(seen.map((colours) => new Set(colours).size)).toEqual([0, 1, 2, 3, 4, 5]);
  const moving = await page.evaluate(() => [...new Set(document.querySelector('#summon')!.getAnimations({ subtree: true }).flatMap((animation) => (animation.effect as KeyframeEffect).getKeyframes().flatMap((frame) => Object.keys(frame))))]);
  expect(moving.filter((key) => !['offset', 'computedOffset', 'easing', 'composite', 'opacity', 'transform'].includes(key))).toEqual([]);
});

test('reduced motion reveals the dragon at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openSummon(page, serve({ draws: [drawOf('kurayami')] }));
  await one(page).click();
  await expect(words(page)).toContainText('Kurayami');
  expect(await page.evaluate(() => document.querySelector('#ceremony')!.getAnimations({ subtree: true }).filter((animation) => animation instanceof CSSAnimation).length)).toBe(0);
  await expect(page.locator('#ceremony-portrait')).toHaveJSProperty('complete', true);
});

for (const size of [{ width: 320, height: 568 }, { width: 393, height: 852 }, { width: 852, height: 393 }]) {
  test(`the screen, the reveal and the summary fit ${size.width}×${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    const last = Array.from({ length: 100 }, (_, i) => drawOf(dragonIds[i % dragonIds.length]!, i % 2 ? 'shards' : 'spare', Date.now() - Math.trunc(i / 9) * day));
    await openSummon(page, serve({ shards: 1240, draws: ten, chronicle: { total: 1234, byRarity: { ...nobody, common: 1234 }, last } }));
    await expect(page.locator('#history-days .fold-head b')).toHaveText(['9 dragons', '9 dragons', '9 dragons', '9 dragons', '64 dragons']);
    for (const tab of ['odds', 'past', 'draw']) {
      await openTab(page, `summon/${tab}`);
      for (const fold of await page.locator('#summon .page:not([hidden]) .fold-head[aria-expanded=false]').all()) {
        await fold.click();
        expect(await page.locator('#summon .page:not([hidden])').evaluate((panel) => panel.scrollWidth - panel.clientWidth)).toBe(0);
        expect(await page.locator('#summon li:visible').evaluateAll((tiles) => tiles.filter((tile) => tile.scrollWidth > tile.clientWidth).map((tile) => tile.textContent))).toEqual([]);
      }
      await expect(page.locator('#summon .page:not([hidden]) .fold.is-open')).toHaveCount(tab === 'draw' ? 0 : 1);
    }
    const fits = async (selector: string): Promise<void> => {
      const { x, y, width, height } = (await page.locator(selector).boundingBox())!;
      expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(size.width);
      expect(y + height).toBeLessThanOrEqual(size.height);
    };
    for (const button of [one(page), many(page)]) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(MIN_TAP);
    await fits('#summon-one');
    await many(page).click();
    await expect(ceremony(page)).toBeVisible();
    await tapSky(page);
    await page.clock.fastForward(CALM);
    await endEntrance(page);
    for (const part of ['#ceremony-name', '#ceremony-fate', '#ceremony-next', '#ceremony-all']) await fits(part);
    expect((await page.locator('#ceremony-all').boundingBox())!.height).toBeGreaterThanOrEqual(MIN_TAP);
    await page.locator('#ceremony-all').click();
    await endEntrance(page);
    await fits('#ceremony-haul');
    await fits('#ceremony-next');
  });
}
