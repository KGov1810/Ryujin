import { expect, test } from '@playwright/test';
import { dragons, teamSize } from '@ryujin/sim';
import type { Player, Summoning } from '@ryujin/server/protocol';
import { ask, createGame, openMap, saveShards, waitForGame, winCard } from './explorer.ts';

test('shards earned on the maps summon, fuse and win with a new dragon', async ({ page }, { retry }) => {
  await createGame(page, `Aiko ${retry}`);
  const rich = await saveShards(page, 100);
  await page.reload();
  await waitForGame(page);
  await expect(page.locator('#player-shards')).toHaveText(String(rich.shards));

  await page.getByRole('button', { name: 'Invoquer', exact: true }).click();
  const answer = page.waitForResponse((response) => response.url().endsWith('/api/summons') && response.request().method() === 'POST');
  await page.locator('#summon-one').click();
  const { draws } = (await (await answer).json()) as Summoning;
  const ceremony = page.getByRole('dialog', { name: 'Invocation' });
  await expect(ceremony).toContainText(dragons[draws[0]!.dragon].name, { timeout: 30_000 });
  await ceremony.getByRole('button', { name: 'Continuer' }).click();
  await expect(page.locator('#summon-shards')).toHaveText(String(rich.shards - 100));
  await expect(page.locator('#tally-note')).toHaveText('1 dragon invoqué');

  let player = await ask<Player>(page, 'me');
  const recruit = () => player.dragons.find(({ id }) => !rich.dragons.some((known) => known.id === id));
  const double = () => player.dragons.find(({ spares }) => spares > 0);
  while (!recruit() || !double()) {
    await saveShards(page, 100);
    player = (await ask<Summoning>(page, 'summons', { id: crypto.randomUUID(), count: 1 })).player;
  }

  await page.reload();
  await waitForGame(page);
  await page.getByRole('button', { name: 'Collection' }).click();
  await expect(page.locator('#gallery-count')).toContainText(String(player.dragons.length));
  const { id: fused, fusions } = double()!;
  await page.locator('#gallery').getByRole('button', { name: new RegExp(`^${dragons[fused].name}`) }).click();
  await page.locator('#dossier').getByRole('button', { name: /fusionner/i }).click();
  await expect.poll(async () => (await ask<Player>(page, 'me')).dragons.find(({ id }) => id === fused)!.fusions).toBe(fusions + 1);

  await page.reload();
  await waitForGame(page);
  await openMap(page);
  await page.locator('#open-squad').click();
  const { name } = dragons[recruit()!.id];
  const crew = page.locator('#squad-dragons');
  if (player.team.length === teamSize(player.rank)) await crew.getByRole('button', { name: /^Shizuku/ }).click();
  await crew.getByRole('button', { name: new RegExp(`^${name}`) }).click();
  await expect(crew.getByRole('button', { name: new RegExp(`^${name}`) })).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#squad-done').click();
  await winCard(page);
  await expect(page.locator('#gains-shards')).toHaveText('+12');
  const { team } = await ask<Player>(page, 'me');
  expect(team).toContain(recruit()!.id);

  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByRole('button', { name: 'Accueil' }).click();
  await page.getByRole('button', { name: 'Mon compte' }).click();
  await page.getByRole('button', { name: 'Supprimer mon compte' }).click();
  await page.getByRole('button', { name: 'Confirmer : tout effacer' }).click();
  await expect(page.getByRole('button', { name: 'Créer ma partie' })).toBeVisible();
});
