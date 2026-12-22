import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { Ticket } from '@ryujin/server/protocol';
import { describeCard, levelOf, recordPlan, skilled } from '@ryujin/sim';
import type { Card, Hex, Recording } from '@ryujin/sim';
import { INVITATION } from './invitation.ts';

export async function createGame(page: Page, name: string): Promise<string> {
  await page.goto(`/?debug#invitation=${INVITATION}`);
  await expect(page.getByLabel('Code d’invitation')).toHaveValue(INVITATION);
  await page.getByLabel('Pseudo').fill(name);
  await page.getByRole('button', { name: 'Créer ma partie' }).click();
  await expect(page.locator('#code-value')).toHaveText(/^[0-9A-Z]{4}(-[0-9A-Z]{4}){3}$/);
  const code = (await page.locator('#code-value').textContent())!;
  await page.getByRole('button', { name: 'C’est noté' }).click();
  await expect(page.locator('#player-name')).toHaveText(name);
  return code;
}

export async function waitForGame(page: Page): Promise<void> {
  await page.waitForFunction(() => !document.body.classList.contains('is-loading'));
}

export async function openMap(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Jouer', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Combattre' })).toBeVisible();
}

export async function startCard(page: Page, button = 'Combattre'): Promise<{ ticket: Ticket; card: Card }> {
  const answer = page.waitForResponse('**/api/battles');
  await page.getByRole('button', { name: button }).click();
  const ticket = (await (await answer).json()) as Ticket;
  await expect(page.locator('#toast')).toContainText('Glisse un dragon');
  return { ticket, card: describeCard(ticket.hex) };
}

function winningRecording(card: Card, { seed, ranks }: Ticket): Recording {
  const level = levelOf(card);
  for (let attempt = 1; attempt <= 200; attempt++) {
    const { battle, recording } = recordPlan(level, seed, skilled(level, attempt), { powers: true, ranks });
    if (battle.status === 'won') return recording;
  }
  throw new Error(`No victory found on ${level.id}`);
}

export async function winCard(page: Page): Promise<Card> {
  const { ticket, card } = await startCard(page);
  await page.evaluate((recording) => {
    const { game } = window.ryujin!;
    for (const { tick, command } of recording) {
      game.skip(tick - game.battle.tick);
      if (command.type === 'place') game.place(command.dragon, command.hex);
      if (command.type === 'power') game.unleash(command.dragon);
    }
    while (game.battle.status === 'running') game.skip(20);
  }, winningRecording(card, ticket));
  await expect(page.locator('#result-title')).toHaveText('Victoire');
  return card;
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
