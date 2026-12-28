import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { FusionRequest, JoinRequest, LessonRequest, Outcome, Player, StartRequest, Summoning, SummonRequest, Ticket, TipRequest, Welcome } from '@ryujin/server/protocol';
import { DAILY_SHARDS, describeCard, hexDistance, isReachable, levelOf, neighbors, recordPlan, RULES, sameHex, sameRank, SANCTUARY, skilled, spiral, teamOf, tipIds } from '@ryujin/sim';
import type { Card, DragonId, Hex, Recording } from '@ryujin/sim';
import { INVITATION } from './invitation.ts';

type Request = JoinRequest | StartRequest | SummonRequest | FusionRequest | LessonRequest | TipRequest | { rules: string; recording: Recording };

const EASY_ATTEMPTS = 3;
const MOST_TICKETS = 6;

export async function ask<T>(page: Page, path: string, data?: Request): Promise<T> {
  const url = new URL(`/api/${path}`, page.url());
  const response = await (data ? page.request.post(url.href, { data, headers: { origin: url.origin } }) : page.request.get(url.href));
  expect(response.ok(), `${path}: ${response.status()}`).toBe(true);
  return (await response.json()) as T;
}

export async function joinGame(page: Page, name: string): Promise<string> {
  await page.goto(`/?debug&drawing=page#invitation=${INVITATION}`);
  await expect(page.getByLabel('Code d’invitation')).toHaveValue(INVITATION);
  await page.getByLabel('Pseudo').fill(name);
  await page.getByRole('button', { name: 'Créer ma partie' }).click();
  await expect(page.locator('#code-value')).toHaveText(/^[0-9A-Z]{4}(-[0-9A-Z]{4}){3}$/);
  const code = (await page.locator('#code-value').textContent())!;
  await page.getByRole('button', { name: 'C’est noté' }).click();
  return code;
}

async function finishLessons(page: Page): Promise<DragonId[]> {
  for (const step of [0, 1] as const) await ask<Summoning>(page, 'lesson', { step });
  return (await ask<Summoning>(page, 'lesson', { step: 2 })).player.team;
}

export const isReliable = (team: DragonId[]): boolean => neighbors(SANCTUARY).every((hex, seed) => findVictory(describeCard(hex), { seed: seed + 1, ranks: sameRank(team, 1), fusions: {}, souls: {} }, EASY_ATTEMPTS) !== null);

export async function createGame(page: Page, name: string): Promise<string> {
  let code = await joinGame(page, name);
  await expect(page.locator('#lesson-title')).toHaveText('Bienvenue');
  while (!isReliable(await finishLessons(page))) {
    await leaveGame(page);
    code = (await ask<Welcome>(page, 'join', { id: crypto.randomUUID(), invite: INVITATION, name })).recovery;
  }
  for (const tip of tipIds) await ask<Player>(page, 'tips', { tip });
  await page.reload();
  await expect(page.locator('#player-name')).toHaveText(name);
  return code;
}

export async function leaveGame(page: Page): Promise<void> {
  const url = new URL('/api/me', page.url());
  expect((await page.request.delete(url.href, { headers: { origin: url.origin } })).status()).toBe(204);
}

export async function waitForGame(page: Page): Promise<void> {
  await page.waitForFunction(() => !document.body.classList.contains('is-loading'));
}

export async function openMap(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Jouer', exact: true }).click();
  await expect(page.locator('#map-top')).toBeVisible();
}

export async function openCard(page: Page): Promise<void> {
  const fight = page.getByRole('button', { name: 'Combattre' });
  if (await fight.isVisible()) return;
  const { next, places } = await page.evaluate(() => {
    const { atlas, game } = window.ryujin!;
    return { next: atlas['next'], places: game.map.openPlaces().filter((hex) => game.map.cardAt(hex).event === null) };
  });
  const [hex] = places.sort((one, other) => hexDistance(one, next) - hexDistance(other, next));
  await tapPlace(page, hex!);
  await expect(fight).toBeVisible();
}

export async function startCard(page: Page, button = 'Combattre'): Promise<{ ticket: Ticket; card: Card }> {
  if (button === 'Combattre') await openCard(page);
  const answer = page.waitForResponse('**/api/battles');
  await page.getByRole('button', { name: button }).click();
  const ticket = (await (await answer).json()) as Ticket;
  await expect(page.locator('#toast')).toContainText('Glisse un dragon');
  return { ticket, card: describeCard(ticket.hex, ticket.event) };
}

function findVictory(card: Card, { seed, ranks, fusions, souls }: Omit<Ticket, 'id' | 'hex' | 'event'>, attempts = 200): Recording | null {
  const level = levelOf(card);
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const { battle, recording } = recordPlan(level, seed, skilled(level, attempt, teamOf(ranks)), { powers: true, ranks, fusions, souls });
    if (battle.status === 'won') return recording;
  }
  return null;
}

function winningRecording(card: Card, ticket: Ticket): Recording {
  const recording = findVictory(card, ticket);
  if (!recording) throw new Error(`No victory found at ${JSON.stringify(card.hex)} with ${teamOf(ticket.ranks).join(', ')}`);
  return recording;
}

export async function playToVictory(page: Page, { ticket, card }: { ticket: Ticket; card: Card }): Promise<void> {
  await page.evaluate((recording) => {
    const { game } = window.ryujin!;
    for (const { tick, command } of recording) {
      game.skip(tick - game.battle.tick);
      if (command.type === 'place') game.place(command.dragon, command.hex);
      if (command.type === 'power') game.unleash(command.dragon);
      if (command.type === 'free') game.freeDragon(command.dragon);
    }
    while (game.battle.status === 'running') game.skip(20);
  }, winningRecording(card, ticket));
}

async function startWinnable(page: Page, ticketsLeft = MOST_TICKETS): Promise<{ ticket: Ticket; card: Card }> {
  const started = await startCard(page);
  if (ticketsLeft === 0 || findVictory(started.card, started.ticket)) return started;
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Quitter le niveau' }).click();
  return startWinnable(page, ticketsLeft - 1);
}

export async function winCard(page: Page): Promise<Card> {
  const started = await startWinnable(page);
  await playToVictory(page, started);
  await expect(page.locator('#result-title')).toHaveText('Victoire');
  return started.card;
}

function nearestHex({ won, events }: Player): Hex {
  const isWon = (hex: Hex): boolean => won.some(([q, r]) => q === hex.q && r === hex.r);
  for (let place = 0; ; place++) if (isReachable(spiral(place), isWon) && !events.some(({ hex }) => sameHex(hex, spiral(place)))) return spiral(place);
}

async function askWinnable(page: Page, player: Player, ticketsLeft = MOST_TICKETS): Promise<Ticket> {
  const ticket = await ask<Ticket>(page, 'battles', { rules: RULES, hex: nearestHex(player), event: null, team: player.team });
  return ticketsLeft === 0 || findVictory(describeCard(ticket.hex), ticket) ? ticket : askWinnable(page, player, ticketsLeft - 1);
}

export async function winAlone(page: Page, player: Player): Promise<Player> {
  const ticket = await askWinnable(page, player);
  const outcome = await ask<Outcome>(page, `battles/${ticket.id}/finish`, { rules: RULES, recording: winningRecording(describeCard(ticket.hex), ticket) });
  expect(outcome.won).toBe(true);
  return outcome.player;
}

export async function savedShards(page: Page, fromCards: number): Promise<string> {
  const { shards } = await ask<Player>(page, 'me');
  expect((shards - fromCards) % DAILY_SHARDS).toBe(0);
  return String(shards);
}

export async function saveShards(page: Page, amount: number): Promise<Player> {
  let player = await ask<Player>(page, 'me');
  while (player.shards < amount) player = await winAlone(page, player);
  return player;
}

export async function tapPlace(page: Page, hex: Hex): Promise<void> {
  const at = await page.evaluate(async (cell) => {
    for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame);
    const { map } = window.ryujin!.game;
    map.glideTo(cell, true);
    map.update(0, 0);
    return map.screenOf(cell);
  }, hex);
  await page.locator('#scene').click({ position: at });
}
