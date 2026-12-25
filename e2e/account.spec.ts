import { expect, test } from '@playwright/test';
import { createGame, openMap, winCard } from './explorer.ts';

test('a victory is rewarded and the game follows its player to another phone', async ({ page, browser }, { retry }) => {
  const name = `Kévin ${retry}`;
  const code = await createGame(page, name);
  await expect(page).not.toHaveURL(/invitation/);
  await expect(page.locator('#player-experience')).toHaveText('0 sur 100 d’expérience');
  await openMap(page);
  await winCard(page);
  await expect(page.locator('#gains-experience')).toHaveText('+33');
  await expect(page.locator('#gains-shards')).toHaveText('+12');
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByRole('button', { name: 'Accueil' }).click();
  await expect(page.locator('#player-experience')).toHaveText('33 sur 100 d’expérience');

  await page.close();

  const otherPhone = await browser.newContext();
  const other = await otherPhone.newPage();
  await other.goto('/');
  await other.getByRole('button', { name: 'Retrouver ma partie' }).click();
  await other.getByLabel('Code de récupération').fill(code);
  await other.getByRole('button', { name: 'Retrouver ma partie' }).click();
  await expect(other.locator('#player-name')).toHaveText(name);
  await expect(other.locator('#player-experience')).toHaveText('33 sur 100 d’expérience');
  await expect(other.locator('#player-shards')).toHaveText('12');
  await other.reload();
  await expect(other.locator('#player-name')).toHaveText(name);
  await otherPhone.close();
});

test('a victory survives a network cut', async ({ page, context }, { retry }) => {
  await createGame(page, `Tunnel ${retry}`);
  await openMap(page);
  await page.route('**/finish', (route) => route.abort());
  await winCard(page);
  await expect(page.locator('#gains-text')).toContainText('Pas de réseau');
  await page.unroute('**/finish');
  await context.setOffline(true);
  await context.setOffline(false);
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByRole('button', { name: 'Accueil' }).click();
  await expect(page.locator('#player-shards')).toHaveText('12');
  await page.reload();
  await expect(page.locator('#player-shards')).toHaveText('12');
});

test('the game reconnects by itself when the server answers again', async ({ page }) => {
  await page.route('**/api/me', (route) => route.abort());
  await page.goto('/');
  await expect(page.getByText('Le serveur ne répond pas. Tu peux jouer')).toBeVisible();
  await page.unroute('**/api/me');
  await expect(page.getByRole('button', { name: 'Créer ma partie' })).toBeVisible({ timeout: 30_000 });
});

test('a slow answer does not sign out a player who has just joined', async ({ page }, { retry }) => {
  let release = () => {};
  const joined = new Promise<void>((resolve) => { release = resolve; });
  await page.addInitScript(() => { AbortSignal.timeout = () => new AbortController().signal; });
  await page.route('**/api/me', async (route) => {
    const answer = await route.fetch();
    await joined;
    await route.fulfill({ response: answer });
  });
  await createGame(page, `Rapide ${retry}`);
  const late = page.waitForResponse('**/api/me');
  release();
  await late;
  await page.waitForTimeout(500);
  await expect(page.getByRole('button', { name: 'Mon compte' })).toBeVisible();
});

test('a wrong invitation is explained and an erased game is gone', async ({ page }, { retry }) => {
  await page.goto('/?debug&drawing=page');
  await page.getByRole('button', { name: 'Créer ma partie' }).click();
  await page.getByLabel('Pseudo').fill('Intrus');
  await page.getByLabel('Code d’invitation').fill('au-hasard');
  await page.locator('#join-form button').click();
  await expect(page.locator('#join-error')).toHaveText('Ce code d’invitation n’est pas le bon.');
  const code = await createGame(page, `Passager ${retry}`);
  await page.getByRole('button', { name: 'Mon compte' }).click();
  await page.getByRole('button', { name: 'Supprimer mon compte' }).click();
  await page.getByRole('button', { name: 'Confirmer : tout effacer' }).click();
  await page.getByRole('button', { name: 'Retrouver ma partie' }).click();
  await page.getByLabel('Code de récupération').fill(code);
  await page.locator('#recover-form button').click();
  await expect(page.locator('#recover-error')).toContainText('ne correspond à aucune partie');
});
