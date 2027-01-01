import type { Locator, Page } from '@playwright/test';
import type { Outcome, Player, QuestLog, Ticket } from '@ryujin/server/protocol';
import { describeCard, questIds } from '@ryujin/sim';
import { drawingOf } from './drawings.ts';
import { createGame, openMap, openTab, playToVictory, startCard, waitForGame, winCard } from './explorer.ts';
import { expect, test } from './test.ts';

const SMALL = { width: 320, height: 568 };
const PHONES = [SMALL, { width: 393, height: 852 }, { width: 852, height: 393 }];
const MIN_TAP = 44;
const LINES = 20;
const team = ['okibi', 'shizuku', 'hibana'] as const;
const quests: QuestLog = {
  daily: [
    { id: 'caster', dragon: null, goal: 40, difficulty: 15, progress: 17 },
    { id: 'companion', dragon: 'tsukikage', goal: 1, difficulty: 15, progress: 1 },
    { id: 'bulwark', dragon: null, goal: 600, difficulty: 15, progress: 389 },
  ],
  feats: { lesson: 1, reach: 13, rank: 17, won: 61, hunts: 3, events: 11, challenges: 27, dragons: 9, stars: 3, rare: 6, epic: 0, souls: 14, kinds: 7, bosses: ['forest', 'marsh'], climbed: [], lands: { forest: 40, marsh: 14, reef: 4, volcano: 3 } },
  done: ['reach-5', 'reach-10', 'won-10', 'won-25', 'won-50', 'land-forest', 'land-marsh', 'boss-forest', 'boss-marsh', 'events-5', 'rank-10', 'challenges-10', 'dragons-8', 'stars-3', 'rare-5', 'souls-10', 'kinds-5'],
  news: { count: 8, shards: 335 },
};
const player: Player = { name: 'Kévin', rank: 17, experience: 20, shards: 1240, dragons: team.map((id) => ({ id, rank: 17, experience: 0, fusions: 0, spares: 0 })), team: [...team], sealed: 0, events: [], quests, lesson: null, tips: [], eventsEndIn: 3_600_000, souls: [], won: [] };

interface Server {
  player: Player;
  seen: number;
  isCut: boolean;
}

const quiet = { count: 0, shards: 0 };

async function openAs(page: Page, me: Player = player, isCut = false): Promise<Server> {
  const server: Server = { player: me, seen: 0, isCut };
  await page.route('**/api/me', (route) => route.fulfill({ json: server.player }));
  await page.route('**/api/friends', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/quests/seen', (route) => {
    server.seen += 1;
    if (server.isCut) return route.abort();
    server.player = { ...server.player, quests: { ...server.player.quests, news: quiet } };
    return route.fulfill({ json: server.player });
  });
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await expect(page.locator('#player-name')).toHaveText(server.player.name);
  return server;
}

const strip = (page: Page) => page.locator('#open-quests');
const news = (page: Page) => page.locator('#quest-news');
const line = (page: Page, title: string) => page.locator('.quest').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
const overflowOf = (page: Page, selector: string) => page.locator(selector).evaluate((panel) => panel.scrollWidth - panel.clientWidth);

const inTabs = async (page: Page, check: (tab: string) => Promise<void>): Promise<void> => {
  for (const tab of ['journey', 'success', 'daily']) {
    await openTab(page, `quests/${tab}`);
    await check(tab);
  }
};

const cutLines = (page: Page) => page.locator('.quest:visible').evaluateAll((rows) => rows.filter((row) => [...row.children].some((part) => part.scrollWidth > part.clientWidth + 1)).map((row) => row.textContent));

async function openEyesOf(page: Page, row: Locator): Promise<number> {
  const doll = await drawingOf(page, await row.evaluate((part) => getComputedStyle(part, '::before').backgroundImage));
  return doll.match(/r=.5\.8/g)?.length ?? 0;
}

const goHome = (page: Page) => page.getByRole('button', { name: 'Accueil', exact: true }).click();

test('Home counts the quests of the day, and the ones finished since the last visit', async ({ page }) => {
  const server = await openAs(page);
  await expect(strip(page)).toHaveAccessibleName('Quêtes du jour, 1 sur 3, 8 finies depuis ta dernière visite');
  await strip(page).click();
  await expect(news(page)).toHaveText('8 quêtes finies : +335 éclats !');
  await expect.poll(() => server.seen).toBe(1);
  await goHome(page);
  await expect(strip(page)).toHaveAccessibleName('Quêtes du jour, 1 sur 3');
  await strip(page).click();
  await expect(news(page)).toBeHidden();
  expect(server.seen).toBe(1);
});

test('a lantern lights up for each quest of the day', async ({ page }) => {
  await openAs(page);
  const lanterns = await page.locator('#quest-pips i').evaluateAll((pips) => pips.map((pip) => getComputedStyle(pip).backgroundImage));
  expect(await Promise.all(lanterns.map(async (image) => (await drawingOf(page, image)).includes('#e2402c')))).toEqual([false, true, false]);
});

test('a guest sees no empty sign', async ({ page }) => {
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await expect(page.locator('#open-join')).toBeVisible();
  for (const sign of ['.profile', '#open-quests']) await expect(page.locator(sign)).toBeHidden();
});

test('without network the finished quests stay announced', async ({ page }) => {
  const server = await openAs(page, { ...player, quests: { ...quests, news: { count: 1, shards: 20 } } }, true);
  await strip(page).click();
  await expect(news(page)).toHaveText('Une quête finie : +20 éclats !');
  await expect.poll(() => server.seen).toBe(1);
  await goHome(page);
  await expect(strip(page)).toHaveAccessibleName('Quêtes du jour, 1 sur 3, 1 finie depuis ta dernière visite');
});

test('the page shows what to do, how far it is and what it gives', async ({ page }) => {
  await openAs(page);
  await strip(page).click();
  await expect(line(page, 'Maître des pouvoirs')).toContainText('Utiliser 40 pouvoirs');
  await expect(line(page, 'Maître des pouvoirs')).toContainText('17 sur 40');
  await expect(line(page, 'Compagnon du jour')).toContainText('Gagner une carte en posant Tsukikage');
  await expect(line(page, 'Compagnon du jour')).toContainText('Terminé');
  await expect(line(page, 'Les 3 quêtes du jour')).toContainText('1 sur 3');
  await openTab(page, 'quests/journey');
  await expect(line(page, 'Maître des pouvoirs')).toHaveCount(0);
  await expect(line(page, 'Atteindre le niveau 20')).toContainText('+50 éclats, 1 âme');
  await expect(line(page, 'Battre le boss de chaque biome')).toContainText('Il reste : le Harponneur, le Forgeron et Raiko.');
  await expect(page.locator('#quest-condition')).toHaveText('Gagne des cartes de difficulté 15 ou plus : une lanterne les signale sur la carte du monde.');
  await expect(line(page, 'Finir le tutoriel')).toContainText('+100 éclats');
  await expect(line(page, 'Gagner 5 cartes dans chaque biome')).toContainText('Il reste : sur le récif (4/5), au volcan (3/5) et dans l’orage (0/5).');
  await openTab(page, 'quests/success');
  await expect(line(page, 'Avoir 12 dragons différents')).toContainText('9 sur 12');
  await expect(page.locator('.quest')).toHaveCount(LINES);
});

test('a reward is drawn, and still reads as words', async ({ page }) => {
  await openAs(page);
  await strip(page).click();
  await openTab(page, 'quests/journey');
  const gain = line(page, 'Atteindre le niveau 20').locator('.quest-gain');
  await expect(gain).toHaveText('+50 éclats, 1 âme');
  await expect(line(page, 'Battre le boss de chaque biome').locator('.quest-gain')).toHaveText('+50 éclats chacun');
  for (const unit of ['.is-shard', '.is-soul']) await expect(gain.locator(unit), unit).toHaveCSS('background-image', /^url/);
});

test('the doll opens its eyes as a success moves on', async ({ page }) => {
  const done = [...quests.done, ...questIds.filter((id) => id.startsWith('souls-'))];
  await openAs(page, { ...player, quests: { ...quests, done } });
  await strip(page).click();
  await openTab(page, 'quests/success');
  const dolls = [line(page, 'Fusionner un dragon épique'), line(page, 'Fusionner 10 fois des dragons rares'), page.locator('#quest-success .is-done')];
  for (const [eyes, doll] of dolls.entries()) await expect.poll(() => openEyesOf(page, doll)).toBe(eyes);
});

test('a player who finished everything sees every stamp', async ({ page }) => {
  const daily = quests.daily.map((quest) => ({ ...quest, progress: quest.goal }));
  await openAs(page, { ...player, quests: { ...quests, daily, done: [...questIds], news: quiet } });
  await strip(page).click();
  const counts = page.locator('.quest-count');
  await expect(counts).toHaveText(Array.from({ length: LINES }, () => 'Terminé'));
  const stamps = await counts.evaluateAll((parts) => parts.map((part) => getComputedStyle(part).backgroundImage));
  expect(new Set(stamps).size).toBe(1);
  expect(await drawingOf(page, stamps[0]!)).toContain('#c42a22');
  for (const phone of PHONES) {
    await page.setViewportSize(phone);
    await inTabs(page, async (tab) => {
      expect(await overflowOf(page, '#quests .page:not([hidden])')).toBe(0);
      expect(await cutLines(page), `${tab} at ${phone.width}`).toEqual([]);
      expect(await page.locator('.quest:visible').evaluateAll((rows) => rows.filter((row) => row.querySelector('.bar')!.getBoundingClientRect().left !== row.querySelector('h4')!.getBoundingClientRect().left).length)).toBe(0);
    });
  }
});

test('everything fits on the smallest phone and sideways', async ({ page }) => {
  await openAs(page);
  for (const phone of PHONES) {
    await page.setViewportSize(phone);
    await expect(strip(page)).toBeInViewport({ ratio: 1 });
    expect((await strip(page).boundingBox())!.height).toBeGreaterThanOrEqual(MIN_TAP);
    expect((await strip(page).locator('b').boundingBox())!.height, `one line at ${phone.width}`).toBeLessThan(35);
    for (const name of ['Jouer', 'Entraînement', 'Mon compte']) await expect(page.getByRole('button', { name, exact: true }), `${name} at ${phone.width}`).toBeInViewport({ ratio: 1 });
    await strip(page).click();
    await inTabs(page, async (tab) => {
      expect(await overflowOf(page, '#quests .page:not([hidden])')).toBe(0);
      expect(await cutLines(page), `${tab} at ${phone.width}`).toEqual([]);
    });
    await goHome(page);
  }
});

test('the victory shows the quests it finished, then the ones it moved', async ({ page }) => {
  await openAs(page, { ...player, quests: { ...quests, news: quiet } });
  const hex = { q: 1, r: 0 };
  const ticket: Ticket = { id: 'battle-1', seed: 7, hex, event: null, ranks: { okibi: 17, shizuku: 17, hibana: 17 }, fusions: {}, souls: {} };
  const outcome: Outcome = {
    won: true,
    challenge: true,
    event: null,
    soul: true,
    experience: 48,
    shards: 12,
    quests: [
      { id: 'companion', progress: 1, goal: 1, shards: 20, souls: 0 },
      { id: 'explorer', progress: 2, goal: 3, shards: 0, souls: 0 },
      { id: 'bulwark', progress: 389, goal: 600, shards: 0, souls: 0 },
      { id: 'rank-20', progress: 20, goal: 20, shards: 50, souls: 1 },
    ],
    player: { ...player, rank: 20, won: [[1, 0]] },
  };
  await page.route('**/api/battles', (route) => route.fulfill({ status: 201, json: ticket }));
  await page.route('**/api/battles/*/finish', (route) => route.fulfill({ json: outcome }));
  await openMap(page);
  await startCard(page);
  await playToVictory(page, { ticket, card: describeCard(hex) });
  await expect(page.locator('#gains-quests li')).toHaveText(['Compagnon du jour+20 éclats', 'Niveau 20 atteint+50 éclats, 1 âme', 'Explorateur 2/3 · Gardien 389/600']);
  for (const phone of PHONES) {
    await page.setViewportSize(phone);
    expect(await overflowOf(page, '#result')).toBe(0);
    await page.locator('#replay').scrollIntoViewIfNeeded();
    await expect(page.locator('#replay')).toBeInViewport({ ratio: 0.99 });
  }
});

test('a victory too easy for the quests of the day says why it moved none', async ({ page }) => {
  await openAs(page, { ...player, quests: { ...quests, news: quiet } });
  const hex = { q: 1, r: 0 };
  const ticket: Ticket = { id: 'battle-1', seed: 7, hex, event: null, ranks: { okibi: 17, shizuku: 17, hibana: 17 }, fusions: {}, souls: {} };
  const outcome: Outcome = { won: true, challenge: false, event: null, soul: false, experience: 36, shards: 12, quests: [], player: { ...player, won: [[1, 0]] } };
  await page.route('**/api/battles', (route) => route.fulfill({ status: 201, json: ticket }));
  await page.route('**/api/battles/*/finish', (route) => route.fulfill({ json: outcome }));
  await openMap(page);
  await startCard(page);
  await playToVictory(page, { ticket, card: describeCard(hex) });
  await expect(page.locator('#gains-quests li')).toHaveText(['Trop facile pour les quêtes du jour : il faut une carte de difficulté 15 ou plus.']);
  await expect(page.locator('#result')).toBeVisible();
  for (const phone of PHONES) {
    await page.setViewportSize(phone);
    expect(await overflowOf(page, '#result')).toBe(0);
  }
});

test('the map opens on a card that moves the quests of the day, and hangs a lantern on each of them', async ({ page }) => {
  const won = Array.from({ length: 6 }, (_, i): [number, number] => [0, i + 1]);
  const daily = quests.daily.map((quest) => ({ ...quest, difficulty: 5 }));
  await openAs(page, { ...player, won, quests: { ...quests, daily, news: quiet } });
  await openMap(page);
  const lit = () => page.evaluate(() => {
    const { map } = window.ryujin!.game;
    return map.openPlaces().filter(({ q, r }) => map.object.getObjectByName(`plate ${q},${r}`)?.getObjectByName('lantern')).map((hex) => map.cardAt(hex).difficulty);
  });
  await expect.poll(async () => (await lit()).length).toBeGreaterThan(3);
  expect(Math.min(...(await lit()))).toBe(5);
  await page.locator('#map-next').press('Enter');
  await expect(page.locator('#sheet-quests')).toBeVisible();
});

test('a real victory moves the quests of a real game', async ({ page }) => {
  await createGame(page, `Quêtes ${Date.now() % 1e6}`);
  await expect(page.locator('#quest-pips i')).toHaveCount(3);
  await openMap(page);
  await winCard(page);
  await expect(page.locator('#gains')).toHaveAttribute('data-state', 'ready');
  const { quests: log } = (await (await page.request.get('/api/me')).json()) as Player;
  expect(log.daily).toHaveLength(3);
  expect(log.feats).toMatchObject({ reach: 1, rank: 1, won: 1, lands: { forest: 1 } });
  const finished = log.daily.filter(({ progress, goal }) => progress === goal).length;
  const isMoving = log.daily.some(({ progress, goal }) => progress > 0 && progress < goal);
  await expect(page.locator('#gains-quests li')).toHaveCount(finished + Number(finished === 3) + Number(isMoving));
});
