import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { careful, forestEdge } from '@ryujin/sim';
import { INVITATION } from './invitation.ts';

async function createGame(page: Page, name: string): Promise<string> {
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

async function winBattle(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Jouer', exact: true }).click();
  await expect(page.locator('#toast')).toContainText('Glisse un dragon');
  await page.evaluate((plan) => {
    const { game } = window.ryujin!;
    const waiting = [...plan];
    while (game.battle.status === 'running') {
      const next = waiting[0];
      if (next && game.place(next.dragon, next.hex) === 'ok') waiting.shift();
      if (!next && game.battle.enemies.length >= 5) for (const { id } of [...game.battle.dragons]) game.unleash(id);
      game.skip(1);
    }
  }, careful(forestEdge, 1));
  await expect(page.locator('#result-title')).toHaveText('Victoire');
}

test('a victory is rewarded and the game follows its player to another phone', async ({ page, browser }) => {
  const code = await createGame(page, 'Kévin');
  await expect(page).not.toHaveURL(/invitation/);
  await expect(page.locator('#player-experience')).toHaveText('0 sur 100 d’expérience');
  await winBattle(page);
  await expect(page.locator('#gains-experience')).toHaveText('+33');
  await expect(page.locator('#gains-shards')).toHaveText('+12');
  await page.getByRole('button', { name: 'Accueil' }).click();
  await expect(page.locator('#player-experience')).toHaveText('33 sur 100 d’expérience');

  const otherPhone = await browser.newContext();
  const other = await otherPhone.newPage();
  await other.goto('/');
  await other.getByRole('button', { name: 'Retrouver ma partie' }).click();
  await other.getByLabel('Code de récupération').fill(code);
  await other.getByRole('button', { name: 'Retrouver ma partie' }).click();
  await expect(other.locator('#player-name')).toHaveText('Kévin');
  await expect(other.locator('#player-experience')).toHaveText('33 sur 100 d’expérience');
  await expect(other.locator('#player-shards')).toHaveText('12');
  await other.reload();
  await expect(other.locator('#player-name')).toHaveText('Kévin');
  await otherPhone.close();
});

test('a victory survives a network cut', async ({ page, context }) => {
  await createGame(page, 'Tunnel');
  await page.getByRole('button', { name: 'Jouer', exact: true }).waitFor();
  await page.route('**/finish', (route) => route.abort());
  await winBattle(page);
  await expect(page.locator('#gains-text')).toContainText('Pas de réseau');
  await page.unroute('**/finish');
  await context.setOffline(true);
  await context.setOffline(false);
  await page.getByRole('button', { name: 'Accueil' }).click();
  await expect(page.locator('#player-shards')).toHaveText('12');
  await page.reload();
  await expect(page.locator('#player-shards')).toHaveText('12');
});

test('a wrong invitation is explained and an erased game is gone', async ({ page }) => {
  await page.goto('/?debug');
  await page.getByRole('button', { name: 'Créer ma partie' }).click();
  await page.getByLabel('Pseudo').fill('Intrus');
  await page.getByLabel('Code d’invitation').fill('au-hasard');
  await page.locator('#join-form button').click();
  await expect(page.locator('#join-error')).toHaveText('Ce code d’invitation n’est pas le bon.');
  const code = await createGame(page, 'Passager');
  await page.getByRole('button', { name: 'Mon compte' }).click();
  await page.getByRole('button', { name: 'Supprimer mon compte' }).click();
  await page.getByRole('button', { name: 'Confirmer : tout effacer' }).click();
  await page.getByRole('button', { name: 'Retrouver ma partie' }).click();
  await page.getByLabel('Code de récupération').fill(code);
  await page.locator('#recover-form button').click();
  await expect(page.locator('#recover-error')).toContainText('ne correspond à aucune partie');
});
