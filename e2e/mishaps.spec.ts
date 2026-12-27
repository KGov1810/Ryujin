import type { Page, Route } from '@playwright/test';
import type { ErrorCode, Outcome, Player, Ticket } from '@ryujin/server/protocol';
import type { Hex } from '@ryujin/sim';
import { noQuests } from '../packages/client/test/players.ts';
import { openCard, openMap, playToVictory, startCard, waitForGame, winCard } from './explorer.ts';
import { expect, test } from './test.ts';

const team = ['okibi', 'shizuku', 'hibana'] as const;
const player: Player = { name: 'Kévin', rank: 3, experience: 20, shards: 100, dragons: team.map((id) => ({ id, rank: 3, experience: 0, fusions: 0, spares: 0 })), team: [...team], sealed: 0, events: [], quests: noQuests, lesson: null, tips: [], eventsEndIn: 3_600_000, souls: [], won: [] };
const outcome: Outcome = { won: true, challenge: false, event: null, soul: true, quests: [], experience: 33, shards: 12, player: { ...player, experience: 53, shards: 112, sealed: 1 } };
const ranks = { okibi: 3, shizuku: 3, hibana: 3 };

const refuse = (route: Route, error: ErrorCode, status = 409) => route.fulfill({ status, json: { error } });
const toast = (page: Page) => page.locator('#toast.is-visible');
const news = (page: Page) => page.locator('#gains-text');

async function openGame(page: Page, me: (route: Route) => Promise<void> = (route) => route.fulfill({ json: player })): Promise<void> {
  let battles = 0;
  await page.route('**/api/me', me);
  await page.route('**/api/friends', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/battles', (route) => {
    battles += 1;
    const { hex } = route.request().postDataJSON() as { hex: Hex };
    const ticket: Ticket = { id: `battle-${battles}`, seed: 7, ranks, fusions: {}, souls: {}, event: null, hex };
    return route.fulfill({ status: 201, json: ticket });
  });
  await page.goto('/?debug&drawing=page');
}

test('a victory that the server could not count is kept, then counted with its soul on the same screen', async ({ page }) => {
  await openGame(page);
  await page.route('**/finish', (route) => refuse(route, 'internal', 500), { times: 1 });
  await openMap(page);
  await winCard(page);
  await expect(news(page)).toHaveText('Le serveur a rencontré un problème, mais ta victoire est gardée. Elle repartira toute seule.');
  await page.route('**/finish', (route) => route.fulfill({ json: outcome }));
  await expect(page.locator('#gains-soul')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#gains-shards')).toHaveText('+12');
});

test('a victory judged after the player went on is told on the map', async ({ page }) => {
  await openGame(page);
  const answers: ((route: Route) => Promise<void>)[] = [(route) => route.fulfill({ json: outcome }), (route) => refuse(route, 'battle', 404)];
  let release = () => {};
  await page.route('**/finish', async (route) => {
    const answer = answers.shift()!;
    await new Promise<void>((resolve) => {
      release = resolve;
    });
    await answer(route);
  });
  await openMap(page);
  for (const text of ['Ta victoire est comptée : +33 d’expérience, +12 éclats et une âme scellée !', 'Ta victoire n’a pas pu être comptée : le serveur ne reconnaît plus cette partie.']) {
    await winCard(page);
    await expect(news(page)).toHaveText('Vérification de ta victoire…');
    await page.getByRole('button', { name: 'Continuer' }).click();
    release();
    await expect(toast(page)).toHaveText(text);
  }
});

test('a victory that the server finds lost is said not to count', async ({ page }) => {
  await openGame(page);
  await page.route('**/finish', (route) => route.fulfill({ json: { ...outcome, won: false, soul: false, experience: 0, shards: 0, player } }));
  await openMap(page);
  await winCard(page);
  await expect(news(page)).toHaveText('Cette victoire ne compte pas : le serveur a rejoué ta partie et trouvé une autre fin.');
  await expect(page.locator('#gains-shards')).toBeHidden();
});

test('a victory counts even when the account is lost during the battle', async ({ page }) => {
  let isCut = false;
  let release = () => {};
  const read = new Promise<void>((resolve) => {
    release = resolve;
  });
  await openGame(page, async (route) => {
    if (!isCut) return route.fulfill({ json: player });
    await read;
    await route.abort();
  });
  await page.route('**/finish', (route) => (isCut ? route.abort() : route.fulfill({ json: outcome })));
  await openMap(page);
  await openCard(page);
  isCut = true;
  await page.route('**/api/battles', (route) => refuse(route, 'internal', 500), { times: 1 });
  await page.getByRole('button', { name: 'Combattre' }).click();
  await expect(toast(page)).toContainText('Le serveur a rencontré un problème');
  const battle = await startCard(page);
  release();
  await expect(page.locator('body')).toHaveAttribute('data-account', 'offline');
  await playToVictory(page, battle);
  await expect(news(page)).toContainText('Pas de réseau');
  isCut = false;
  await expect(page.locator('#gains-shards')).toHaveText('+12', { timeout: 30_000 });
});

test('the pause cannot cover the end of a battle nor the map', async ({ page }) => {
  await openGame(page);
  await page.route('**/finish', (route) => route.fulfill({ json: outcome }));
  await openMap(page);
  const battle = await startCard(page);
  await page.evaluate(() => {
    new MutationObserver((_changes, observer) => {
      if (document.body.dataset['status'] !== 'won') return;
      observer.disconnect();
      document.querySelector<HTMLButtonElement>('#pause')!.click();
      document.body.dataset['paused'] = String(!document.querySelector<HTMLElement>('#veil')!.hidden);
    }).observe(document.body, { attributes: true });
  });
  await playToVictory(page, battle);
  await expect(page.locator('#result-title')).toHaveText('Victoire');
  await expect(page.locator('body')).toHaveAttribute('data-paused', 'false');
  await expect(page.locator('#veil')).toBeHidden();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await expect(page.locator('#map-top')).toBeVisible();
  await expect(page.locator('#veil')).toBeHidden();
});

test('a battle never starts on another place than the one on the screen', async ({ page }) => {
  await openGame(page);
  let release = () => {};
  const asked = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/battles', async (route) => {
    await asked;
    await route.fallback();
  });
  await openMap(page);
  await openCard(page);
  await page.getByRole('button', { name: 'Combattre' }).click();
  const answer = page.waitForResponse('**/api/battles');
  await page.evaluate(() => {
    const { atlas, game } = window.ryujin!;
    const { hex } = atlas.chosen!;
    atlas.choose(game.map.openPlaces().find(({ q, r }) => q !== hex.q || r !== hex.r)!);
  });
  release();
  await answer;
  await expect(page.getByRole('button', { name: 'Combattre' })).toBeEnabled();
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'map');
  await startCard(page);
});

test('Play waits for the account instead of opening the training', async ({ page }) => {
  let release = () => {};
  const read = new Promise<void>((resolve) => {
    release = resolve;
  });
  await openGame(page, async (route) => {
    await read;
    await route.fulfill({ json: player });
  });
  const play = page.locator('#play');
  await play.click();
  await expect(play).toBeDisabled();
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'home');
  release();
  await expect(page.locator('#map-top')).toBeVisible();
  await page.getByRole('button', { name: 'Accueil' }).click();
  await expect(play).toBeEnabled();
});

test('the experience bar fills in front of the player, however fast the answer', async ({ page }) => {
  await openGame(page);
  await page.route('**/finish', (route) => route.fulfill({ json: outcome }));
  await openMap(page);
  await page.evaluate(() => {
    document.addEventListener('animationstart', ({ animationName }) => animationName === 'gains-bar' && (document.body.dataset['filled'] = document.body.dataset['screen']), true);
  });
  await winCard(page);
  await expect(page.locator('body')).toHaveAttribute('data-filled', 'result');
  await expect.poll(() => page.locator('#gains-bar').evaluate((bar) => Number(getComputedStyle(bar).transform.split(/[(,]/)[1]))).toBeCloseTo(53 / 140, 2);
});

test('the friends stay on the map after a lost answer, under a large enough button', async ({ page }) => {
  await openGame(page);
  let isCut = false;
  await page.route('**/api/friends', (route) => (isCut ? route.abort() : route.fulfill({ json: [{ name: 'Hana', rank: 4, hex: null }] })));
  await openMap(page);
  const button = page.locator('#map-friends');
  await expect(button).toBeVisible();
  expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.getByRole('button', { name: 'Accueil' }).click();
  isCut = true;
  const lost = page.waitForEvent('requestfailed');
  await openMap(page);
  await lost;
  await page.waitForTimeout(200);
  await expect(button).toBeVisible();
});

test('a mouse released outside the map lets go of it', async ({ page }) => {
  await openGame(page);
  await openMap(page);
  const home = () => page.evaluate(() => window.ryujin!.game.map.screenOf({ q: 0, r: 0 }));
  const { y } = (await page.locator('#map-top').boundingBox())!;
  await page.mouse.move(200, 300);
  await page.mouse.down();
  await page.mouse.move(200, 260, { steps: 4 });
  await page.mouse.move(200, y + 20, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(1500);
  const before = await home();
  await page.mouse.move(200, 300);
  await page.mouse.move(120, 220, { steps: 6 });
  await page.waitForTimeout(500);
  const after = await home();
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(2);
});

test('the game opens in a browser that blocks its storage', async ({ page }) => {
  await page.addInitScript(() => {
    for (const name of ['sessionStorage', 'localStorage']) {
      Object.defineProperty(window, name, {
        get() {
          throw new DOMException('The operation is insecure.', 'SecurityError');
        },
      });
    }
  });
  await openGame(page);
  await openMap(page);
  await startCard(page);
});

test('the page starts again only when its graphics stay away, not when they come back between two cuts', async ({ page }) => {
  await openGame(page);
  await waitForGame(page);
  let loads = 0;
  page.on('load', () => (loads += 1));
  const context = (action: 'forceContextLoss' | 'forceContextRestore') => page.evaluate((name) => window.ryujin!.game.stage.renderer[name](), action);
  await context('forceContextLoss');
  await expect(page.locator('body')).toHaveClass(/is-loading/);
  await context('forceContextRestore');
  await expect(page.locator('body')).not.toHaveClass(/is-loading/);
  await page.waitForTimeout(2000);
  await context('forceContextLoss');
  await page.waitForTimeout(2800);
  expect(loads).toBe(0);
  await expect.poll(() => loads).toBe(1);
});
