import type { Page } from '@playwright/test';
import type { Player, Summoning } from '@ryujin/server/protocol';
import { buildableCells, canPlace, createBattle, dragons, lessonLevel, tipIds } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import { noQuests } from '../packages/client/test/players.ts';
import { ask, joinGame, leaveGame, waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const PHONES = [{ width: 320, height: 568 }, { width: 393, height: 852 }, { width: 852, height: 393 }];
const team: DragonId[] = ['nichirin', 'tsukikage', 'inazuma'];
const own = (ids: DragonId[], spares = 0) => ids.map((id) => ({ id, rank: 1, experience: 0, fusions: 0, spares }));
const newcomer: Player = { name: 'Alexandre-Louis', rank: 1, experience: 0, shards: 100, dragons: own(team), team, sealed: 1, events: [], quests: noQuests, lesson: null, tips: [...tipIds], eventsEndIn: 3_600_000, souls: [], won: [] };

const title = (page: Page) => page.locator('#lesson-title');
const next = (page: Page) => page.locator('#lesson-next');
const other = (page: Page) => page.locator('#lesson-other');
const guide = (page: Page) => page.locator('#guide');
const toast = (page: Page) => page.locator('#toast');
const ceremony = (page: Page) => page.getByRole('dialog', { name: 'Invocation' });
const portraits = (page: Page) => page.locator('#lesson-dragons img');
const pointed = (page: Page) => page.locator('.is-pointed');
const visitCard = (page: Page) => page.getByRole('dialog', { name: 'Visite guidée' });
const me = (page: Page) => ask<Player>(page, 'me');

interface Server {
  player: Player;
  seen: string[];
}

async function openAs(page: Page, player: Player, search = '?debug&drawing=page'): Promise<Server> {
  const server: Server = { player, seen: [] };
  await page.route('**/api/me', (route) => route.fulfill({ json: server.player }));
  await page.route('**/api/friends', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/tips', (route) => {
    const { tip } = route.request().postDataJSON() as { tip: string };
    server.seen.push(tip);
    server.player = { ...server.player, tips: server.player.tips.filter((id) => id !== tip) };
    return route.fulfill({ json: server.player });
  });
  await page.goto(`/${search}`);
  await waitForGame(page);
  return server;
}

async function call(page: Page): Promise<DragonId[]> {
  const answer = page.waitForResponse('**/api/lesson');
  await next(page).click();
  return ((await (await answer).json()) as Summoning).draws.map(({ dragon }) => dragon);
}

async function watch(page: Page, drawn: readonly DragonId[]): Promise<void> {
  for (const dragon of drawn) {
    await expect(ceremony(page)).toContainText(dragons[dragon].name, { timeout: 30_000 });
    await ceremony(page).getByRole('button', { name: 'Continuer' }).click();
  }
  if (drawn.length > 1) await ceremony(page).getByRole('button', { name: 'C’est bon' }).click();
  await expect(ceremony(page)).toBeHidden();
}

async function dropCard(page: Page, dragon: DragonId): Promise<void> {
  const battle = createBattle(lessonLevel(dragon), 1, { [dragon]: 1 });
  const allowed = [...battle.level.path, ...buildableCells(battle.level)].filter((hex) => canPlace(battle, dragon, hex) === 'ok');
  const { x, y } = await page.evaluate((cells) => {
    const middle = window.innerHeight / 2;
    const far = (at: { y: number }) => Math.abs(at.y - middle);
    return cells.map((hex) => window.ryujin!.game.screenOf(hex)).reduce((best, at) => (far(at) < far(best) ? at : best));
  }, allowed);
  const card = (await page.locator('.card').boundingBox())!;
  await page.mouse.move(card.x + card.width / 2, card.y + card.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, y + 30, { steps: 3 });
  await page.mouse.move(x, y, { steps: 2 });
  await page.mouse.up();
}

const fightUntil = (page: Page, hint: string) => page.evaluate((wanted) => {
  const { game } = window.ryujin!;
  while (game.battle.status === 'running' && document.querySelector<HTMLElement>('#guide')!.dataset['hint'] !== wanted) game.skip(1);
}, hint);

test('a newcomer is greeted, summons, learns to fight, then leads three dragons', async ({ page }, { retry }) => {
  await joinGame(page, `Nouveau ${retry}`);
  await expect(title(page)).toHaveText('Bienvenue');
  await expect(page.locator('#summon .return')).toBeHidden();
  await expect(page.locator('#summon-one')).toBeHidden();
  await expect(other(page)).toBeHidden();

  const [first] = await call(page);
  expect(first).toBe('okibi');
  await watch(page, [first!]);
  await expect(title(page)).toHaveText(dragons[first!].name);
  await expect(portraits(page)).toHaveCount(1);

  await next(page).click();
  await expect(guide(page)).toContainText(`Glisse la carte ${dragons[first!].name}`);
  await expect(page.locator('.card')).toHaveCount(1);
  await dropCard(page, first!);
  await expect(guide(page)).toContainText('attaque tout seul');
  await fightUntil(page, 'power');
  await expect(guide(page)).toContainText(`Touche la carte ${dragons[first!].power.name}`);
  const isPaused = () => page.evaluate(() => window.ryujin!.game.paused);
  expect(await isPaused()).toBe(true);
  await expect(page.locator('#veil')).toBeHidden();
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.locator('#restart')).toBeHidden();
  await page.getByRole('button', { name: 'Reprendre' }).last().click();
  await expect.poll(isPaused).toBe(true);
  await page.locator('.card').click();
  await expect(guide(page)).toContainText('Bravo !');
  await expect.poll(isPaused).toBe(false);
  await fightUntil(page, 'end');

  await expect(title(page)).toHaveText('Bien joué');
  await expect(page.locator('#result')).toBeHidden();
  const others = await call(page);
  expect(others).toEqual(['shizuku', 'hibana']);
  await watch(page, others);
  await expect(title(page)).toHaveText('Ton équipe');
  await expect(portraits(page)).toHaveCount(3);
  expect(await me(page)).toMatchObject({ lesson: null, shards: 100, team: [first, ...others] });

  await other(page).click();
  await expect(toast(page)).toContainText('touche « Jouer »');
  await expect(pointed(page)).toHaveText('Jouer');
  await expect.poll(async () => (await me(page)).tips).not.toContain('play');
  await page.reload();
  await waitForGame(page);
  await expect(page.locator('#player-shards')).toHaveText('100');
  await expect(toast(page)).not.toContainText('Jouer');
  await page.locator('#play').click();
  await expect(visitCard(page)).toContainText('Voici la carte du monde');
  await visitCard(page).getByRole('button', { name: 'Passer' }).click();
  await expect.poll(async () => (await me(page)).tips).not.toContain('map');
  await leaveGame(page);
});

test('the lesson goes on where it stopped, with the same dragons', async ({ page }, { retry }) => {
  await joinGame(page, `Coupure ${retry}`);
  await page.route('**/api/lesson', (route) => route.abort());
  await next(page).click();
  await expect(page.locator('#lesson-note')).toHaveText('Le serveur ne répond pas. Vérifie ta connexion et réessaie.');
  await page.unroute('**/api/lesson');
  const [first] = await call(page);
  await expect(ceremony(page)).toBeVisible();
  await page.reload();

  await expect(title(page)).toHaveText('Bienvenue');
  expect(await call(page)).toEqual([first]);
  await watch(page, [first!]);
  await expect(title(page)).toHaveText(dragons[first!].name);
  await page.reload();
  await expect(title(page)).toHaveText(dragons[first!].name);

  await next(page).click();
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Quitter le niveau' }).click();
  await expect(title(page)).toHaveText(dragons[first!].name);
  await next(page).click();
  await page.getByRole('button', { name: 'Passer' }).click();
  await expect(title(page)).toHaveText('Ton équipe');
  await expect(next(page)).toHaveText('Invoquer 2 dragons');
  await expect.poll(async () => (await me(page)).lesson).toBe(2);
  await page.reload();
  await expect(next(page)).toHaveText('Invoquer 2 dragons');

  const others = await call(page);
  await expect(ceremony(page)).toBeVisible();
  await page.reload();
  await expect(next(page)).toHaveText('Invoquer 2 dragons');
  await expect(portraits(page)).toHaveCount(1);
  expect(await call(page)).toEqual(others);
  await watch(page, others);
  await next(page).click();
  await expect(page.locator('#summon-one')).toBeEnabled();
  await expect(page.locator('#lesson')).toBeHidden();
  await expect(page.locator('#tally-note')).toHaveText('3 dragons invoqués');
  await page.getByRole('button', { name: 'Accueil' }).click();
  await expect(page.locator('#player-shards')).toHaveText('100');
  await leaveGame(page);
});

test('every page of the lesson fits on a phone, with a long name', async ({ page }) => {
  for (const [lesson, wanted] of [[0, 'Bienvenue'], [1, dragons[team[0]!].name], [2, 'Ton équipe']] as const) {
    await openAs(page, { ...newcomer, lesson, dragons: own(team.slice(0, lesson && 1)), team: team.slice(0, lesson && 1) });
    await expect(title(page)).toHaveText(wanted);
    for (const phone of PHONES) {
      await page.setViewportSize(phone);
      const button = lesson === 1 ? other(page) : next(page);
      await expect(button).toBeInViewport({ ratio: 1 });
      expect(await page.locator('#summon').evaluate(({ scrollWidth, clientWidth, scrollHeight, clientHeight }) => [scrollWidth - clientWidth, scrollHeight - clientHeight]), `${wanted} at ${phone.width}`).toEqual([0, 0]);
    }
  }
});

const hostOf = (page: Page) => page.locator('#lesson-dragons').evaluate((stand) => getComputedStyle(stand).backgroundImage);

test('Ryujin greets the newcomer, then leaves his place to the dragon', async ({ page }) => {
  await openAs(page, { ...newcomer, lesson: 0, dragons: [], team: [] });
  await expect(title(page)).toHaveText('Bienvenue');
  expect(await hostOf(page)).toContain('ryujin');
  await openAs(page, { ...newcomer, lesson: 1, dragons: own(['okibi']), team: ['okibi'] });
  await expect(portraits(page)).toHaveCount(1);
  expect(await hostOf(page)).toBe('none');
});

test('Ryujin keeps clear of the title on every phone', async ({ page }) => {
  await openAs(page, { ...newcomer, lesson: 0, dragons: [], team: [] });
  await expect(title(page)).toHaveText('Bienvenue');
  for (const phone of PHONES) {
    await page.setViewportSize(phone);
    const { size, isClear, isWhole } = await page.locator('#lesson-dragons').evaluate(async (stand) => {
      const { backgroundImage, backgroundSize } = getComputedStyle(stand);
      const picture = new Image();
      picture.src = backgroundImage.slice(5, -2);
      await picture.decode();
      const [box, words, panel] = [stand, ...['#lesson-title', '#lesson'].map((part) => document.querySelector(part)!)].map((part) => part!.getBoundingClientRect());
      const tall = 0.64 * box!.height;
      return { size: backgroundSize, isClear: box!.bottom <= words!.top || box!.right <= panel!.left, isWhole: (tall * picture.naturalWidth) / picture.naturalHeight <= box!.width };
    });
    expect({ size, isClear, isWhole }, `at ${phone.width}`).toEqual({ size: 'auto 64%', isClear: true, isWhole: true });
  }
});

test('a player past the lesson never downloads Ryujin', async ({ page }) => {
  const pictures: string[] = [];
  page.on('request', (request) => pictures.push(request.url()));
  await openAs(page, { ...newcomer, lesson: null });
  await page.locator('#open-summon').click();
  await expect(page.locator('#summon-one')).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(pictures.filter((url) => url.includes('/ryujin-'))).toEqual([]);
});

test('the lesson stays in the night', async ({ page }) => {
  await openAs(page, { ...newcomer, lesson: 0, dragons: [], team: [] });
  await expect(title(page)).toHaveText('Bienvenue');
  await expect(page.locator('body')).toHaveClass(/has-sanctuary/);
  const sheet = await page.locator('#summon .ledgers').evaluate((part) => [getComputedStyle(part, '::before').backgroundImage, getComputedStyle(part).paddingTop]);
  expect(sheet).toEqual(['none', '0px']);
});

test('a battle drawn by a worker waits for the power too', async ({ page }) => {
  await openAs(page, { ...newcomer, lesson: 1, dragons: own(['okibi']), team: ['okibi'] }, '?debug');
  expect(page.workers()).toHaveLength(1);
  await next(page).click();
  await dropCard(page, 'okibi');
  await expect(guide(page)).toHaveAttribute('data-hint', 'gather');
  await page.locator('#speed').click();
  await expect(guide(page)).toHaveAttribute('data-hint', 'power', { timeout: 120_000 });
  const tickOf = () => page.evaluate(() => window.ryujin!.game.battle.tick);
  await page.waitForTimeout(500);
  const held = await tickOf();
  await page.waitForTimeout(1000);
  expect(await tickOf()).toBe(held);
  await page.locator('.card').click();
  await expect(guide(page)).toHaveAttribute('data-hint', 'defend');
  await expect.poll(tickOf).toBeGreaterThan(held);
});

test('the guide stays readable and out of the way on every phone', async ({ page }) => {
  await openAs(page, { ...newcomer, lesson: 1, dragons: own(team.slice(0, 1)), team: team.slice(0, 1) });
  await next(page).click();
  for (const phone of PHONES) {
    await page.setViewportSize(phone);
    const boxes = await page.evaluate(() => ['#guide', '#top', '#dock'].map((id) => document.querySelector(id)!.getBoundingClientRect().toJSON() as DOMRect));
    const [box, ...neighbours] = boxes;
    for (const beside of neighbours) expect(box!.right <= beside.left || box!.bottom <= beside.top || box!.top >= beside.bottom, `at ${phone.width}`).toBe(true);
    await expect(page.locator('#guide-skip')).toBeInViewport({ ratio: 1 });
    expect((await page.locator('#guide-skip').boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
});

test('each tip shows once, when it becomes useful, and points at its button', async ({ page }) => {
  const goHome = () => page.getByRole('button', { name: 'Accueil', exact: true }).click();
  const visit = async (opener: string): Promise<void> => {
    await page.locator(opener).click();
    await expect(pointed(page)).toHaveCount(0);
    await goHome();
  };
  const server = await openAs(page, newcomer);
  await expect(toast(page)).toContainText('touche « Jouer »');
  await visit('#open-training');
  await expect(toast(page)).toContainText('âme scellée');
  await expect(pointed(page)).toHaveAttribute('id', 'open-hoard');
  await visit('#open-collection');
  await expect(toast(page)).not.toHaveClass(/is-visible/);

  server.player = { ...server.player, won: [[1, 0]], dragons: own([...team, 'okibi'], 1) };
  await page.reload();
  await waitForGame(page);
  await expect(toast(page)).toContainText('Nichirin en double');
  await visit('#open-quests');
  await expect(toast(page)).not.toHaveClass(/is-visible/);
  await page.locator('#play').click();
  await visitCard(page).getByRole('button', { name: 'Passer' }).click();
  await goHome();
  await page.locator('#play').click();
  await expect(toast(page)).toHaveText('Touche une tour, puis « Équipe » pour choisir tes 3 dragons.');
  expect(server.seen).toEqual(['play', 'souls', 'fusions', 'quests', 'map', 'squad']);
});

test('a player who started before the lesson sees none of it', async ({ page }) => {
  const server = await openAs(page, { ...newcomer, tips: [], won: [[1, 0]] });
  await expect(page.locator('#player-name')).toHaveText(newcomer.name);
  await expect(toast(page)).not.toHaveClass(/is-visible/);
  await page.locator('#open-summon').click();
  await expect(page.locator('#summon-one')).toBeEnabled();
  await expect(page.locator('#lesson')).toBeHidden();
  expect(server.seen).toEqual([]);
});
