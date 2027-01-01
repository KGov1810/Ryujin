import type { Page } from '@playwright/test';
import { createGame, leaveGame, openMap, startCard, waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const PHONES = [{ width: 320, height: 568 }, { width: 393, height: 852 }, { width: 852, height: 393 }, { width: 568, height: 320 }];
const restart = (page: Page) => page.getByRole('button', { name: 'Recommencer le niveau' });
const battleOf = (page: Page) => page.evaluate(() => {
  const { tick, dragons, level, stats } = window.ryujin!.game.battle;
  return { tick, dragons: dragons.length, level: level.id, placed: stats.placed.length };
});

async function placeFirst(page: Page): Promise<void> {
  await page.evaluate(() => {
    const { game } = window.ryujin!;
    const { columns, rows } = game.battle.level;
    const [dragon] = game.battle.fighters;
    for (let r = 0; r < rows; r++) for (let q = -r; q < columns; q++) if (game.battle.dragons.length === 0) game.place(dragon!, { q, r });
  });
  await expect.poll(async () => (await battleOf(page)).dragons).toBe(1);
}

async function pause(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(restart(page)).toBeVisible();
}

test('a card starts over from the pause, with a new battle', async ({ page }) => {
  await createGame(page, `Encore ${Date.now() % 100_000}`);
  await openMap(page);
  const { ticket } = await startCard(page);
  await placeFirst(page);
  const { level } = await battleOf(page);
  await pause(page);
  for (const phone of PHONES) {
    await page.setViewportSize(phone);
    for (const name of ['Reprendre', 'Guide', 'Recommencer le niveau', 'Quitter le niveau']) {
      const button = page.locator('#veil').getByRole('button', { name });
      await expect(button).toBeInViewport({ ratio: 0.99 });
      const isOnTop = await button.evaluate((node) => {
        const { left, right, bottom } = node.getBoundingClientRect();
        return [0.1, 0.5, 0.9].every((share) => node.contains(document.elementFromPoint(left + (right - left) * share, bottom - 6)));
      });
      expect(isOnTop, `${name} at ${phone.width}`).toBe(true);
    }
  }
  await page.setViewportSize(PHONES[1]!);

  await page.route('**/api/battles', (route) => route.abort());
  await restart(page).click();
  await expect(page.locator('#veil-note')).toBeInViewport();
  await expect(page.locator('#veil-note')).toHaveText('Le serveur ne répond pas. Vérifie ta connexion et réessaie.');
  expect(await battleOf(page)).toMatchObject({ dragons: 1, level });
  await page.unroute('**/api/battles');

  const answer = page.waitForResponse('**/api/battles');
  await restart(page).click();
  expect(((await (await answer).json()) as { id: string }).id).not.toBe(ticket.id);
  await expect(page.locator('#veil')).toBeHidden();
  await expect(page.locator('#toast')).toContainText('Glisse un dragon');
  expect(await battleOf(page)).toEqual({ tick: 0, dragons: 0, level, placed: 0 });
  await placeFirst(page);
  await expect.poll(async () => (await battleOf(page)).tick).toBeGreaterThan(0);
  await leaveGame(page);
});

test('a late answer does not replace the battle started since', async ({ page }) => {
  await createGame(page, `Tardif ${Date.now() % 100_000}`);
  await openMap(page);
  await startCard(page);
  let answer = (): void => {};
  await page.route('**/api/battles', async (route) => {
    await new Promise<void>((resolve) => (answer = resolve));
    await route.continue();
  });
  await pause(page);
  const granted = page.waitForResponse('**/api/battles');
  await restart(page).click();
  await page.getByRole('button', { name: 'Quitter le niveau' }).click();
  await page.locator('#map-home').click();
  await page.locator('#open-training').click();
  await page.locator('#drill-start').click();
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'play');
  const { level } = await battleOf(page);
  answer();
  await granted;
  await page.waitForTimeout(500);
  expect((await battleOf(page)).level).toBe(level);
  await expect(page.locator('#goals')).toBeHidden();
});

test('a battle without an account starts over too', async ({ page }) => {
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await page.evaluate(() => window.ryujin!.start(7));
  await placeFirst(page);
  await pause(page);
  await restart(page).click();
  await expect(page.locator('#veil')).toBeHidden();
  await expect.poll(() => battleOf(page)).toMatchObject({ tick: 0, dragons: 0 });
});
