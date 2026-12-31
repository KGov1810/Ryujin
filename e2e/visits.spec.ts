import type { Page } from '@playwright/test';
import type { OwnedSoul, Player } from '@ryujin/server/protocol';
import type { DragonId, TipId } from '@ryujin/sim';
import { noQuests } from '../packages/client/test/players.ts';
import { openTab, waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const PHONES = [{ width: 320, height: 568 }, { width: 393, height: 852 }, { width: 852, height: 393 }];
const team: DragonId[] = ['okibi', 'shizuku', 'hibana'];
const newcomer: Player = { name: 'Alexandre-Louis', rank: 1, experience: 0, shards: 0, dragons: team.map((id) => ({ id, rank: 1, experience: 0, fusions: 0, spares: 0 })), team, sealed: 1, events: [{ hex: { q: 1, r: 0 }, event: 'rain' }, { hex: { q: -1, r: 0 }, event: 'spirits' }], quests: noQuests, lesson: null, tips: ['map', 'wear'], eventsEndIn: 3_600_000, souls: [], won: [] };

const visit = (page: Page) => page.getByRole('dialog', { name: 'Visite guidée' });
const button = (page: Page, name: string) => visit(page).getByRole('button', { name, exact: true });
const goHome = (page: Page) => page.getByRole('button', { name: 'Accueil', exact: true }).click();
const picker = (page: Page) => page.getByRole('dialog', { name: 'Okibi' });

interface Server {
  player: Player;
  seen: TipId[];
}

async function openAs(page: Page, player: Player = newcomer): Promise<Server> {
  const server: Server = { player, seen: [] };
  await page.route('**/api/me', (route) => route.fulfill({ json: server.player }));
  await page.route('**/api/friends', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/tips', (route) => {
    const { tip } = route.request().postDataJSON() as { tip: TipId };
    server.seen.push(tip);
    server.player = { ...server.player, tips: server.player.tips.filter((id) => id !== tip) };
    return route.fulfill({ json: server.player });
  });
  await page.route('**/api/souls/open', (route) => {
    const souls: OwnedSoul[] = [{ id: 7, soul: 'force', dragon: null }];
    server.player = { ...server.player, sealed: 0, souls };
    return route.fulfill({ json: { player: server.player, souls } });
  });
  await page.route('**/api/souls/wear', (route) => {
    const { dragon } = route.request().postDataJSON() as { dragon: DragonId };
    server.player = { ...server.player, souls: [{ id: 7, soul: 'force', dragon }] };
    return route.fulfill({ json: server.player });
  });
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await expect(page.locator('#player-name')).toHaveText(player.name);
  return server;
}

async function openSoul(page: Page): Promise<void> {
  await page.locator('#open-hoard').click();
  await page.locator('#hoard-one').click();
  const ceremony = page.getByRole('dialog', { name: 'Ouverture' });
  await expect(async () => {
    await ceremony.getByRole('button').last().click({ timeout: 500 });
    await expect(ceremony).toBeHidden({ timeout: 900 });
  }).toPass();
}

const cutAtOnce = (page: Page, isCut: boolean) => page.evaluate((cut) => {
  const here = window as Window & { kept?: typeof fetch };
  here.kept ??= here.fetch;
  here.fetch = cut ? () => Promise.reject(new TypeError('cut')) : here.kept;
}, isCut);

async function expectReadable(page: Page, stop: string): Promise<void> {
  for (const phone of PHONES) {
    await page.setViewportSize(phone);
    const name = `${stop} at ${phone.width}`;
    await expect.poll(async () => {
      const [card, light] = await page.evaluate(() => ['#visit-card', '#visit-light'].map((id) => document.querySelector(id)!.getBoundingClientRect().toJSON() as DOMRect));
      const isApart = card!.right <= light!.left || card!.left >= light!.right || card!.bottom <= light!.top || card!.top >= light!.bottom;
      return [isApart, card!.left >= 0, card!.top >= 0, card!.right <= phone.width, card!.bottom <= phone.height];
    }, name).toEqual([true, true, true, true, true]);
    for (const control of await visit(page).getByRole('button').all()) expect((await control.boundingBox())!.height, name).toBeGreaterThanOrEqual(44);
  }
  await page.setViewportSize(PHONES[1]!);
}

test('the map is explained once, one stop at a time', async ({ page }) => {
  const server = await openAs(page);
  await page.locator('#play').click();
  const stops = ['Voici la carte du monde', 'Chaque tour est un combat', 'Dans la brume', 'Voici les événements du jour', 'Voici la fiche d’une tour', 'Le défi est facultatif'];
  for (const [index, text] of stops.entries()) {
    await expect(visit(page)).toContainText(text);
    await expect(visit(page)).toContainText(`${index + 1} sur 7`);
    await expect(page.locator('#sheet')).toBeVisible({ visible: index > 3 });
    await expectReadable(page, text);
    await button(page, 'Suivant').click();
  }
  await expect(visit(page)).toContainText('« Combattre » lance la bataille');
  await expect(button(page, 'Passer')).toBeHidden();
  await expectReadable(page, 'the last one');
  expect(server.seen).toEqual([]);
  await button(page, 'C’est parti').click();
  await expect(visit(page)).toBeHidden();
  await expect(page.locator('#explore')).toBeInViewport({ ratio: 1 });
  expect(server.seen).toEqual(['map']);
  await goHome(page);
  await page.locator('#play').click();
  await expect(page.locator('#map-top')).toBeVisible();
  await expect(visit(page)).toBeHidden();
});

test('a tap on the lit place goes on, a tap beside it does nothing', async ({ page }) => {
  await openAs(page);
  await page.locator('#play').click();
  await expect(visit(page)).toContainText('1 sur 7');
  await page.mouse.click(5, 845);
  await expect(visit(page)).toContainText('1 sur 7');
  const { x, y, width, height } = (await page.locator('#visit-light').boundingBox())!;
  await page.mouse.click(x + width / 2, y + height / 2);
  await expect(visit(page)).toContainText('2 sur 7');
});

for (const leave of ['Passer', 'Escape'] as const) {
  test(`the visit of the map can be left with ${leave}, for good`, async ({ page }) => {
    const server = await openAs(page, { ...newcomer, events: [] });
    await page.locator('#play').click();
    await expect(visit(page)).toContainText('1 sur 6');
    if (leave === 'Escape') await page.keyboard.press('Escape');
    else await button(page, leave).click();
    await expect(visit(page)).toBeHidden();
    await expect.poll(() => server.seen).toEqual(['map']);
    await expect(page.locator('#sheet')).toBeHidden();
  });
}

test('the first soul is led to a dragon, even after a change of mind and a cut', async ({ page }) => {
  const server = await openAs(page);
  await openSoul(page);
  await expect(visit(page)).toContainText('Voici ton âme Force');
  await expect(page.locator('#lot-name')).toHaveText('Force');
  await expect(page.locator('#hoard-tab-owned')).toHaveAttribute('aria-selected', 'true');
  await expectReadable(page, 'the soul');
  await button(page, 'Voir Okibi').click();
  await expect(page.locator('#dossier-name')).toHaveText('Okibi');
  await expect(visit(page)).toContainText('Touche cet emplacement');
  await expectReadable(page, 'the slot');
  await button(page, 'Choisir').click();
  await expect(visit(page)).toBeHidden();
  await picker(page).getByRole('button', { name: 'Retour' }).click();
  await expect(visit(page)).toContainText('Touche cet emplacement');

  await cutAtOnce(page, true);
  await button(page, 'Choisir').click();
  await picker(page).getByRole('button', { name: /^Force/ }).click();
  await expect(page.locator('#dossier-error')).not.toBeEmpty();
  await expect(visit(page)).toBeHidden();

  await cutAtOnce(page, false);
  await page.locator('#dossier-soul').click();
  await picker(page).getByRole('button', { name: /^Force/ }).click();
  await expect(visit(page)).toContainText('Okibi porte l’âme Force');
  await expectReadable(page, 'the worn soul');
  expect(server.seen).toEqual([]);
  await button(page, 'Compris').click();
  await expect(visit(page)).toBeHidden();
  await expect.poll(() => server.seen).toEqual(['wear']);
  await expect(page.locator('#dossier-soul-name')).toHaveText('Âme : Force');
});

test('a player from before the visits sees none', async ({ page }) => {
  const server = await openAs(page, { ...newcomer, tips: [] });
  await openSoul(page);
  await openTab(page, 'hoard/owned');
  await expect(page.locator('.lot:visible')).toHaveCount(1);
  await expect(visit(page)).toBeHidden();
  await goHome(page);
  await page.locator('#play').click();
  await expect(page.locator('#map-top')).toBeVisible();
  await expect(visit(page)).toBeHidden();
  expect(server.seen).toEqual([]);
});
