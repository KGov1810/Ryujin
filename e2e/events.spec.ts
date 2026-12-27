import type { Page } from '@playwright/test';
import type { Outcome, Player, StartRequest, Ticket } from '@ryujin/server/protocol';
import { describeCard, isReachable, rewardFor, sameHex, spiral } from '@ryujin/sim';
import type { DailyEvent, Hex } from '@ryujin/sim';
import type * as THREE from 'three';
import { noQuests } from '../packages/client/test/players.ts';
import { openMap, playToVictory, startCard, waitForGame } from './explorer.ts';
import { expect, SHARP, test } from './test.ts';

const team = ['okibi', 'shizuku', 'hibana'] as const;
const won: Hex[] = [{ q: 1, r: -1 }, { q: 2, r: -2 }, { q: 3, r: -3 }, { q: 4, r: -4 }, { q: 5, r: -5 }];
const open = Array.from({ length: 200 }, (_, place) => spiral(place)).filter((hex) => isReachable(hex, (cell) => won.some((place) => sameHex(place, cell))) && !describeCard(hex).den);
const visited = open.find((hex) => describeCard(hex).difficulty === 6)!;
const rained = open.find((hex) => describeCard(hex).difficulty === 4)!;
const today: DailyEvent[] = [{ hex: visited, event: 'wanderer' }, { hex: rained, event: 'rain' }];
const player: Player = { name: 'Kévin', rank: 6, experience: 0, shards: 0, dragons: team.map((id) => ({ id, rank: 6, experience: 0, fusions: 0, spares: 0 })), team: [...team], sealed: 0, events: today, quests: noQuests, lesson: null, tips: [], eventsEndIn: 3_600_000, souls: [], won: won.map(({ q, r }) => [q, r]) };

interface Server {
  player: Player;
  requests: StartRequest[];
  isPastMidnight: boolean;
}

async function openAs(page: Page, me = player, search = '?debug&drawing=page'): Promise<Server> {
  const server: Server = { player: me, requests: [], isPastMidnight: false };
  await page.route('**/api/me', (route) => route.fulfill({ json: server.player }));
  await page.route('**/api/friends', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/battles', (route) => {
    const request = route.request().postDataJSON() as StartRequest;
    server.requests.push(request);
    if (server.isPastMidnight) return route.fulfill({ status: 409, json: { error: 'event' } });
    const ticket: Ticket = { id: `battle-${server.requests.length}`, seed: 7, hex: request.hex, event: request.event, ranks: { okibi: 6, shizuku: 6, hibana: 6 }, fusions: {}, souls: {} };
    return route.fulfill({ status: 201, json: ticket });
  });
  await page.goto(`/${search}`);
  await waitForGame(page);
  await openMap(page);
  return server;
}

const badge = (page: Page, name: string) => page.locator('#map-events').getByRole('button', { name });
const medal = (page: Page, { q, r }: Hex) => page.evaluate((name) => window.ryujin!.game.map.object.getObjectByName(name) !== undefined, `medal ${q},${r}`);

test('the events of the day show on their towers and lead to their cards', async ({ page }) => {
  await openAs(page);
  expect([await medal(page, visited), await medal(page, rained)]).toEqual([true, true]);
  await badge(page, 'Pluie d’éclats, difficulté 4').click();
  await expect(page.locator('#sheet-event')).toContainText('Pluie d’éclats, jusqu’à minuit');
  await expect(page.locator('#sheet-shards')).toHaveText(`+${rewardFor(describeCard(rained, 'rain'), false).shards}`);
  expect(rewardFor(describeCard(rained, 'rain'), false).shards).toBe(2 * rewardFor(describeCard(rained), false).shards);
  await badge(page, 'Boss errant, difficulté 6').click();
  await expect(page.locator('#sheet-event')).toContainText('Le Harponneur arrive en dernière vague');
  await expect(page.locator('#sheet-shards')).toHaveText('+60');
  await expect(page.locator('#sheet-rule')).toBeHidden();
  await expect(page.locator('#sheet-challenge')).toHaveText('reposer chaque dragon renvoyé en moins de 4 secondes');
  await page.locator('#open-squad').click();
  await expect(page.locator('#squad-event')).toContainText('Boss errant');
});

test('the boss that wanders in the marsh is the Apothecary', async ({ page }) => {
  const damp = { q: 6, r: 0 };
  expect(describeCard(damp)).toMatchObject({ biome: 'marsh', difficulty: 6, den: false });
  await openAs(page, { ...player, won: [[1, 0], [2, 0], [3, 0], [4, 0], [5, 0]], events: [{ hex: damp, event: 'wanderer' }] });
  await badge(page, 'Boss errant, difficulté 6').click();
  await expect(page.locator('#sheet-event')).toContainText('L’Apothicaire arrive en dernière vague');
  await expect(page.locator('#sheet-challenge')).toHaveText('ne jamais laisser une fiole toucher 3 dragons');
  await page.locator('#open-squad').click();
  await expect(page.locator('#squad-threat')).toContainText('au marais');
  await expect(page.locator('#squad-event')).toContainText('L’Apothicaire arrive en dernière vague');
  await page.locator('#squad-done').click();
  await startCard(page);
  expect(await page.evaluate(() => window.ryujin!.game.battle.level.waves.at(-1)!.groups.map(({ enemy }) => enemy))).toContain('apothecary');
});

test('a finger on the badge of a tower chooses that tower', async ({ page }) => {
  await openAs(page);
  const found = await page.evaluate((cell) => {
    const { map } = window.ryujin!.game;
    map.glideTo(cell, true);
    map.update(0, 0);
    const at = map.object.getObjectByName(`medal ${cell.q},${cell.r}`)!.getWorldPosition(map.camera.position.clone()).project(map.camera);
    const [x, y] = [((at.x + 1) / 2) * window.innerWidth, ((1 - at.y) / 2) * window.innerHeight];
    return [4, 20, 38].map((above) => map.hexAt(x, y - above));
  }, visited);
  expect(found).toEqual([visited, visited, visited]);
});

test('a battle keeps its event, and its gains tell why they are bigger', async ({ page }) => {
  const server = await openAs(page);
  await page.route('**/finish', (route) => {
    const outcome: Outcome = { won: true, challenge: false, event: 'wanderer', soul: false, quests: [], experience: 48, shards: 60, player: { ...player, shards: 60, events: [today[1]!], won: [...player.won, [visited.q, visited.r]] } };
    return route.fulfill({ json: outcome });
  });
  await badge(page, 'Boss errant').click();
  const battle = await startCard(page);
  expect(server.requests).toMatchObject([{ hex: visited, event: 'wanderer' }]);
  expect(await page.evaluate(() => window.ryujin!.game.battle.level.waves.at(-1)!.groups.map(({ enemy }) => enemy))).toContain('harpooner');
  await playToVictory(page, battle);
  await expect(page.locator('#gains-event')).toHaveText('Boss errant : 60 éclats');
  await expect(page.locator('#gains-shards')).toHaveText('+60');
  await page.getByRole('button', { name: 'Continuer' }).click();
  await expect(badge(page, 'Pluie d’éclats')).toBeVisible();
  await expect(badge(page, 'Boss errant')).toHaveCount(0);
  expect(await medal(page, visited)).toBe(false);
});

test('a night of spirits gives its own odds', async ({ page }) => {
  await openAs(page, { ...player, events: [{ hex: rained, event: 'spirits' }] });
  await page.route('**/finish', (route) => {
    const outcome: Outcome = { won: true, challenge: false, event: 'spirits', soul: false, quests: [], experience: 42, shards: 12, player };
    return route.fulfill({ json: outcome });
  });
  await badge(page, 'Nuit des âmes').click();
  await expect(page.locator('#sheet-event')).toContainText('Tu as 20 % de chances de gagner une âme, au lieu de 12 %.');
  await playToVictory(page, await startCard(page));
  await expect(page.locator('#gains-luck')).toHaveText('Pas d’âme cette fois (20 % de chances pendant la Nuit des âmes).');
});

test('an event that ended is told before the battle, and the card is read again', async ({ page }) => {
  const server = await openAs(page);
  await badge(page, 'Pluie d’éclats').click();
  server.isPastMidnight = true;
  server.player = { ...player, events: [{ hex: visited, event: 'training' }] };
  await page.getByRole('button', { name: 'Combattre' }).click();
  await expect(page.locator('#toast')).toHaveText('Il est minuit passé : les événements ont changé.');
  await expect(page.locator('#sheet')).toBeVisible();
  await expect(page.locator('#sheet-event')).toBeHidden();
  await expect(badge(page, 'Entraînement')).toBeVisible();
  server.isPastMidnight = false;
  await startCard(page);
  expect(server.requests.at(-1)).toMatchObject({ hex: rained, event: null });
});

test('the map changes its events by itself at midnight', async ({ page }) => {
  const server = await openAs(page, { ...player, eventsEndIn: 9000 });
  await badge(page, 'Boss errant').click();
  server.player = { ...player, events: [{ hex: rained, event: 'spirits' }] };
  await expect(badge(page, 'Nuit des âmes')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#toast')).toHaveText('Il est minuit passé : les événements ont changé.');
  await expect(page.locator('#sheet-event')).toBeHidden();
  await expect(page.locator('#map-events button')).toHaveCount(1);
  expect(await medal(page, visited)).toBe(false);
});

for (const drawing of ['page', 'worker']) {
  test(`the badge of a tower stands upright when the ${drawing} draws it`, SHARP, async ({ page }) => {
    await openAs(page, player, drawing === 'page' ? '?debug&drawing=page' : '?debug');
    expect(page.workers()).toHaveLength(drawing === 'page' ? 0 : 1);
    await expect.poll(() => page.evaluate(() => (window.ryujin!.game.map.rises?.size ?? 0) > 0), { timeout: 30_000 }).toBe(true);
    await badge(page, 'Boss errant').click();
    await expect(async () => {
      const at = await page.evaluate((cell) => {
        const map = window.ryujin!.game.map as unknown as { camera: THREE.Camera; medalSpot(hex: Hex): THREE.Vector3 };
        const spot = map.medalSpot(cell).project(map.camera);
        return { x: ((spot.x + 1) / 2) * window.innerWidth, y: ((1 - spot.y) / 2) * window.innerHeight };
      }, visited);
      const drawn = await page.screenshot({ clip: { x: at.x - 21, y: at.y - 42, width: 42, height: 42 } });
      const { upright, upsideDown } = await page.evaluate(async (data) => {
        const pixels = async (source: string, flip: number): Promise<Uint8ClampedArray> => {
          const image = Object.assign(new Image(), { src: source });
          await image.decode();
          const pen = Object.assign(document.createElement('canvas'), { width: 42, height: 42 }).getContext('2d')!;
          if (flip < 0) pen.setTransform(1, 0, 0, -1, 0, 42);
          pen.drawImage(image, 0, 0, 42, 42);
          return pen.getImageData(8, 8, 26, 26).data;
        };
        const seen = await pixels(`data:image/png;base64,${data}`, 1);
        const away = async (flip: number): Promise<number> => (await pixels('./events/wanderer.webp', flip)).reduce((sum, value, i) => sum + Math.abs(value - seen[i]!), 0);
        return { upright: await away(1), upsideDown: await away(-1) };
      }, drawn.toString('base64'));
      expect(upright * 2).toBeLessThan(upsideDown);
    }).toPass({ timeout: 45_000 });
  });
}
