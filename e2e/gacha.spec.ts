import type { Page } from '@playwright/test';
import { dragons, recycledShards, rewardFor, souls } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import type { Opening, Player, Summoning } from '@ryujin/server/protocol';
import { ask, createGame, isReliable, openCard, openMap, openTab, saveShards, waitForGame, winCard } from './explorer.ts';
import { expect, test } from './test.ts';

async function leaveMap(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByRole('button', { name: 'Accueil' }).click();
}

async function eraseGame(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Mon compte' }).click();
  await page.getByRole('button', { name: 'Supprimer mon compte' }).click();
  await page.getByRole('button', { name: 'Confirmer : tout effacer' }).click();
  await expect(page.getByRole('button', { name: 'Créer ma partie' })).toBeVisible();
}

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
  await expect(page.locator('#tally-note')).toHaveText('4 dragons invoqués');

  let player = await ask<Player>(page, 'me');
  const recruits = () => player.dragons.map(({ id }) => id).filter((id) => !rich.dragons.some((known) => known.id === id));
  const swap = () => recruits().flatMap((recruit) => player.team.map((leaving) => ({ recruit, leaving }))).find(({ recruit, leaving }) => isReliable([...player.team.filter((id) => id !== leaving), recruit]));
  const double = () => player.dragons.find(({ spares }) => spares > 0);
  while (!swap() || !double()) {
    await saveShards(page, 100);
    player = (await ask<Summoning>(page, 'summons', { id: crypto.randomUUID(), count: 1 })).player;
  }

  await page.reload();
  await waitForGame(page);
  await page.getByRole('button', { name: 'Collection' }).click();
  await expect(page.locator('#gallery-count')).toContainText(String(player.dragons.length));
  const { id: fused, fusions } = double()!;
  await openTab(page, `gallery/${dragons[fused].rarity}`);
  await page.locator('#gallery').getByRole('button', { name: new RegExp(`^${dragons[fused].name}`) }).click();
  await page.locator('#dossier').getByRole('button', { name: /fusionner/i }).click();
  await expect.poll(async () => (await ask<Player>(page, 'me')).dragons.find(({ id }) => id === fused)!.fusions).toBe(fusions + 1);

  await page.reload();
  await waitForGame(page);
  await openMap(page);
  await openCard(page);
  await page.locator('#open-squad').click();
  const { recruit, leaving } = swap()!;
  const crew = page.locator('#squad-dragons');
  const tileOf = (id: DragonId) => crew.getByRole('button', { name: new RegExp(`^${dragons[id].name}`) });
  await tileOf(leaving).click();
  await tileOf(recruit).click();
  await expect(tileOf(recruit)).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#squad-done').click();
  const card = await winCard(page);
  await expect(page.locator('#gains-shards')).toHaveText(`+${rewardFor(card, false).shards}`);
  const { team } = await ask<Player>(page, 'me');
  expect(team).toContain(recruit);
  expect(team).not.toContain(leaving);

  await leaveMap(page);
  await eraseGame(page);
});

test('the offered soul is opened, worn, wins a card and is recycled', async ({ page }, { retry }) => {
  await createGame(page, `Sora ${retry}`);
  const [wearer] = (await ask<Player>(page, 'me')).team;
  const sheetOf = () => page.locator('#gallery').getByRole('button', { name: new RegExp(`^${dragons[wearer!].name}`) });
  await page.getByRole('button', { name: 'Mes âmes, 1 à ouvrir' }).click();
  const answer = page.waitForResponse('**/api/souls/open');
  await page.locator('#hoard-one').click();
  const { souls: opened } = (await (await answer).json()) as Opening;
  const { name, rarity } = souls[opened[0]!.soul];
  const hatching = page.getByRole('dialog', { name: 'Ouverture' });
  await expect(hatching).toContainText(name, { timeout: 30_000 });
  await hatching.getByRole('button', { name: 'Continuer' }).click();
  await expect(page.locator('#hoard-sealed')).toHaveText('0');
  await openTab(page, 'hoard/owned');
  await expect(page.locator('.lot:visible')).toContainText(name);

  await page.getByRole('button', { name: 'Accueil' }).click();
  await page.getByRole('button', { name: 'Collection' }).click();
  await sheetOf().click();
  await page.getByRole('button', { name: 'Aucune âme. Choisir' }).click();
  await page.locator('#soul-picker').getByRole('button', { name: new RegExp(`^${name}`) }).click();
  await expect(page.getByRole('button', { name: `${name}. Changer` })).toBeVisible();
  expect((await ask<Player>(page, 'me')).souls).toEqual([{ ...opened[0]!, dragon: wearer }]);

  await page.getByRole('button', { name: 'Retour à la collection' }).click();
  await page.locator('#gallery').getByRole('button', { name: 'Accueil' }).click();
  await openMap(page);
  const card = await winCard(page);
  await expect(page.locator('#gains-shards')).toHaveText(`+${rewardFor(card, false).shards}`);
  await expect(page.locator(`[data-dragon=${wearer}] .soul-badge`)).toHaveAttribute('data-soul', opened[0]!.soul);
  await leaveMap(page);

  const { shards } = await ask<Player>(page, 'me');
  await page.getByRole('button', { name: 'Collection' }).click();
  await sheetOf().click();
  await page.getByRole('button', { name: `${name}. Changer` }).click();
  await page.locator('#soul-none').click();
  await expect(page.getByRole('button', { name: 'Aucune âme. Choisir' })).toBeVisible();
  await page.getByRole('button', { name: 'Retour à la collection' }).click();
  await page.locator('#gallery').getByRole('button', { name: 'Accueil' }).click();
  await page.getByRole('button', { name: /^Mes âmes/ }).click();
  await openTab(page, 'hoard/owned');
  await page.locator('.lot:visible').click();
  await page.getByRole('button', { name: /^Recycler/ }).click();
  await page.getByRole('button', { name: /^Confirmer/ }).click();
  await expect(page.locator('#hoard-empty')).toBeVisible();
  expect(await ask<Player>(page, 'me')).toMatchObject({ shards: shards + recycledShards[rarity], souls: [] });
  await page.getByRole('button', { name: 'Accueil' }).click();
  await eraseGame(page);
});
