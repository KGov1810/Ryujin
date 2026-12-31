import { createGame, joinGame, leaveGame, openMap, savedShards, winCard } from './explorer.ts';
import { INVITATION } from './invitation.ts';
import { expect, test } from './test.ts';

test('a victory is rewarded and the game follows its player to another phone', async ({ page, browser }, { retry }) => {
  const name = `Kévin ${retry}`;
  const code = await createGame(page, name);
  await expect(page).not.toHaveURL(/invitation/);
  await expect(page.locator('#player-experience')).toHaveText('0 sur 100 d’expérience');
  await openMap(page);
  await winCard(page);
  await expect(page.locator('#gains-experience')).toHaveText(/^\+(33|41)$/);
  const progress = `${(await page.locator('#gains-experience').textContent())!.slice(1)} sur 100 d’expérience`;
  await expect(page.locator('#gains-shards')).toHaveText('+12');
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByRole('button', { name: 'Accueil' }).click();
  await expect(page.locator('#player-experience')).toHaveText(progress);
  const shards = await savedShards(page, 12);

  await page.close();

  const otherPhone = await browser.newContext();
  const other = await otherPhone.newPage();
  await other.goto('/');
  await other.getByRole('button', { name: 'Retrouver ma partie' }).click();
  await other.getByLabel('Code de récupération').fill(code);
  await other.getByRole('button', { name: 'Retrouver ma partie' }).click();
  await expect(other.locator('#player-name')).toHaveText(name);
  await expect(other.locator('#player-experience')).toHaveText(progress);
  await expect(other.locator('#player-shards')).toHaveText(shards);
  await other.reload();
  await expect(other.locator('#player-name')).toHaveText(name);
  await otherPhone.close();
});

test('a victory survives a network cut and is counted by itself', async ({ page }, { retry }) => {
  await createGame(page, `Tunnel ${retry}`);
  await openMap(page);
  await page.route('**/finish', (route) => route.abort());
  await winCard(page);
  await expect(page.locator('#gains-text')).toContainText('Pas de réseau');
  await page.unroute('**/finish');
  await expect(page.locator('#gains-shards')).toHaveText('+12');
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByRole('button', { name: 'Accueil' }).click();
  const shards = await savedShards(page, 12);
  await expect(page.locator('#player-shards')).toHaveText(shards);
  await page.reload();
  await expect(page.locator('#player-shards')).toHaveText(shards);
});

test('a new recovery code closes the game on the other phones', async ({ page, browser }, { retry }) => {
  const code = await createGame(page, `Perdu ${retry}`);
  const { origin } = new URL(page.url());
  const thief = await browser.newContext();
  const readGame = async (): Promise<number> => (await thief.request.get(`${origin}/api/me`)).status();
  expect((await thief.request.post(`${origin}/api/recover`, { data: { code }, headers: { origin } })).status()).toBe(200);
  expect(await readGame()).toBe(200);
  await page.getByRole('button', { name: 'Mon compte' }).click();
  await expect(page.locator('#account')).toContainText('remplace l’ancien, aussi sur tes autres téléphones');
  await page.route('**/recovery-code', (route) => route.abort());
  await page.getByRole('button', { name: 'Nouveau code' }).click();
  await expect(page.locator('#account-error')).toContainText('Ton ancien code ne marche peut-être plus');
  await page.unroute('**/recovery-code');
  let asked = 0;
  await page.route('**/recovery-code', async (route) => {
    asked += 1;
    await new Promise((resolve) => setTimeout(resolve, 400));
    await route.continue();
  });
  await page.getByRole('button', { name: 'Nouveau code' }).evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await expect(page.locator('#code-value')).toHaveText(/\S/);
  await expect(page.locator('#code-value')).not.toHaveText(code);
  await page.waitForTimeout(600);
  expect(asked).toBe(1);
  expect(await readGame()).toBe(401);
  await thief.close();
  await leaveGame(page);
});

test('an account whose answer was lost keeps its place and shows its code', async ({ page, context }, { retry }) => {
  await page.route('**/api/join', async (route) => {
    await route.fetch();
    await context.clearCookies();
    await route.abort();
  }, { times: 1 });
  const name = `Coupure ${retry}`;
  await page.goto(`/?debug&drawing=page#invitation=${INVITATION}`);
  await page.getByRole('textbox', { name: 'Pseudo' }).fill(name);
  await page.locator('#join-form button').click();
  await expect(page.locator('#join-error')).toContainText('Le serveur ne répond pas');
  await page.locator('#join-form button').click();
  await expect(page.locator('#code-value')).toHaveText(/^[0-9A-Z]{4}(-[0-9A-Z]{4}){3}$/);
  await page.getByRole('button', { name: 'C’est noté' }).click();
  await expect(page.locator('#player-name')).toHaveText(name);
  await leaveGame(page);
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
  await joinGame(page, `Rapide ${retry}`);
  const late = page.waitForResponse('**/api/me');
  release();
  await late;
  await page.waitForTimeout(500);
  await expect(page.getByRole('heading', { name: 'Bienvenue' })).toBeVisible();
});

test('a wrong invitation is explained and an erased game is gone', async ({ page }, { retry }) => {
  await page.goto('/?debug&drawing=page');
  await page.getByRole('button', { name: 'Créer ma partie' }).click();
  await page.getByRole('textbox', { name: 'Pseudo' }).fill('Intrus');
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

test('a player changes name from the account page, and the friends see it', async ({ page, playwright, baseURL }, { retry }) => {
  const [first, second] = [`Avant ${retry}`, `Après ${retry}`];
  await createGame(page, first);
  await page.getByRole('button', { name: 'Mon compte' }).click();
  const field = page.locator('#rename-name');
  const submit = page.getByRole('button', { name: 'Changer de pseudo' });
  await expect(field).toHaveValue(first);
  for (const phone of [{ width: 320, height: 568 }, { width: 393, height: 852 }]) {
    await page.setViewportSize(phone);
    for (const button of await page.locator('#account button:visible').all()) {
      await expect(button).toBeInViewport({ ratio: 0.99 });
      expect(await button.evaluate(({ scrollHeight, clientHeight }) => scrollHeight - clientHeight)).toBeLessThanOrEqual(0);
    }
  }

  const friend = await playwright.request.newContext({ baseURL: baseURL!, extraHTTPHeaders: { origin: baseURL! } });
  expect((await friend.post('/api/join', { data: { id: crypto.randomUUID(), invite: INVITATION, name: `Amie ${retry}` } })).status()).toBe(201);
  await field.fill(`amie ${retry}`);
  await submit.click();
  await expect(page.locator('#rename-error')).toHaveText('Ce pseudo est déjà pris.');

  await field.fill(`  ${second} `);
  await submit.click();
  await expect(page.locator('#rename-note')).toHaveText(`C’est fait : tu t’appelles ${second}.`);
  await expect(page.locator('#rename-error')).toBeHidden();
  await expect(field).toHaveValue(second);
  await page.locator('#account').getByRole('button', { name: 'Accueil' }).click();
  await expect(page.locator('#player-name')).toHaveText(second);
  await page.reload();
  await expect(page.locator('#player-name')).toHaveText(second);
  const friends = (await (await friend.get('/api/friends')).json()) as { name: string }[];
  expect(friends.map(({ name }) => name)).toContain(second);
  expect(friends.map(({ name }) => name)).not.toContain(first);
  expect((await friend.delete('/api/me')).status()).toBe(204);
  await friend.dispose();
  await leaveGame(page);
});
