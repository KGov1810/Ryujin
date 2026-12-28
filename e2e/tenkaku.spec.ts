import type { Browser, Page, WebSocketRoute } from '@playwright/test';
import type { LiveBattle, Mate, Player, RoomListing, RoomNews, RoomOrder, RoomState } from '@ryujin/server/protocol';
import { createBattle, crewTeamSize, dragonIds, enlist, floorLevel, recordPlan, sameRank, skilled } from '@ryujin/sim';
import { noQuests } from '../packages/client/test/players.ts';
import { createGame, leaveGame, openMap, startCard, waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const PHONES = [{ width: 320, height: 568 }, { width: 393, height: 852 }, { width: 852, height: 393 }];
const TINY = 0.2;
const UNHURRIED = 500;
const NAMES = ['Alexandre-Louis', 'Marie-Antoinette', 'Bartholomé 2000', 'Wwwwwwwwwwwwwwww'];
const player: Player = { name: NAMES[1]!, rank: 60, experience: 0, shards: 1240, dragons: dragonIds.map((id) => ({ id, rank: 60, experience: 0, fusions: 2, spares: 0 })), team: dragonIds.slice(0, 9), sealed: 0, events: [], quests: noQuests, lesson: null, tips: [], eventsEndIn: 3_600_000, souls: [], won: [] };
const mateNamed = (name: string, i: number): Mate => ({ name, rank: 60, team: dragonIds.slice(0, 5), isReady: i > 1, isHere: i !== 3, isFast: false });
const roomOf = (count: number, you = 1): RoomState => ({ code: 'WMWM', floor: 1, mates: NAMES.slice(0, count).map(mateNamed), you, isFighting: false });

const code = (page: Page) => page.locator('#tenkaku-value');
const act = (page: Page) => page.locator('#tenkaku-ready');
const overflowOf = (page: Page, selector: string): Promise<number> => page.locator(selector).evaluate(({ scrollWidth, clientWidth }) => scrollWidth - clientWidth);
const battleOf = (page: Page) => page.evaluate(() => {
  const { status, tick, fingerprint, dragons } = window.ryujin!.game.battle;
  return { status, tick, fingerprint, dragons: dragons.map(({ id }) => id) };
});

async function openTenkaku(page: Page): Promise<void> {
  await openMap(page);
  await page.getByRole('button', { name: 'Tenkaku' }).click();
  await expect(page.getByRole('heading', { name: 'Tenkaku' })).toBeVisible();
}

async function pretend(page: Page, rooms: RoomListing[]): Promise<{ say(news: RoomNews): void; heard: RoomOrder[] }> {
  const heard: RoomOrder[] = [];
  let line: WebSocketRoute | null = null;
  await page.route('**/api/me', (route) => route.fulfill({ json: player }));
  await page.route('**/api/friends', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/rooms', (route) => route.fulfill({ json: rooms }));
  await page.routeWebSocket('**/api/rooms/*', (route) => {
    line = route;
    route.onMessage((message) => {
      if (message === 'ping') route.send('pong');
      else heard.push(JSON.parse(String(message)) as RoomOrder);
    });
    route.send(JSON.stringify({ type: 'room', room: roomOf(2) } satisfies RoomNews));
  });
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await expect(page.locator('#player-name')).toHaveText(player.name);
  await openTenkaku(page);
  return { say: (news) => line!.send(JSON.stringify(news)), heard };
}

const listing = (mates: string[], isFighting = false): RoomListing => ({ code: 'WMWM', floor: 1, mates: mates.map((name) => ({ name, isHere: true })), isFighting });

test('the open rooms are listed, and the full or fighting ones stay shut', async ({ page }) => {
  await pretend(page, [listing(NAMES.slice(0, 1)), listing([NAMES[2]!, NAMES[0]!], true), listing(['Aki', 'Ren', 'Yuna', 'Sora'])]);
  const rows = page.locator('#tenkaku-rooms button');
  await expect(rows).toHaveText([/Salon de Alexandre-Louis.*1 joueur sur 4/, /Salon de Bartholomé 2000.*combat en cours/, /Salon de Aki.*4 joueurs sur 4/]);
  await expect(rows.nth(0)).toBeEnabled();
  await expect(rows.nth(1)).toBeDisabled();
  await expect(rows.nth(2)).toBeDisabled();
  await page.getByLabel('Code d’un salon').fill('a1');
  await page.getByRole('button', { name: 'Rejoindre' }).click();
  await expect(page.locator('#tenkaku-error')).toContainText('Aucun salon ouvert avec ce code');
  for (const phone of PHONES) {
    await page.setViewportSize(phone);
    expect(await overflowOf(page, '#tenkaku-page'), `at ${phone.width}`).toBe(0);
  }
});

test('a player has to take fewer dragons when a third one comes', async ({ page }) => {
  const { say, heard } = await pretend(page, []);
  await page.getByLabel('Code d’un salon').fill('wmwm');
  await page.getByRole('button', { name: 'Rejoindre' }).click();
  await expect(code(page)).toHaveText('WMWM');
  await expect(page.locator('#tenkaku-count')).toHaveText('9 sur 9');
  await act(page).click();
  await expect.poll(() => heard).toEqual([{ type: 'team', team: dragonIds.slice(0, 9), isReady: true }]);
  say({ type: 'room', room: roomOf(4) });
  await expect(page.locator('#tenkaku-count')).toHaveText(`9 sur ${crewTeamSize(60, 4)}`);
  await expect(page.locator('#tenkaku-note')).toContainText('retires-en 4');
  await expect(act(page)).toBeDisabled();
  for (const phone of PHONES) {
    await page.setViewportSize(phone);
    expect(await overflowOf(page, '#tenkaku-page'), `at ${phone.width}`).toBe(0);
    await expect(act(page)).toBeInViewport({ ratio: 0.99 });
  }
  for (const id of dragonIds.slice(0, 4)) await page.locator('#tenkaku-dragons .recruit').nth(dragonIds.indexOf(id)).click();
  await expect(act(page)).toBeEnabled();
});

test('the battle goes on behind the menu, and only its own dragons obey', async ({ page }) => {
  const { say, heard } = await pretend(page, [listing(NAMES.slice(0, 1))]);
  await page.locator('#tenkaku-rooms button').click();
  await expect(code(page)).toHaveText('WMWM');
  const lineup = { ranks: sameRank(['okibi', 'shizuku'], 60), fusions: {}, souls: {} };
  const battle: LiveBattle = { id: 'one', floor: 1, seed: 3, crew: enlist([lineup, lineup]), names: NAMES.slice(0, 2), seat: 1, orders: [], until: 0, speed: 1 };
  say({ type: 'room', room: { ...roomOf(2), isFighting: true } });
  say({ type: 'battle', battle });
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'play');
  await expect(page.locator('#mates li')).toHaveText(NAMES.slice(0, 2));
  await expect(page.locator('#tray .card')).toHaveCount(2);
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.locator('#veil')).toContainText('Le combat continue pour les autres');
  const hex = await page.evaluate(() => {
    const { game } = window.ryujin!;
    const { path, obstacles, columns, rows } = game.battle.level;
    const taken = new Set([...path, ...obstacles].map(({ q, r }) => `${q},${r}`));
    for (let r = 4; r < rows; r++) for (let c = 1; c < columns - 1; c++) if (!taken.has(`${c - (r - (r & 1)) / 2},${r}`)) return { q: c - (r - (r & 1)) / 2, r };
    throw new Error('No free cell');
  });
  say({ type: 'beat', orders: [{ tick: 0, command: { type: 'place', dragon: 'okibi', hex }, seat: 0 }], until: 20, speed: 1 });
  await expect.poll(async () => (await battleOf(page)).tick).toBe(20);
  await page.locator('#resume').click();
  const at = await page.evaluate((cell) => window.ryujin!.game.screenOf(cell), hex);
  await page.locator('#scene').click({ position: at });
  await expect(page.locator('#details-name')).toHaveText(`Okibi de ${NAMES[0]}, niveau 60`);
  await expect(page.locator('#retreat')).toBeHidden();
  await page.locator('#speed').click();
  await expect.poll(() => heard.at(-1)).toEqual({ type: 'pace', isFast: true });
  await expect(page.locator('#toast')).toContainText('quand tout le monde la veut');
  await expect(page.locator('#speed')).toHaveText('×1');
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Quitter le combat' }).click();
  await expect(page.locator('#map-top')).toBeVisible();
  expect(heard.at(-1)).toEqual({ type: 'leave' });
});

test('a shared victory shows the damage of each player and never sends the last lonely battle again', async ({ page }) => {
  const sent: string[] = [];
  await page.route('**/api/battles', (route) => route.fulfill({ status: 201, json: { id: 'alone', seed: 4, hex: { q: 1, r: 0 }, event: null, ranks: { okibi: 60 }, fusions: {}, souls: {} } }));
  await page.route('**/api/battles/*/finish', (route) => {
    sent.push(route.request().url());
    return route.abort();
  });
  const { say } = await pretend(page, [listing(NAMES.slice(0, 1))]);
  await page.locator('#tenkaku-back').click();
  await startCard(page);
  await page.locator('#speed').click();
  await page.locator('#pause').click();
  await page.locator('#quit').click();
  await page.getByRole('button', { name: 'Tenkaku' }).click();
  await page.locator('#tenkaku-rooms button').click();
  await expect(code(page)).toHaveText('WMWM');
  const lineup = { ranks: sameRank(['okibi', 'shizuku', 'hibana'], 60), fusions: {}, souls: {} };
  const crew = enlist([lineup, lineup]);
  const level = floorLevel(1);
  const { battle, recording } = recordPlan(level, 3, skilled(level, 3, createBattle(level, 3, crew.ranks).fighters), { powers: true, ...crew });
  expect(battle.status).toBe('won');
  say({ type: 'battle', battle: { id: 'two', floor: 1, seed: 3, crew, names: NAMES.slice(0, 2), seat: 1, orders: recording.map((order) => ({ ...order, seat: 0 })), until: battle.tick, speed: 1 } });
  await expect(page.locator('#result-title')).toHaveText('Victoire', { timeout: 40_000 });
  await expect(page.locator('#gains')).toBeHidden();
  await expect(page.locator('#mates-report li')).toHaveText(NAMES.slice(0, 2).map((name) => new RegExp(`${name}.*dégâts`)));
  expect(await battleOf(page)).toMatchObject({ status: 'won', fingerprint: battle.fingerprint });
  expect(sent).toEqual([]);
  for (const phone of PHONES) {
    await page.setViewportSize(phone);
    expect(await overflowOf(page, '#result'), `at ${phone.width}`).toBe(0);
  }
  await page.locator('#leave').click();
  await startCard(page);
  await expect(page.locator('#speed')).toHaveText('×2');
  await expect(page.locator('#mates')).toBeHidden();
});

const drawSeldom = (wait: number): void => {
  window.requestAnimationFrame = (draw) => window.setTimeout(() => draw(performance.now()), wait);
};

async function invite(browser: Browser, baseURL: string, name: string): Promise<Page> {
  const context = await browser.newContext({ baseURL });
  await context.addInitScript((ratio) => Object.defineProperty(window, 'devicePixelRatio', { get: () => ratio }), TINY);
  await context.addInitScript(drawSeldom, UNHURRIED);
  const page = await context.newPage();
  await createGame(page, name);
  return page;
}

test('two phones see the same battle to the end, even after a cut and a closed game', async ({ page, browser, baseURL }) => {
  const run = String(Date.now() % 1e7);
  const lines: WebSocketRoute[] = [];
  await page.addInitScript(drawSeldom, UNHURRIED);
  const guest = await invite(browser, baseURL!, `Ren ${run}`);
  await guest.routeWebSocket('**/api/rooms/*', (route) => {
    lines.push(route);
    route.connectToServer();
  });
  await guest.goto('about:blank');
  await createGame(page, `Aki ${run}`);
  await openTenkaku(page);
  await page.getByRole('button', { name: 'Ouvrir un salon' }).click();
  await expect(code(page)).toHaveText(/^[A-Z]{4}$/);
  await guest.goto('/?debug&drawing=page');
  await openTenkaku(guest);
  await guest.getByRole('button', { name: new RegExp(`Salon de Aki ${run}`) }).click();
  await act(guest).click();
  await expect(page.locator('#tenkaku-note')).toHaveText('Tout le monde est prêt !');
  await act(page).click();
  for (const phone of [page, guest]) await expect(phone.locator('body')).toHaveAttribute('data-screen', 'play');
  const hex = await page.evaluate(() => {
    const { game } = window.ryujin!;
    return game['openCells']('okibi')[7]!;
  });
  const other = await page.evaluate(() => window.ryujin!.game['openCells']('okibi')[12]!);
  for (const [phone, cell] of [[page, hex], [guest, other]] as const) {
    await phone.locator('#tray .card').first().click();
    const at = await phone.evaluate((spot) => window.ryujin!.game.screenOf(spot), cell);
    await phone.locator('#scene').click({ position: at });
  }
  for (const phone of [page, guest]) await expect.poll(async () => (await battleOf(phone)).dragons.toSorted()).toEqual(['okibi', 'okibi-1']);
  for (const phone of [page, guest]) await phone.locator('#speed').click();
  await expect(page.locator('#speed')).toHaveText('×2');

  await lines.at(-1)!.close({ code: 1011 });
  await expect.poll(() => lines.length).toBeGreaterThan(1);
  await expect(page.locator('#mates .is-away')).toHaveCount(0);
  const { tick } = await battleOf(page);
  await expect.poll(async () => (await battleOf(guest)).tick).toBeGreaterThan(tick);

  await guest.reload();
  await expect(guest.locator('body')).toHaveAttribute('data-screen', 'play');
  for (const phone of [page, guest]) await expect(phone.locator('#result-title')).toBeVisible({ timeout: 150_000 });
  const [mine, theirs] = [await battleOf(page), await battleOf(guest)];
  expect(theirs).toEqual(mine);
  await expect(page.locator('#mates-report li')).toHaveCount(2);
  await page.getByRole('button', { name: 'Retour au salon' }).click();
  await expect(page.locator('#tenkaku-mates strong')).toHaveCount(2);
  for (const phone of [guest, page]) await leaveGame(phone);
  await guest.context().close();
});
