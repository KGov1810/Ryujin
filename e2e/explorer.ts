import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { FusionRequest, Outcome, Player, StartRequest, SummonRequest, Ticket } from '@ryujin/server/protocol';
import { describeCard, isReachable, levelOf, recordPlan, RULES, sameHex, skilled, spiral, teamOf } from '@ryujin/sim';
import type { Card, Hex, Recording } from '@ryujin/sim';
import { INVITATION } from './invitation.ts';

type Request = StartRequest | SummonRequest | FusionRequest | { rules: string; recording: Recording };

export async function ask<T>(page: Page, path: string, data?: Request): Promise<T> {
  const url = new URL(`/api/${path}`, page.url());
  const response = await (data ? page.request.post(url.href, { data, headers: { origin: url.origin } }) : page.request.get(url.href));
  expect(response.ok(), `${path}: ${response.status()}`).toBe(true);
  return (await response.json()) as T;
}

export async function createGame(page: Page, name: string): Promise<string> {
  await page.goto(`/?debug&drawing=page#invitation=${INVITATION}`);
  await expect(page.getByLabel('Code d’invitation')).toHaveValue(INVITATION);
  await page.getByLabel('Pseudo').fill(name);
  await page.getByRole('button', { name: 'Créer ma partie' }).click();
  await expect(page.locator('#code-value')).toHaveText(/^[0-9A-Z]{4}(-[0-9A-Z]{4}){3}$/);
  const code = (await page.locator('#code-value').textContent())!;
  await page.getByRole('button', { name: 'C’est noté' }).click();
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

const placeInSight = (page: Page): Promise<{ hex: Hex; x: number; y: number }> =>
  page.evaluate(() => {
    const { map } = window.ryujin!.game;
    const middle = { x: window.innerWidth / 2, y: window.innerHeight / 2 + 55 };
    const away = ({ x, y }: { x: number; y: number }): number => Math.hypot(x - middle.x, y - middle.y);
    return map.openPlaces().filter((hex) => map.cardAt(hex).event === null).map((hex) => ({ hex, ...map.screenOf(hex) })).sort((a, b) => away(a) - away(b))[0]!;
  });

export async function openCard(page: Page): Promise<void> {
  const fight = page.getByRole('button', { name: 'Combattre' });
  if (await fight.isVisible()) return;
  let seen = await placeInSight(page);
  await expect.poll(async () => {
    const before = seen;
    await page.waitForTimeout(200);
    seen = await placeInSight(page);
    return Math.hypot(seen.x - before.x, seen.y - before.y);
  }).toBeLessThan(0.5);
  await page.locator('#scene').click({ position: seen });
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

function winningRecording(card: Card, { seed, ranks, fusions, souls }: Ticket): Recording {
  const level = levelOf(card);
  for (let attempt = 1; attempt <= 200; attempt++) {
    const { battle, recording } = recordPlan(level, seed, skilled(level, attempt, teamOf(ranks)), { powers: true, ranks, fusions, souls });
    if (battle.status === 'won') return recording;
  }
  throw new Error(`No victory found on ${level.id}`);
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

export async function winCard(page: Page): Promise<Card> {
  const started = await startCard(page);
  await playToVictory(page, started);
  await expect(page.locator('#result-title')).toHaveText('Victoire');
  return started.card;
}

function nearestHex({ won, events }: Player): Hex {
  const isWon = (hex: Hex): boolean => won.some(([q, r]) => q === hex.q && r === hex.r);
  for (let place = 0; ; place++) if (isReachable(spiral(place), isWon) && !events.some(({ hex }) => sameHex(hex, spiral(place)))) return spiral(place);
}

export async function winAlone(page: Page, player: Player): Promise<Player> {
  const ticket = await ask<Ticket>(page, 'battles', { rules: RULES, hex: nearestHex(player), event: null, team: player.team });
  const outcome = await ask<Outcome>(page, `battles/${ticket.id}/finish`, { rules: RULES, recording: winningRecording(describeCard(ticket.hex), ticket) });
  expect(outcome.won).toBe(true);
  return outcome.player;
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
