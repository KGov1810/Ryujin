import type { Locator, Page } from '@playwright/test';
import type { ErrorCode, OpenRequest, OwnedSoul, Player, RecycleRequest } from '@ryujin/server/protocol';
import { rarities, recycledShards, soulIds, souls } from '@ryujin/sim';
import type { DragonId, SoulId } from '@ryujin/sim';
import { effectOf } from '../packages/client/src/ui/soul-texts.ts';
import { noQuests } from '../packages/client/test/players.ts';
import { createGame, openTab, waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const CALM = 600;
const SLOW_ARRIVAL = 60_000;
const MIN_TAP = 44;
const SMALL = { width: 320, height: 568 };
const PHONES = [SMALL, { width: 393, height: 852 }, { width: 852, height: 393 }];
const ten: SoulId[] = ['slayer', 'force', 'ryujin', 'twin', 'mist', 'huntress', 'spyglass', 'embers', 'economy', 'wisdom'];

interface Server {
  sealed: number;
  owned: OwnedSoul[];
  shards: number;
  found: SoulId[];
  isCut: boolean;
  refusal: ErrorCode | null;
  openings: OpenRequest[];
  recycled: number[];
}

let last = 0;
const own = (soul: SoulId, dragon: DragonId | null = null): OwnedSoul => ({ id: ++last, soul, dragon });
const serve = (part: Partial<Server> = {}): Server => ({ sealed: 1, owned: [], shards: 340, found: ['slayer'], isCut: false, refusal: null, openings: [], recycled: [], ...part });

async function openHoard(page: Page, server: Server): Promise<void> {
  const answers = new Map<string, OwnedSoul[]>();
  const player = (): Player => ({ name: 'Élève', rank: 7, experience: 0, shards: server.shards, dragons: [], team: [], sealed: server.sealed, events: [], quests: noQuests, lesson: null, tips: [], eventsEndIn: 3_600_000, souls: server.owned, won: [] });
  await page.clock.install();
  await page.route('**/api/me', (route) => route.fulfill({ json: player() }));
  await page.route('**/api/souls/open', (route) => {
    const request = route.request().postDataJSON() as OpenRequest;
    server.openings.push(request);
    if (server.refusal) return route.fulfill({ status: 500, json: { error: server.refusal } });
    if (!answers.has(request.id)) {
      answers.set(request.id, server.found.slice(0, request.count).map((soul) => own(soul)));
      server.sealed -= request.count;
      server.owned = [...server.owned, ...answers.get(request.id)!];
    }
    return server.isCut ? route.abort() : route.fulfill({ json: { player: player(), souls: answers.get(request.id) } });
  });
  await page.route('**/api/souls/recycle', (route) => {
    const { soul } = route.request().postDataJSON() as RecycleRequest;
    server.recycled.push(soul);
    if (server.isCut) return route.abort();
    const found = server.owned.find(({ id }) => id === soul);
    if (!found || found.dragon) return route.fulfill({ status: 409, json: { error: 'soul' } });
    server.owned = server.owned.filter(({ id }) => id !== soul);
    server.shards += recycledShards[souls[found.soul].rarity];
    return route.fulfill({ json: player() });
  });
  await visitHoard(page);
}

async function visitHoard(page: Page): Promise<void> {
  await page.clock.resume();
  await page.goto('/');
  await waitForGame(page);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 20_000));
  await page.locator('#open-hoard').click();
}

const ceremony = (page: Page) => page.getByRole('dialog', { name: 'Ouverture' });
const words = (page: Page) => ceremony(page).getByRole('status');
const one = (page: Page) => page.getByRole('button', { name: 'Ouvrir', exact: true });
const lot = (page: Page, soul: SoulId) => page.locator('#hoard-lots').getByRole('button', { name: new RegExp(`^Âme ${souls[soul].name},`) });
const card = (page: Page) => page.getByRole('article');
const openOwned = (page: Page) => openTab(page, 'hoard/owned');
const pending = (page: Page) => page.evaluate(() => localStorage.getItem('ryujin.opening'));
const isIn = (page: Page, phase: 'sleep' | 'flight' | 'reveal') => expect(page.locator('#hatching')).toHaveAttribute('data-phase', phase);
const isAsleep = (page: Page) => isIn(page, 'sleep');

async function startOpening(page: Page, button: Locator): Promise<void> {
  await button.click();
  await expect(ceremony(page)).toBeVisible();
  await expect(page.locator('#hatching-dragon img')).toHaveCount(1, { timeout: SLOW_ARRIVAL });
}

async function tapSky(page: Page): Promise<void> {
  await page.clock.fastForward(CALM);
  await page.mouse.click(200, 200);
}

const endEntrance = (page: Page) => page.evaluate(() => {
  for (const animation of document.querySelector('#hatching')!.getAnimations({ subtree: true })) if (animation.effect!.getComputedTiming().iterations !== Infinity) animation.finish();
});

const overflowOf = (page: Page, selector: string) => page.locator(selector).evaluate((panel) => panel.scrollWidth - panel.clientWidth);

test('the soul offered to a newcomer is opened for real, and kept', async ({ page }, { retry }) => {
  await createGame(page, `Couveur ${retry}`);
  await expect(page.locator('#open-hoard')).toHaveAccessibleName('Mes âmes, 1 à ouvrir');
  await page.locator('#open-hoard').click();
  await one(page).click();
  await expect(ceremony(page).getByRole('button', { name: 'Continuer' })).toBeVisible();
  const name = (await page.locator('#hatching-name').textContent())!;
  await ceremony(page).getByRole('button', { name: 'Continuer' }).click({ delay: CALM });
  await expect(ceremony(page)).toBeHidden();
  await openOwned(page);
  await expect(page.locator('.lot:visible')).toHaveCount(1);
  await expect(page.locator('.lot:visible')).toContainText(name);
  await expect(page.locator('#hoard-note')).toContainText('Chaque victoire a 12 % de chances');
  await page.reload();
  await expect(page.locator('#open-hoard')).toHaveAccessibleName('Mes âmes');
});

test('one egg sleeps, cracks after the time of its rarity, and only then joins the opened souls', async ({ page }) => {
  const server = serve();
  await openHoard(page, server);
  await expect(page.locator('#hoard-many')).toBeHidden();
  await startOpening(page, one(page));
  await expect(ceremony(page).getByRole('button', { name: 'Passer', exact: true })).toBeFocused();
  await expect(page.locator('#hatching-all')).toBeHidden();
  await page.clock.fastForward(5900);
  await isAsleep(page);
  await expect(words(page)).toHaveText('');
  await expect(page.locator('#hoard-sealed')).toHaveText('1');
  expect(await pending(page)).toContain(server.openings[0]!.id);

  await page.clock.fastForward(100);
  await expect(words(page)).toContainText('Âme rare');
  await expect(words(page)).toContainText('Tueuse de géants');
  await expect(words(page)).toContainText(effectOf('slayer'));
  await expect(page.locator('#hatching-symbol')).toHaveAttribute('data-soul', 'slayer');
  expect(await page.locator('#hatching-dragon img').evaluate((picture: HTMLImageElement) => [picture.src.split('/').at(-1), picture.naturalWidth])).toEqual(['open-rare.webp', 384]);
  expect(await pending(page)).toBeNull();

  await page.clock.fastForward(1500);
  await isIn(page, 'flight');
  await page.clock.fastForward(100);
  await isIn(page, 'reveal');
  await page.clock.fastForward(CALM);
  await ceremony(page).getByRole('button', { name: 'Continuer' }).click();
  await expect(ceremony(page)).toBeHidden();
  await expect(page.locator('#hoard-sealed')).toHaveText('0');
  await expect(page.locator('#hoard-tab-opening')).toBeFocused();
  await openOwned(page);
  await expect(page.locator('#hoard-empty')).toBeHidden();
  await expect(lot(page, 'slayer')).toContainText('×1');
  expect(server.openings.map(({ count }) => count)).toEqual([1]);
});

test('the page stays until the scene is ready, then the egg of the page walks to the altar', async ({ page }) => {
  let answer = (): void => {};
  const held = new Promise<void>((resolve) => {
    answer = resolve;
  });
  await page.route('**/souls/hatch/room.webp', async (route) => {
    await held;
    await route.fallback();
  });
  await openHoard(page, serve());
  await one(page).click();
  await expect(ceremony(page)).toBeVisible();
  await expect(page.locator('#hatching')).toHaveCSS('opacity', '0');
  await expect(page.locator('#hoard-note')).toHaveText('Le sceau se fissure…');
  answer();
  await expect(page.locator('#hatching-dragon img')).toHaveCount(1, { timeout: SLOW_ARRIVAL });
  await expect(page.locator('#hatching')).toHaveCSS('opacity', '1');
});

test('the opening fades away before the page comes back', async ({ page }) => {
  await openHoard(page, serve());
  await startOpening(page, one(page));
  await tapSky(page);
  await isIn(page, 'reveal');
  await page.clock.fastForward(CALM);
  const shades = await page.evaluate(async () => {
    const dialog = document.querySelector<HTMLDialogElement>('#hatching')!;
    document.querySelector<HTMLButtonElement>('#hatching-next')!.click();
    const [fading] = dialog.getAnimations().filter((animation) => !(animation instanceof CSSAnimation) && !(animation instanceof CSSTransition));
    fading!.pause();
    const seen = [0, 160, 319].map((time) => {
      fading!.currentTime = time;
      return Number(getComputedStyle(dialog).opacity);
    });
    const isOpen = dialog.open;
    fading!.finish();
    return { seen, isOpen };
  });
  expect(shades.isOpen).toBe(true);
  expect(shades.seen[0]).toBe(1);
  expect(shades.seen[1]).toBeCloseTo(0.5, 1);
  expect(shades.seen[2]).toBeLessThan(0.05);
  await expect(ceremony(page)).toBeHidden();
});

test('the next soul keeps its picture secret while the last one fades', async ({ page }) => {
  await openHoard(page, serve({ sealed: 12, found: ten }));
  await startOpening(page, page.getByRole('button', { name: 'Ouvrir 10' }));
  await tapSky(page);
  await isIn(page, 'reveal');
  await tapSky(page);
  await isAsleep(page);
  await expect(page.locator('#hatching-count')).toHaveText('2 sur 10');
  await expect(page.locator('#hatching-symbol')).toHaveAttribute('data-soul', 'slayer');
  await expect(page.locator('#hatching')).toHaveAttribute('data-rarity', 'rare');
  await expect(page.locator('#hatching-soul')).toHaveCSS('opacity', '0');
  await tapSky(page);
  await expect(page.locator('#hatching-symbol')).toHaveAttribute('data-soul', 'force');
  await expect(page.locator('#hatching')).toHaveAttribute('data-rarity', 'common');
});

test('a tap skips the wait, another closes, and Escape does the same', async ({ page }) => {
  await openHoard(page, serve({ sealed: 2, found: ['ryujin'] }));
  await startOpening(page, one(page));
  await page.mouse.click(200, 200);
  await isAsleep(page);
  await tapSky(page);
  await expect(words(page)).toContainText('Âme légendaire');
  await page.mouse.click(200, 200);
  await expect(ceremony(page)).toBeVisible();
  await tapSky(page);
  await expect(ceremony(page)).toBeHidden();
  await expect(one(page)).toBeFocused();

  await startOpening(page, one(page));
  await page.clock.fastForward(CALM);
  await page.keyboard.press('Escape');
  await expect(words(page)).toContainText('Ryujin');
  await page.clock.fastForward(CALM);
  await page.keyboard.press('Escape');
  await expect(ceremony(page)).toBeHidden();
  await openOwned(page);
  await expect(lot(page, 'ryujin')).toContainText('×2');
});

test('ten eggs open one after the other, faster and faster, then fit on a board', async ({ page }) => {
  await page.setViewportSize(SMALL);
  const server = serve({ sealed: 12, found: ten });
  await openHoard(page, server);
  await startOpening(page, page.getByRole('button', { name: 'Ouvrir 10' }));
  await expect(page.locator('#hatching-count')).toHaveText('1 sur 10');
  await page.clock.fastForward(6000);
  await expect(words(page)).toContainText('Tueuse de géants');
  await tapSky(page);
  await isIn(page, 'reveal');
  await tapSky(page);
  await expect(page.locator('#hatching-count')).toHaveText('2 sur 10');
  await page.clock.fastForward(1500);
  await isAsleep(page);
  await page.clock.fastForward(100);
  await expect(words(page)).toContainText('Force');
  expect(await pending(page)).not.toBeNull();

  await page.getByRole('button', { name: 'Tout passer' }).click();
  await expect(words(page)).toContainText('Tes 10 âmes');
  await expect(words(page)).toContainText('4 communes, 2 peu communes, 2 rares, 1 épique, 1 légendaire');
  const tiles = page.locator('#hatching-board li');
  await expect(tiles).toHaveText(ten.map((soul) => new RegExp(`^${souls[soul].name}`)));
  expect(await pending(page)).toBeNull();
  await tapSky(page);
  await expect(ceremony(page)).toBeVisible();
  await page.getByRole('button', { name: 'C’est bon' }).click();
  await expect(ceremony(page)).toBeHidden();
  await expect(page.locator('#hoard-sealed')).toHaveText('2');
  await expect(page.getByRole('button', { name: 'Ouvrir 2' })).toBeFocused();
  await openOwned(page);
  await expect(page.locator('.lot:visible')).toHaveCount(10);
  expect(server.openings.map(({ count }) => count)).toEqual([10]);
});

test('a cut keeps the opening, Home tells it, and the same request comes back by itself', async ({ page }) => {
  const server = serve({ sealed: 3, isCut: true });
  await openHoard(page, server);
  await one(page).click();
  await expect(page.locator('#hoard-note')).toContainText('Ton ouverture est gardée');
  await expect(one(page)).toBeDisabled();
  await page.locator('#hoard').getByRole('button', { name: 'Accueil' }).click();
  await expect(page.locator('#open-hoard')).toHaveAccessibleName('Mes âmes, une ouverture en attente');
  await page.locator('#open-hoard').click();
  await expect.poll(() => server.openings.length).toBe(2);
  await expect(page.locator('#hoard-note')).toContainText('Ton ouverture est gardée');
  server.isCut = false;
  await page.clock.fastForward(6000);
  await expect(page.locator('#hatching-dragon img')).toHaveCount(1);
  await tapSky(page);
  await expect(words(page)).toContainText('Tueuse de géants');
  await tapSky(page);
  await expect(ceremony(page)).toBeHidden();
  await expect(page.locator('#hoard-sealed')).toHaveText('2');
  await expect(page.locator('#hoard-retry')).toBeHidden();
  await expect(one(page)).toBeEnabled();
  await page.locator('#hoard').getByRole('button', { name: 'Accueil' }).click();
  await expect(page.locator('#open-hoard')).toHaveAccessibleName('Mes âmes, 2 à ouvrir');
  expect(new Set(server.openings.map(({ id }) => id)).size).toBe(1);
  expect(server.owned).toHaveLength(1);
});

test('an opening stopped by a reload plays again with the same soul', async ({ page }) => {
  const server = serve();
  await openHoard(page, server);
  await startOpening(page, one(page));
  await visitHoard(page);
  await expect(page.locator('#hatching-dragon img')).toHaveCount(1);
  await tapSky(page);
  await expect(words(page)).toContainText('Tueuse de géants');
  expect(server.openings).toHaveLength(2);
  expect(server.openings[1]).toEqual(server.openings[0]);
  expect(server.owned).toHaveLength(1);
});

test('a double tap opens once, and leaving the screen keeps the opening for later', async ({ page }) => {
  const server = serve({ sealed: 2 });
  await openHoard(page, server);
  let answer = (): void => {};
  const held = new Promise<void>((resolve) => {
    answer = resolve;
  });
  await page.route('**/api/souls/open', async (route) => {
    await held;
    await route.fallback();
  });
  await one(page).evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await expect(one(page)).toBeDisabled();
  await page.locator('#hoard').getByRole('button', { name: 'Accueil' }).click();
  answer();
  await expect(page.locator('#open-hoard')).toHaveAccessibleName('Mes âmes, une ouverture en attente');
  await expect(ceremony(page)).toBeHidden();
  expect(server.openings).toHaveLength(1);
  await page.locator('#open-hoard').click();
  await expect(ceremony(page)).toBeVisible();
  expect(server.openings[1]).toEqual(server.openings[0]);
});

test('a server failure keeps the opening and says so, a refusal gives it up', async ({ page }) => {
  const server = serve({ refusal: 'internal' });
  await openHoard(page, server);
  await one(page).click();
  await expect(page.locator('#hoard-note')).toHaveText('Le serveur a rencontré un problème. Réessaie dans un instant. Ton ouverture est gardée.');
  server.refusal = 'sealed';
  server.sealed = 0;
  await page.getByRole('button', { name: 'Réessayer' }).click();
  await expect(page.locator('#hoard-note')).toHaveText('Tu n’as plus assez d’âmes scellées à ouvrir.');
  await expect(page.locator('#hoard-sealed')).toHaveText('0');
  expect(await pending(page)).toBeNull();
  expect(server.openings[1]).toEqual(server.openings[0]);
});

test('another screen closes the opening instead of hiding it', async ({ page }) => {
  await openHoard(page, serve());
  await startOpening(page, one(page));
  await page.locator('#hoard > .chip').evaluate((button: HTMLButtonElement) => button.click());
  await expect(ceremony(page)).toBeHidden();
  await expect(page.locator('#home')).toBeVisible();
  await expect(page.locator('#open-hoard')).toHaveAccessibleName('Mes âmes');
});

test('recycling asks twice, gives the shards and spares the worn soul', async ({ page }) => {
  const server = serve({ owned: [own('fury', 'okibi'), own('fury'), own('fury')] });
  await openHoard(page, server);
  const fury = lot(page, 'fury');
  const button = page.locator('#lot-recycle');
  await openOwned(page);
  await expect(fury).toContainText('×3');
  await expect(card(page)).toBeHidden();
  await fury.click();
  await expect(fury).toHaveAttribute('aria-pressed', 'true');
  await expect(card(page)).toContainText(effectOf('fury'));
  await expect(card(page)).toContainText('Portée par Okibi.');
  await expect(button).toHaveText('Recycler : +25 éclats');
  await button.click();
  await expect(button).toHaveText('Confirmer : +25 éclats');
  await page.clock.fastForward(5000);
  await expect(button).toHaveText('Recycler : +25 éclats');
  expect(server.recycled).toEqual([]);

  await button.click();
  await button.click();
  await expect(fury).toContainText('×2');
  await expect(button).toHaveText('Recycler : +25 éclats');
  await expect(button).toBeFocused();
  await expect(page.locator('#hoard-gain')).toHaveText('+25 éclats. Tu en as 365.');
  await expect(page.locator('#hoard-shards')).toHaveText('365 éclats');
  await button.click();
  await button.click();
  await expect(fury).toContainText('×1');
  await expect(card(page)).toContainText('Retire-la d’abord pour la recycler.');
  await expect(button).toBeHidden();
  expect(server.recycled).toHaveLength(2);
  expect(server.owned.map(({ dragon }) => dragon)).toEqual(['okibi']);
});

test('a refused or lost recycling is explained near the button', async ({ page }) => {
  const server = serve({ owned: [own('force'), ...Array.from({ length: 2 }, () => own('ryujin'))], isCut: true });
  await openHoard(page, server);
  const button = page.locator('#lot-recycle');
  await openOwned(page);
  await lot(page, 'ryujin').click();
  await button.click();
  await button.click();
  const alert = page.locator('#hoard').getByRole('alert');
  await expect(alert).toContainText('Le serveur ne répond pas');
  await expect(alert).toBeInViewport({ ratio: 1 });
  await expect(button).toBeEnabled();
  server.isCut = false;
  server.owned = server.owned.slice(0, 2).map((soul, index) => (index === 1 ? { ...soul, dragon: 'sango' } : soul));
  await button.click();
  await expect(page.locator('#hoard-error')).toBeHidden();
  await button.click();
  await expect(alert).toContainText('Cette âme n’est plus disponible');
  await expect(card(page)).toContainText('Portée par Sango. Retire-la d’abord');
  expect(new Set(server.recycled).size).toBe(1);
});

test('without any soul, the egg sleeps and the screen tells how to win one', async ({ page }) => {
  await openHoard(page, serve({ sealed: 0 }));
  await expect(page.locator('#nest')).toHaveClass('is-asleep');
  await expect(one(page)).toBeDisabled();
  await expect(page.locator('#hoard-many')).toBeHidden();
  await expect(page.locator('#hoard-note')).toHaveText('Chaque victoire a 12 % de chances de t’en donner une.');
  await openOwned(page);
  await expect(page.locator('#hoard-empty')).toBeVisible();
  await expect(page.locator('.lot:visible')).toHaveCount(0);
  await openTab(page, 'hoard/chances');
  const rates = await page.locator('#hoard-odds b:last-of-type').allTextContents();
  expect(rates).toHaveLength(rarities.length);
  expect(rates.reduce((sum, text) => sum + Number.parseFloat(text), 0)).toBe(100);
  for (const soul of soulIds) await expect(page.locator('#hoard-odds')).toContainText(souls[soul].name);
});

test('a tap during the flight shows the soul without closing it', async ({ page }) => {
  await openHoard(page, serve({ found: ['ryujin'] }));
  await startOpening(page, one(page));
  await page.clock.fastForward(9000);
  await isIn(page, 'flight');
  await expect(page.locator('#hatching-next')).toHaveText('Passer');
  await expect(page.locator('#hatching-soul')).toHaveCSS('opacity', '0');
  await tapSky(page);
  await isIn(page, 'reveal');
  await expect(page.locator('#hatching-next')).toHaveText('Continuer');
  await page.mouse.click(200, 200);
  await expect(ceremony(page)).toBeVisible();
  await tapSky(page);
  await expect(ceremony(page)).toBeHidden();
});

test('the words are announced as soon as the egg bursts', async ({ page }) => {
  await openHoard(page, serve());
  await startOpening(page, one(page));
  await page.clock.fastForward(6000);
  await isIn(page, 'flight');
  await expect(words(page)).toContainText('Tueuse de géants');
  await expect(words(page)).toHaveCSS('opacity', '0');
});

test('without the pictures of the scene, the soul still opens', async ({ page }) => {
  await page.route('**/souls/hatch/**', (route) => route.abort());
  await openHoard(page, serve());
  await startOpening(page, one(page));
  await page.clock.fastForward(6000);
  await page.clock.fastForward(1600);
  await isIn(page, 'reveal');
  await expect(words(page)).toContainText('Tueuse de géants');
  await expect(page.locator('#hatching-soul')).toHaveCSS('opacity', '1');
});

test('coming back from the background finds the soul open', async ({ page }) => {
  await openHoard(page, serve());
  await startOpening(page, one(page));
  await page.clock.fastForward(20_000);
  await isIn(page, 'reveal');
  await expect(words(page)).toContainText('Tueuse de géants');
});

test('the scene is asked for at the first opening only', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (request) => request.url().includes('/souls/hatch/') && asked.push(request.url()));
  await openHoard(page, serve({ sealed: 2 }));
  expect(asked).toEqual([]);
  for (let opening = 0; opening < 2; opening++) {
    await startOpening(page, one(page));
    await tapSky(page);
    await isIn(page, 'reveal');
    await tapSky(page);
    await expect(ceremony(page)).toBeHidden();
    await expect.poll(() => page.locator('#hatching-scene').evaluate((scene: HTMLCanvasElement) => scene.width)).toBe(1);
  }
  expect(asked).toHaveLength(15);
  expect(new Set(asked).size).toBe(15);
});

test('only cheap properties move during an opening', async ({ page }) => {
  await openHoard(page, serve({ found: ['ryujin'] }));
  await startOpening(page, one(page));
  const frames = () => page.evaluate(() => [...new Set(document.querySelector('#hoard')!.getAnimations({ subtree: true }).flatMap((animation) => (animation.effect as KeyframeEffect).getKeyframes().flatMap((frame) => Object.keys(frame))))]);
  const asleep = await frames();
  await tapSky(page);
  await expect(words(page)).toContainText('Ryujin');
  const moving = [...asleep, ...(await frames())];
  expect(moving).toContain('transform');
  expect(moving.filter((key) => !['offset', 'computedOffset', 'easing', 'composite', 'opacity', 'transform'].includes(key))).toEqual([]);
});

test('reduced motion shows the soul at once, even without its picture', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/souls/open-*.webp', (route) => route.abort());
  await openHoard(page, serve());
  await one(page).click();
  await expect(words(page)).toContainText('Tueuse de géants');
  expect(await page.evaluate(() => document.querySelector('#hatching')!.getAnimations({ subtree: true }).filter((animation) => !(animation instanceof CSSTransition)).length)).toBe(0);
});

test('a picture that never comes does not hold the egg', async ({ page }) => {
  await page.route('**/souls/open-*.webp', () => {});
  await openHoard(page, serve());
  await one(page).click();
  await expect(ceremony(page)).toBeVisible();
  await tapSky(page);
  await isAsleep(page);
  await page.clock.fastForward(2000);
  await expect(page.locator('#hatching-dragon img')).toHaveCount(1);
  await page.clock.fastForward(6000);
  await expect(words(page)).toContainText('Tueuse de géants');
});

for (const size of PHONES) {
  test(`every screen of the souls fits ${size.width}×${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    const owned = soulIds.flatMap((soul, index) => [own(soul, 'okibi'), own(soul, 'tsukikage'), ...Array.from({ length: index % 2 ? 120 : 0 }, () => own(soul))]);
    await openHoard(page, serve({ sealed: 12, found: ['embers', 'slayer', ...ten.slice(2)], owned, shards: 12_345 }));
    const fits = async (target: Locator): Promise<void> => {
      const { x, y, width, height } = (await target.boundingBox())!;
      expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(size.width);
      expect(y + height).toBeLessThanOrEqual(size.height);
    };
    for (const tab of ['chances', 'owned', 'opening']) {
      await openTab(page, `hoard/${tab}`);
      if (tab === 'owned') {
        await expect(page.locator('.lot:visible')).toHaveCount(soulIds.length);
        await lot(page, 'slayer').click();
        await expect(page.locator('#lot-name')).toBeInViewport({ ratio: 1 });
        await expect(page.locator('#lot-recycle')).toBeInViewport({ ratio: 1 });
      }
      expect(await overflowOf(page, '#hoard .page:not([hidden])')).toBe(0);
      expect(await page.locator('.lot > *, #lot *, #hoard-odds li').filter({ visible: true }).evaluateAll((parts) => parts.filter((part) => part.scrollWidth > part.clientWidth + 1 && getComputedStyle(part).display !== 'inline').map((part) => part.textContent))).toEqual([]);
      for (const button of await page.locator('#hoard button:visible').all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(MIN_TAP);
    }
    await fits(page.locator('#hoard-many'));

    await startOpening(page, page.locator('#hoard-many'));
    for (const name of ['Braises', 'Tueuse de géants']) {
      await tapSky(page);
      await expect(words(page)).toContainText(name);
      await page.clock.fastForward(CALM);
      await endEntrance(page);
      for (const part of ['#hatching-soul', '#hatching-name', '#hatching-effect', '#hatching-next', '#hatching-all']) await fits(page.locator(part));
      expect((await page.locator('#hatching-all').boundingBox())!.height).toBeGreaterThanOrEqual(MIN_TAP);
      const [symbol, text] = [(await page.locator('#hatching-symbol').boundingBox())!, (await page.locator('#hatching-rarity').boundingBox())!];
      expect(symbol.y + symbol.height <= text.y || symbol.x + symbol.width <= text.x).toBe(true);
      await page.mouse.click(size.width / 2, 200);
      await isAsleep(page);
    }
    await page.locator('#hatching-all').click();
    await endEntrance(page);
    await fits(page.locator('#hatching-board'));
    await fits(page.locator('#hatching-next'));
  });

  test(`the home screen fits ${size.width}×${size.height} without scrolling`, async ({ page }) => {
    await page.setViewportSize(size);
    await openHoard(page, serve({ sealed: 12, shards: 12_345 }));
    await page.locator('#hoard').getByRole('button', { name: 'Accueil' }).click();
    const home = page.locator('#home');
    await expect(page.locator('#open-hoard')).toHaveAccessibleName('Mes âmes, 12 à ouvrir');
    expect(await home.evaluate((panel) => [panel.scrollHeight - panel.clientHeight, panel.scrollWidth - panel.clientWidth])).toEqual([0, 0]);
    const boxOf = async (id: string) => (await page.locator(id).boundingBox())!;
    for (const button of await home.getByRole('button').all()) {
      const { y, height } = (await button.boundingBox())!;
      expect(height).toBeGreaterThanOrEqual(MIN_TAP);
      expect(y + height).toBeLessThanOrEqual(size.height);
    }
    for (const [left, right] of [['#open-summon', '#open-hoard'], ['#open-collection', '#open-training'], ['#open-account', '#check']] as const) {
      expect((await boxOf(left)).y).toBe((await boxOf(right)).y);
      expect((await boxOf(left)).x).toBeLessThan((await boxOf(right)).x);
    }
  });
}
