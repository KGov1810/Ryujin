import type { Browser, Page, WebSocketRoute } from '@playwright/test';
import type { FloorOutcome, LiveBattle, Mate, Player, RoomListing, RoomNews, RoomOrder, RoomState } from '@ryujin/server/protocol';
import { createBattle, crewTeamSize, dragonIds, enlist, floorLevel, recordPlan, sameRank, skilled } from '@ryujin/sim';
import { noQuests } from '../packages/client/test/players.ts';
import { createGame, leaveGame, openMap, startCard, waitForGame } from './explorer.ts';
import { expect, takeTime, test } from './test.ts';

const PHONES = [{ width: 320, height: 568 }, { width: 393, height: 852 }, { width: 852, height: 393 }];
const TINY = 0.2;
const UNHURRIED = 500;
const NAMES = ['Alexandre-Louis', 'Marie-Antoinette', 'Bartholomé 2000', 'Wwwwwwwwwwwwwwww'];
const player: Player = { name: NAMES[1]!, rank: 60, experience: 0, shards: 1240, dragons: dragonIds.map((id) => ({ id, rank: 60, experience: 0, fusions: 2, spares: 0 })), team: dragonIds.slice(0, 9), sealed: 0, events: [], quests: { ...noQuests, feats: { ...noQuests.feats, climbed: [1, 2, 3, 5] } }, lesson: null, tips: [], eventsEndIn: 3_600_000, souls: [], won: [] };
const mateNamed = (name: string, i: number): Mate => ({ name, rank: 60, best: i === 1 ? 4 : 0, team: dragonIds.slice(0, 5), isReady: i > 1, isHere: i !== 3 });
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

async function pretend(page: Page, rooms: RoomListing[], first = roomOf(2), me = player): Promise<{ say(news: RoomNews): void; cut(): Promise<void>; heard: RoomOrder[] }> {
  const heard: RoomOrder[] = [];
  let line: WebSocketRoute | null = null;
  await page.route('**/api/me', (route) => route.fulfill({ json: me }));
  await page.route('**/api/friends', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/rooms', (route) => route.fulfill({ json: rooms }));
  await page.routeWebSocket('**/api/rooms/*', (route) => {
    line = route;
    route.onMessage((message) => {
      if (message === 'ping') route.send('pong');
      else heard.push(JSON.parse(String(message)) as RoomOrder);
    });
    route.send(JSON.stringify({ type: 'room', room: first } satisfies RoomNews));
  });
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await expect(page.locator('#player-name')).toHaveText(player.name);
  await openTenkaku(page);
  return { say: (news) => line!.send(JSON.stringify(news)), cut: () => line!.close({ code: 1012 }), heard };
}

const listing = (mates: string[], isFighting = false): RoomListing => ({ code: 'WMWM', floor: 1, mates: mates.map((name) => ({ name, isHere: true })), isFighting });

test('the open rooms are listed, and the full or fighting ones stay shut', async ({ page }) => {
  await pretend(page, [listing(NAMES.slice(0, 1)), listing([NAMES[2]!, NAMES[0]!], true), listing(['Aki', 'Ren', 'Yuna', 'Sora'])]);
  const rows = page.locator('#tenkaku-rooms button');
  await expect(rows).toHaveText([/Salon d’Alexandre-Louis.*1 joueur sur 4/, /Salon de Bartholomé 2000.*combat en cours/, /Salon d’Aki.*4 joueurs sur 4/]);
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

test('a player opens any floor up to the one after the best', async ({ page }) => {
  const asked: unknown[] = [];
  const { heard } = await pretend(page, [], { ...roomOf(1, 0), mates: [mateNamed(player.name, 1)], floor: 1 });
  await page.route('**/api/rooms', (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: [] });
    asked.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, json: listing([player.name]) });
  });
  const floors = page.locator('#tenkaku-tower button');
  await expect(floors).toHaveCount(20);
  await expect(page.locator('#tenkaku-tower button:enabled b')).toHaveText(['5', '6', '1', '2', '3', '4']);
  await expect(page.locator('#tenkaku-climbed')).toHaveText('4 sur 20');
  await expect(page.locator('#tenkaku-note')).toHaveText(/^Étage 6, marais, difficulté 18\.\sPremière\svictoire\s:\s\+84.*60\séclats\.$/);
  await page.getByRole('button', { name: 'Étage 3, gagné' }).click();
  await expect(page.locator('#tenkaku-note')).toContainText('Déjà gagné : +28');
  await page.getByRole('button', { name: 'Étage 4, boss' }).click();
  await expect(page.locator('#tenkaku-note')).toContainText('Boss : le Grand Veneur.');
  await expect(page.locator('#tenkaku-note')).toContainText('1 âme scellée');
  for (const phone of PHONES) {
    await page.setViewportSize(phone);
    expect(await overflowOf(page, '#tenkaku-page'), `at ${phone.width}`).toBe(0);
    await expect(page.locator('#tenkaku-open')).toBeInViewport({ ratio: 0.99 });
    const sizes = await floors.evaluateAll((cells) => cells.map((cell) => cell.getBoundingClientRect()).map(({ width, height }) => Math.min(width, height)));
    expect(Math.min(...sizes), `at ${phone.width}`).toBeGreaterThanOrEqual(44);
  }
  await page.locator('#tenkaku-open').click();
  await expect(code(page)).toHaveText('WMWM');
  expect(asked).toEqual([expect.objectContaining({ floor: 4 })]);
  await expect.poll(() => heard).toEqual([{ type: 'floor', floor: 4 }]);
});

test('only the host changes the floor of the room', async ({ page }) => {
  const { say, heard } = await pretend(page, [listing(NAMES.slice(0, 1))]);
  await page.locator('#tenkaku-rooms button').click();
  await expect(code(page)).toHaveText('WMWM');
  for (const id of ['#tenkaku-lower', '#tenkaku-upper']) await expect(page.locator(id)).toBeHidden();
  const mine = { ...roomOf(2, 0), mates: [mateNamed(player.name, 1), mateNamed(NAMES[0]!, 2)] };
  say({ type: 'room', room: { ...mine, floor: 4 } });
  await page.getByRole('button', { name: 'Étage du dessus' }).click();
  await expect.poll(() => heard).toEqual([{ type: 'floor', floor: 5 }]);
  say({ type: 'room', room: { ...mine, floor: 5 } });
  await expect(page.locator('#tenkaku-floor')).toHaveText('Étage 5, marais, difficulté 15');
  await expect(page.locator('#tenkaku-upper')).toBeDisabled();
  await page.getByRole('button', { name: 'Étage du dessous' }).click();
  await expect.poll(() => heard.at(-1)).toEqual({ type: 'floor', floor: 4 });
});

test('a beginner sees the first floor on a small phone', async ({ page }) => {
  await page.setViewportSize(PHONES[0]!);
  await pretend(page, [listing(NAMES.slice(0, 1))], roomOf(2), { ...player, quests: noQuests });
  const first = page.getByRole('button', { name: 'Étage 1', exact: true });
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await expect(first).toBeInViewport({ ratio: 0.99 });
  await page.locator('#tenkaku-rooms button').click();
  await expect(code(page)).toHaveText('WMWM');
  await expect(code(page)).toBeInViewport({ ratio: 0.99 });
  await page.locator('#tenkaku-back').click();
  await expect(first).toBeInViewport({ ratio: 0.99 });
});

test('the sanctuary of the map leads to the tower', async ({ page }) => {
  await pretend(page, []);
  await page.locator('#tenkaku-back').click();
  await expect(page.locator('#map-tenkaku')).toHaveText('4/20');
  await expect(page.locator('#map-tenkaku')).toHaveAccessibleName('Tenkaku, étages gagnés : 4 sur 20');
  await page.evaluate(() => {
    const { atlas, game } = window.ryujin!;
    game.map.glideTo({ q: 0, r: 0 }, true);
    atlas.choose({ q: 0, r: 0 });
  });
  await expect(page.locator('#sheet-title')).toHaveText('Ton sanctuaire');
  await page.locator('#sheet-tenkaku').click();
  await expect(page.locator('#tenkaku-tower')).toBeVisible();
});

test('a tip points at the tower once, without covering its button', async ({ page }) => {
  const ready: Player = { ...player, tips: ['tower'], quests: noQuests };
  await page.route('**/api/me', (route) => route.fulfill({ json: ready }));
  await page.route('**/api/friends', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/tips', (route) => route.fulfill({ json: { ...ready, tips: [] } }));
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await openMap(page);
  const button = page.locator('#map-tenkaku');
  await expect(page.locator('#toast')).toContainText('Touche la tour ronde');
  await expect(button).toHaveClass(/is-pointed/);
  for (const phone of PHONES) {
    await page.setViewportSize(phone);
    await expect.poll(() => page.evaluate(() => {
      const [first, second] = ['map-tenkaku', 'toast'].map((id) => document.getElementById(id)!.getBoundingClientRect()) as [DOMRect, DOMRect];
      return first.left < second.right && second.left < first.right && first.top < second.bottom && second.top < first.bottom;
    }), `at ${phone.width}`).toBe(false);
    await expect(page.locator('#map-rank')).toHaveText('niveau 60');
    expect(await page.locator('#map-rank').evaluate((rank) => rank.parentElement!.getBoundingClientRect().right - rank.getBoundingClientRect().right), `level at ${phone.width}`).toBeGreaterThan(5);
  }
  await page.locator('#map-home').click();
  await openMap(page);
  await expect(button).not.toHaveClass(/is-pointed/);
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
  await expect(page.locator('#restart')).toBeHidden();
  await page.locator('#pause-handbook').click();
  await expect(page.locator('#handbook details[open] h3')).toHaveText(['Tenkaku']);
  await page.keyboard.press('Escape');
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
  await expect(page.locator('#details-name')).toHaveText(`Okibi d’${NAMES[0]}, niveau 60`);
  await expect(page.locator('#retreat')).toBeHidden();
  await page.locator('#speed').click();
  await expect.poll(() => heard.at(-1)).toEqual({ type: 'ask', kind: 'pace' });
  await expect(page.locator('#speed')).toHaveText('×1');
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Quitter le combat' }).click();
  await expect(page.locator('#map-top')).toBeVisible();
  expect(heard.at(-1)).toEqual({ type: 'leave' });
});

test('the next wave and the double speed wait for the answer of everyone', async ({ page }) => {
  const { say, cut, heard } = await pretend(page, [listing(NAMES.slice(0, 1))]);
  await page.locator('#tenkaku-rooms button').click();
  await expect(code(page)).toHaveText('WMWM');
  const lineup = { ranks: sameRank(['okibi'], 60), fusions: {}, souls: {} };
  say({ type: 'room', room: { ...roomOf(2), isFighting: true } });
  say({ type: 'battle', battle: { id: 'one', floor: 1, seed: 3, crew: enlist([lineup, lineup]), names: NAMES.slice(0, 2), seat: 1, orders: [], until: 10, speed: 1 } });
  const box = page.locator('#wish');
  await expect(box).toBeHidden();
  say({ type: 'wish', kind: 'wave', seat: 0, yes: [0], left: 8000 });
  await expect(page.locator('#wish-text')).toHaveText('Alexandre-Louis veut lancer la vague suivante.');
  const stick = await page.locator('#wish-left').evaluate((left) => {
    const [burning] = left.getAnimations();
    burning!.pause();
    burning!.currentTime = 4000;
    const [own, whole] = [left, left.parentElement!].map((node) => node.getBoundingClientRect());
    return { width: own!.width / whole!.width, end: (own!.right - whole!.left) / whole!.width };
  });
  expect(stick.width).toBeCloseTo(1, 1);
  expect(stick.end).toBeCloseTo(0.5, 1);
  for (const phone of PHONES) {
    await page.setViewportSize(phone);
    await expect(box).toBeInViewport({ ratio: 0.99 });
    for (const name of ['Oui', 'Non']) {
      const { width, height } = (await box.getByRole('button', { name }).boundingBox())!;
      expect(Math.min(width, height), `${name} at ${phone.width}`).toBeGreaterThanOrEqual(44);
    }
    const covers = await page.evaluate(() => {
      const [first, second] = ['wish', 'bottom'].map((id) => document.getElementById(id)!.getBoundingClientRect()) as [DOMRect, DOMRect];
      return first.left < second.right && second.left < first.right && first.top < second.bottom && second.top < first.bottom;
    });
    expect(covers, `at ${phone.width}`).toBe(false);
  }
  await box.getByRole('button', { name: 'Oui' }).click();
  await expect.poll(() => heard.at(-1)).toEqual({ type: 'answer', kind: 'wave', isYes: true });
  say({ type: 'wished', kind: 'wave', seat: 0, ending: 'granted' });
  await expect(box).toBeHidden();

  await page.locator('#speed').click();
  await expect.poll(() => heard.at(-1)).toEqual({ type: 'ask', kind: 'pace' });
  say({ type: 'wish', kind: 'pace', seat: 1, yes: [1], left: 8000 });
  await expect(page.locator('#wish-text')).toHaveText('Tu veux passer en vitesse ×2. On attend Alexandre-Louis.');
  await expect(box.getByRole('button')).toHaveCount(0);
  say({ type: 'wished', kind: 'pace', seat: 0, ending: 'refused' });
  await expect(page.locator('#toast')).toHaveText('Alexandre-Louis préfère attendre.');
  say({ type: 'beat', orders: [], until: 12, speed: 2 });
  await expect(page.locator('#speed')).toHaveText('×2');
  await page.locator('#speed').click();
  await expect.poll(() => heard.at(-1)).toEqual({ type: 'slow' });

  say({ type: 'wish', kind: 'wave', seat: 0, yes: [0], left: 8000 });
  await expect(box).toBeVisible();
  await cut();
  await expect(box).toBeHidden();
  await expect(page.locator('#toast')).toHaveText(/Connexion perdue|Te revoilà/);
});

test('a shared victory shows the damage of each player and never sends the last lonely battle again', async ({ page }) => {
  const sent: string[] = [];
  await page.route('**/api/battles', (route) => route.fulfill({ status: 201, json: { id: 'alone', seed: 4, hex: { q: 1, r: 0 }, event: null, ranks: { okibi: 60 }, fusions: {}, souls: {} } }));
  await page.route('**/api/battles/*/finish', (route) => {
    sent.push(route.request().url());
    return route.abort();
  });
  const daily: Player['quests']['daily'] = [{ id: 'explorer', dragon: null, goal: 3, difficulty: 1, progress: 1 }];
  const { say, heard } = await pretend(page, [listing(NAMES.slice(0, 1))], roomOf(2), { ...player, quests: { ...player.quests, daily } });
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
  const level = floorLevel(1, 2);
  const { battle, recording } = recordPlan(level, 3, skilled(level, 3, createBattle(level, 3, crew.ranks).fighters), { powers: true, ...crew });
  expect(battle.status).toBe('won');
  say({ type: 'battle', battle: { id: 'two', floor: 1, seed: 3, crew, names: NAMES.slice(0, 2), seat: 1, orders: recording.map((order) => ({ ...order, seat: 0 })), until: battle.tick, speed: 1 } });
  await expect(page.locator('#result-title')).toHaveText('Victoire', { timeout: 40_000 });
  await expect(page.locator('#gains-text')).toHaveText('Vérification de ta victoire…');
  const outcome: FloorOutcome = { floor: 1, isFirst: true, experience: 39, shards: 60, quests: [{ id: 'tower-forest', progress: 1, goal: 1, shards: 0, souls: 1 }], player: { ...player, shards: 1300, sealed: 1 } };
  say({ type: 'gains', battle: 'two', outcome });
  await expect(page.locator('#gains-shards')).toHaveText('+60');
  await expect(page.locator('#gains-challenge')).toHaveText('Première victoire à cet étage !');
  await expect(page.locator('#gains-quests li')).toHaveText([/Boss de l’étage 4 vaincu/, 'Les étages de Tenkaku ne comptent pas pour les quêtes du jour.']);
  await expect(page.locator('#gains-open')).toBeVisible();
  await expect(page.locator('#mates-report li')).toHaveText(NAMES.slice(0, 2).map((name) => new RegExp(`${name}.*dégâts`)));
  expect(await battleOf(page)).toMatchObject({ status: 'won', fingerprint: battle.fingerprint });
  expect(sent).toEqual([]);
  for (const phone of PHONES) {
    await page.setViewportSize(phone);
    expect(await overflowOf(page, '#result'), `at ${phone.width}`).toBe(0);
  }
  await page.locator('#gains-open').click();
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'hoard');
  await expect.poll(() => heard.at(-1)).toEqual({ type: 'leave' });
  await page.locator('#hoard').getByRole('button', { name: 'Accueil' }).click();
  await openMap(page);
  await startCard(page);
  await expect(page.locator('#speed')).toHaveText('×2');
  await expect(page.locator('#mates')).toBeHidden();
});

const drawSeldom = (wait: number): void => {
  window.requestAnimationFrame = (draw) => window.setTimeout(() => draw(performance.now()), wait);
};

test('a third player changes the difficulty of the same floor on every phone', async ({ page }) => {
  const { say } = await pretend(page, [listing(NAMES.slice(0, 1))]);
  await page.locator('#tenkaku-rooms button').click();
  await expect(code(page)).toHaveText('WMWM');
  const lineup = { ranks: sameRank(['okibi'], 60), fusions: {}, souls: {} };
  const shown = () => page.evaluate(() => window.ryujin!.game.battle.level.waves.map(({ health }) => health));
  for (const players of [2, 3]) {
    say({ type: 'room', room: { ...roomOf(players), isFighting: true } });
    say({ type: 'battle', battle: { id: `${players}`, floor: 17, seed: 3, crew: enlist(Array.from({ length: players }, () => lineup)), names: NAMES.slice(0, players), seat: 1, orders: [], until: 0, speed: 1 } });
    await expect(page.locator('#mates li')).toHaveCount(players);
    expect(await shown()).toEqual(floorLevel(17, players).waves.map(({ health }) => health));
  }
});

test('a player who was cut at the end learns what the others won', async ({ page }) => {
  const { say } = await pretend(page, [listing(NAMES.slice(0, 1))]);
  await page.locator('#tenkaku-rooms button').click();
  await expect(code(page)).toHaveText('WMWM');
  const lineup = { ranks: sameRank(['okibi'], 60), fusions: {}, souls: {} };
  say({ type: 'room', room: { ...roomOf(2), isFighting: true } });
  say({ type: 'battle', battle: { id: 'gone', floor: 2, seed: 3, crew: enlist([lineup, lineup]), names: NAMES.slice(0, 2), seat: 1, orders: [], until: 10, speed: 1 } });
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'play');
  say({ type: 'gains', battle: 'gone', outcome: { floor: 2, isFirst: true, experience: 48, shards: 60, quests: [], player: { ...player, shards: 1300 } } });
  say({ type: 'room', room: { ...roomOf(2), floor: 3 } });
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'tenkaku');
  await expect(page.locator('#toast')).toHaveText('Étage 2 gagné avec tes amis : +48 d’expérience et 60 éclats.');
  await expect(page.locator('#tenkaku-floor')).toContainText('Étage 3');
});

async function reopen(page: Page, isGone: (asked: number) => boolean, me = player): Promise<{ asked: number; joined: number }> {
  const seen = { asked: 0, joined: 0 };
  const lineup = { ranks: sameRank(['okibi'], 60), fusions: {}, souls: {} };
  const battle: LiveBattle = { id: 'kept', floor: 2, seed: 3, crew: enlist([lineup, lineup]), names: NAMES.slice(0, 2), seat: 1, orders: [], until: 10, speed: 1 };
  await page.route('**/api/me', (route) => route.fulfill({ json: me }));
  await page.route('**/api/friends', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/rooms', (route) => {
    seen.asked += 1;
    if (seen.asked === 2) return route.abort();
    const room = listing(NAMES.slice(0, 2), true);
    return route.fulfill({ json: [{ ...room, mates: room.mates.map((mate) => ({ ...mate, isHere: mate.name !== player.name || !isGone(seen.asked) })) }] });
  });
  await page.routeWebSocket('**/api/rooms/*', (route) => {
    seen.joined += 1;
    for (const news of [{ type: 'room', room: { ...roomOf(2), isFighting: true } }, { type: 'battle', battle }] satisfies RoomNews[]) route.send(JSON.stringify(news));
  });
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  return seen;
}

test('a phone that comes back before the tower noticed it was gone finds its battle, even after a cut', async ({ page }) => {
  const seen = await reopen(page, (asked) => asked > 2);
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'play');
  expect(seen).toEqual({ asked: 3, joined: 1 });
});

test('the wheel of the day does not keep a player away from the battle', async ({ page }) => {
  const seen = await reopen(page, (asked) => asked > 2, { ...player, won: [[1, 0]], wheel: { day: 20_818, spins: 3, spin: null } });
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'wheel');
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'play');
  expect(seen).toEqual({ asked: 3, joined: 1 });
});

test('leaving while a room opens leaves its door closed', async ({ page }) => {
  await pretend(page, []);
  let answer = (): void => {};
  let joined = 0;
  await page.route('**/api/rooms', async (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: [] });
    await new Promise<void>((resolve) => (answer = resolve));
    await route.fulfill({ status: 201, json: listing([player.name]) });
  });
  await page.routeWebSocket('**/api/rooms/*', () => {
    joined += 1;
  });
  const opened = page.waitForResponse((response) => response.url().endsWith('/api/rooms') && response.request().method() === 'POST');
  await page.locator('#tenkaku-open').click();
  await page.locator('#tenkaku-back').click();
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'map');
  answer();
  await opened;
  await page.waitForTimeout(500);
  expect(joined).toBe(0);
  await page.getByRole('button', { name: 'Tenkaku' }).click();
  await expect(page.locator('#tenkaku-open')).toBeEnabled();
});

test('a friend’s room is kept when the answer for one’s own comes late', async ({ page }) => {
  await pretend(page, [listing(NAMES.slice(0, 1))]);
  let answer = (): void => {};
  await page.route('**/api/rooms', async (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: [] });
    await new Promise<void>((resolve) => (answer = resolve));
    await route.fulfill({ status: 201, json: { ...listing([player.name]), code: 'MINE' } });
  });
  const dialed: string[] = [];
  await page.routeWebSocket('**/api/rooms/*', (route) => {
    const [, friend] = /rooms\/([A-Z]{4})/.exec(route.url())!;
    dialed.push(friend!);
    route.send(JSON.stringify({ type: 'room', room: { ...roomOf(2), code: friend! } } satisfies RoomNews));
  });
  const opened = page.waitForResponse((response) => response.url().endsWith('/api/rooms') && response.request().method() === 'POST');
  await page.locator('#tenkaku-open').click();
  await page.locator('#tenkaku-rooms button').click();
  await expect(code(page)).toHaveText('WMWM');
  answer();
  await opened;
  await page.waitForTimeout(500);
  await expect(code(page)).toHaveText('WMWM');
  expect(dialed).toEqual(['WMWM']);
});

test('an old version reloads itself once, then says how to start again', async ({ page }) => {
  await pretend(page, []);
  await page.route('**/api/rooms', (route) => (route.request().method() === 'GET' ? route.fulfill({ json: [] }) : route.fulfill({ status: 409, json: { error: 'outdated' } })));
  const reloaded = page.waitForEvent('load');
  await page.locator('#tenkaku-open').click();
  await reloaded;
  await waitForGame(page);
  await openTenkaku(page);
  await page.locator('#tenkaku-open').click();
  await expect(page.locator('#tenkaku-error')).toHaveText('Une nouvelle version du jeu est disponible. Ferme le jeu et rouvre-le.');
});

test('a battle played on another phone is left alone, and no longer asked for once the player moves on', async ({ page }) => {
  const seen = await reopen(page, () => false);
  await expect.poll(() => seen.asked).toBeGreaterThan(2);
  await page.locator('#open-collection').click();
  await expect(page.locator('#collection')).toBeVisible();
  const { asked } = seen;
  await page.waitForTimeout(2500);
  expect(seen.asked - asked).toBeLessThanOrEqual(1);
  expect(seen.joined).toBe(0);
});

async function invite(browser: Browser, baseURL: string, name: string): Promise<Page> {
  const context = await browser.newContext({ baseURL });
  await context.addInitScript((ratio) => Object.defineProperty(window, 'devicePixelRatio', { get: () => ratio }), TINY);
  await context.addInitScript(drawSeldom, UNHURRIED);
  await takeTime(context);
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
  await guest.getByRole('button', { name: new RegExp(`Salon d’Aki ${run}`) }).click();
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
  await page.locator('#speed').click();
  await expect(page.locator('#wish-text')).toContainText(`On attend Ren ${run}`);
  await guest.locator('#wish-yes').click();
  await expect(page.locator('#speed')).toHaveText('×2');

  await lines.at(-1)!.close({ code: 1011 });
  await expect.poll(() => lines.length).toBeGreaterThan(1);
  await expect(page.locator('#mates .is-away')).toHaveCount(0);
  const { tick } = await battleOf(page);
  await expect.poll(async () => (await battleOf(guest)).tick).toBeGreaterThan(tick);

  await guest.reload();
  await expect(guest.locator('body')).toHaveAttribute('data-screen', 'play', { timeout: 60_000 });
  for (const phone of [page, guest]) await expect(phone.locator('#result-title')).toBeVisible({ timeout: 150_000 });
  const [mine, theirs] = [await battleOf(page), await battleOf(guest)];
  expect(theirs).toEqual(mine);
  await expect(page.locator('#mates-report li')).toHaveCount(2);
  await page.getByRole('button', { name: 'Retour au salon' }).click();
  await expect(page.locator('#tenkaku-mates strong')).toHaveCount(2);
  for (const phone of [guest, page]) await leaveGame(phone);
  await guest.context().close();
});
