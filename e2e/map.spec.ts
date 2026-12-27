import { neighbors, SANCTUARY } from '@ryujin/sim';
import { createGame, openCard, openMap, savedShards, startCard, tapPlace, winCard } from './explorer.ts';
import { expect, test } from './test.ts';

test('a won map opens its neighbors and cannot be played again', async ({ page }, { retry }) => {
  await createGame(page, `Carte ${retry}`);
  await openMap(page);
  await openCard(page);
  await expect(page.locator('#sheet-level')).toContainText('Difficulté 1');
  const { hex } = await winCard(page);
  await page.getByRole('button', { name: 'Continuer' }).click();
  await tapPlace(page, hex);
  await expect(page.locator('#sheet-title')).toHaveText('Carte gagnée');
  await expect(page.getByRole('button', { name: 'Combattre' })).toBeHidden();
  await tapPlace(page, { q: hex.q * 2, r: hex.r * 2 });
  await expect(page.locator('#sheet-level')).toContainText('Difficulté 2');
  await tapPlace(page, { q: hex.q * 3, r: hex.r * 3 });
  await expect(page.locator('#sheet-title')).toHaveText('Terre inconnue');
  await page.reload();
  await openMap(page);
  await tapPlace(page, hex);
  await expect(page.locator('#sheet-title')).toHaveText('Carte gagnée');
});

test('the terrain changes from one won map to the next', async ({ page }, { retry }) => {
  await createGame(page, `Marche ${retry}`);
  await openMap(page);
  const terrains: number[] = [];
  for (let i = 1; i <= 3; i++) {
    terrains.push((await winCard(page)).terrain);
    expect(terrains.at(-1)).not.toBe(terrains.at(-2));
    await expect(page.locator('#gains')).toHaveAttribute('data-state', 'ready');
    await expect(page.locator('#gains-shards')).toHaveText('+12');
    await page.getByRole('button', { name: 'Continuer' }).click();
    await expect(page.locator('#map-shards')).toHaveText(await savedShards(page, 12 * i));
  }
});

test('a lost map can be tried again', async ({ page }, { retry }) => {
  await createGame(page, `Revanche ${retry}`);
  await openMap(page);
  const { card } = await startCard(page);
  await page.evaluate(() => window.ryujin!.game.skip(20_000));
  await expect(page.locator('#result-title')).toHaveText('Défaite');
  const again = await startCard(page, 'Réessayer');
  expect(again.card).toEqual(card);
  await page.locator('#pause').click();
  await page.getByRole('button', { name: 'Quitter le niveau' }).click();
  await expect(page.locator('#map-top')).toBeVisible();
  await expect(page.locator('#sheet')).toBeHidden();
});

test('the next wave can be called early', async ({ page }, { retry }) => {
  await createGame(page, `Vite ${retry}`);
  await openMap(page);
  await startCard(page);
  await page.evaluate(() => {
    const { game } = window.ryujin!;
    game.skip(1);
    while (document.querySelector<HTMLButtonElement>('#wave')!.disabled) game.skip(1);
    document.body.classList.remove('is-waiting');
    game.paused = false;
  });
  await page.getByRole('button', { name: 'Lancer la vague 2' }).click();
  await expect.poll(() => page.evaluate(() => window.ryujin!.game.battle.stats.calls)).toBe(1);
  await expect.poll(() => page.evaluate(() => window.ryujin!.game.battle.wave)).toBe(2);
});

test('the sanctuary shows six maps to a new player', async ({ page }, { retry }) => {
  await createGame(page, `Départ ${retry}`);
  await openMap(page);
  for (const hex of neighbors(SANCTUARY)) {
    await tapPlace(page, hex);
    await expect(page.locator('#sheet-level')).toContainText('Difficulté 1');
  }
  await tapPlace(page, SANCTUARY);
  await expect(page.locator('#sheet-title')).toHaveText('Ton sanctuaire');
});
