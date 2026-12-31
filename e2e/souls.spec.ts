import type { Locator, Page } from '@playwright/test';
import type { ErrorCode, OwnedSoul, Player, StartRequest, Ticket, WearRequest } from '@ryujin/server/protocol';
import { buildableCells, dragonIds, dragons, levelOf, soulIds, souls, suits } from '@ryujin/sim';
import type { DragonId, SoulId } from '@ryujin/sim';
import { effectOf } from '../packages/client/src/ui/soul-texts.ts';
import { noQuests } from '../packages/client/test/players.ts';
import { openCard, openMap, openTab, startCard, waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const MIN_TAP = 44;
const LONGEST_ENTRANCE = 500;
const SIZES = [{ width: 320, height: 568 }, { width: 393, height: 852 }, { width: 852, height: 393 }];

const own = (id: number, soul: SoulId, dragon: DragonId | null = null): OwnedSoul => ({ id, soul, dragon });

const playerOf = (part: Partial<Player> = {}): Player => ({
  name: 'Élève',
  rank: 9,
  experience: 40,
  shards: 0,
  dragons: (['okibi', 'shizuku', 'hibana', 'sango', 'kurayami'] as const).map((id) => ({ id, rank: 9, experience: 0, fusions: 1, spares: 1 })),
  team: ['okibi', 'shizuku', 'hibana'],
  sealed: 0,
  events: [],
  quests: noQuests,
  lesson: null,
  tips: [],
  eventsEndIn: 3_600_000,
  souls: [own(1, 'fury'), own(2, 'fury'), own(3, 'twin', 'shizuku'), own(4, 'spyglass'), own(5, 'wisdom')],
  won: [],
  ...part,
});

interface Server {
  player: Player;
  requests: WearRequest[];
  refusal: ErrorCode | 'offline' | null;
  luck: { soul: boolean; rank: number } | null;
}

function wear(player: Player, { dragon, soul }: WearRequest): Player | null {
  const chosen = player.souls.find(({ id }) => id === soul);
  if (soul !== null && (!chosen || !suits(chosen.soul, dragon))) return null;
  return { ...player, souls: player.souls.map((one) => (one.id === soul ? { ...one, dragon } : one.dragon === dragon ? { ...one, dragon: null } : one)) };
}

async function openAs(page: Page, player: Player): Promise<Server> {
  const server: Server = { player, requests: [], refusal: null, luck: null };
  await page.route('**/api/me', (route) => route.fulfill({ json: server.player }));
  await page.route('**/api/friends', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/souls/wear', (route) => {
    const request = route.request().postDataJSON() as WearRequest;
    server.requests.push(request);
    if (server.refusal === 'offline') return route.abort();
    const dressed = server.refusal ? null : wear(server.player, request);
    if (!dressed) return route.fulfill({ status: 409, json: { error: server.refusal ?? 'soul' } });
    server.player = dressed;
    return route.fulfill({ json: dressed });
  });
  await page.route('**/api/battles', (route) => {
    const { hex, event, team } = route.request().postDataJSON() as StartRequest;
    const ticket: Ticket = {
      id: crypto.randomUUID(),
      seed: 7,
      hex,
      event,
      ranks: Object.fromEntries(team.map((id) => [id, 9])),
      fusions: {},
      souls: Object.fromEntries(server.player.souls.flatMap(({ dragon, soul }) => (dragon && team.includes(dragon) ? [[dragon, soul]] : []))),
    };
    return route.fulfill({ json: ticket });
  });
  await page.route('**/api/battles/*/finish', (route) => {
    if (!server.luck) return route.abort();
    const { soul, rank } = server.luck;
    server.player = { ...server.player, rank, sealed: server.player.sealed + Number(soul) };
    return route.fulfill({ json: { won: true, challenge: true, event: null, soul, experience: 58, shards: 22, player: server.player } });
  });
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  return server;
}

const slot = (page: Page) => page.locator('#dossier-soul');
const teamSlot = (page: Page) => page.locator('#squad-soul');
const picker = (page: Page) => page.locator('#soul-picker');
const row = (page: Page, soul: SoulId) => page.locator('#soul-shelves').getByRole('button', { name: souls[soul].name });
const tile = (page: Page, name: string) => page.locator('#gallery').getByRole('button', { name: new RegExp(`^${name},`) });
const recruit = (page: Page, name: string) => page.locator('#squad-dragons').getByRole('button', { name });

async function openSheet(page: Page, name: string): Promise<void> {
  if (await page.locator('#dossier').isVisible()) await page.locator('#dossier-close').click();
  await openTab(page, `gallery/${Object.values(dragons).find((dragon) => dragon.name === name)!.rarity}`);
  await tile(page, name).click();
  await expect(page.getByRole('dialog', { name })).toBeVisible();
}

async function choose(page: Page, opener: Locator, soul: SoulId): Promise<void> {
  await opener.click();
  await row(page, soul).click();
  await expect(picker(page)).toBeHidden();
}

async function endBattle(page: Page, button: string, isWon: boolean): Promise<void> {
  const { card } = await startCard(page, button);
  await page.evaluate(([hex, won]) => {
    const { game } = window.ryujin!;
    game.place('okibi', hex);
    if (won) Object.assign(game.battle, { spawned: game.battle.spawns.length, enemies: [] });
    else game.battle.lives = 0;
    game.skip(1);
  }, [buildableCells(levelOf(card))[0]!, isWon] as const);
  await expect(page.locator('#result-title')).toHaveText(isWon ? 'Victoire' : 'Défaite');
  await expect(page.locator('#result')).toBeVisible();
}

async function expectInside(page: Page, ...targets: Locator[]): Promise<void> {
  const { width, height } = page.viewportSize()!;
  await expect(async () => {
    for (const target of targets) {
      const box = (await target.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(MIN_TAP);
      expect(Math.min(box.x, box.y)).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
    }
  }).toPass({ timeout: 5000 });
}

const overflowOf = (page: Page, selector: string): Promise<number> => page.locator(selector).evaluate(({ scrollWidth, clientWidth }) => scrollWidth - clientWidth);

test('a soul is worn from the sheet, moved to another dragon, then removed', async ({ page }) => {
  const server = await openAs(page, playerOf());
  await page.locator('#open-collection').click();
  await expect(tile(page, 'Shizuku').locator('.soul-badge')).toHaveAttribute('data-soul', 'twin');
  await expect(tile(page, 'Shizuku')).toHaveAccessibleName(/, âme Jumelle$/);
  await expect(tile(page, 'Okibi').locator('.soul-badge')).toBeHidden();

  await openSheet(page, 'Okibi');
  await expect(slot(page)).toHaveAccessibleName('Aucune âme. Choisir');
  await slot(page).click();
  await expect(picker(page)).toHaveAccessibleName('Okibi');
  await expect(page.locator('#soul-none')).toBeDisabled();
  await expect(page.locator('.soul').filter({ visible: true })).toHaveCount(4);
  await expect(page.locator('.soul-shelf h3').filter({ visible: true })).toHaveText(['Communes', 'Rares', 'Épiques']);
  await expect(row(page, 'fury')).toContainText('2 libres');
  await expect(row(page, 'fury')).toContainText(effectOf('fury'));
  await expect(row(page, 'wisdom')).not.toContainText('entraînement');
  await expect(row(page, 'twin')).toContainText('Portée par Shizuku : elle passera à Okibi.');
  await row(page, 'fury').click();
  await expect(picker(page)).toBeHidden();
  await expect(slot(page)).toHaveAccessibleName('Âme : Fureur. Changer');
  await expect(slot(page)).toHaveAccessibleDescription(effectOf('fury'));
  await expect(slot(page)).toBeFocused();

  await slot(page).click();
  await expect(row(page, 'fury')).toHaveAttribute('aria-pressed', 'true');
  await expect(row(page, 'fury')).toContainText('1 libre');
  await row(page, 'fury').click();
  await expect(picker(page)).toBeHidden();
  await choose(page, slot(page), 'twin');
  await expect(slot(page)).toHaveAccessibleName('Âme : Jumelle. Changer');
  await openSheet(page, 'Shizuku');
  await expect(slot(page)).toHaveAccessibleName('Aucune âme. Choisir');

  await openSheet(page, 'Okibi');
  await slot(page).click();
  await page.getByRole('button', { name: 'Aucune âme', exact: true }).click();
  await expect(slot(page)).toHaveAccessibleName('Aucune âme. Choisir');
  expect(server.requests).toEqual([{ dragon: 'okibi', soul: 1 }, { dragon: 'okibi', soul: 3 }, { dragon: 'okibi', soul: null }]);

  await openSheet(page, 'Kurayami');
  await slot(page).click();
  await expect(row(page, 'spyglass')).toBeDisabled();
  await expect(row(page, 'spyglass')).toContainText('Kurayami voit déjà toute la carte.');
  await page.keyboard.press('Escape');
  await expect(picker(page)).toBeHidden();
  await expect(page.locator('#dossier')).toBeVisible();
});

test('a refused soul is explained, then the account is read again', async ({ page }) => {
  const server = await openAs(page, playerOf());
  await page.locator('#open-collection').click();
  await openSheet(page, 'Okibi');
  server.refusal = 'offline';
  await choose(page, slot(page), 'fury');
  await expect(page.locator('#dossier').getByRole('alert')).toHaveText('Le serveur ne répond pas. Vérifie ta connexion et réessaie.');
  await expect(slot(page)).toHaveAccessibleName('Aucune âme. Choisir');

  server.refusal = 'soul';
  server.player = playerOf({ souls: [], sealed: 12 });
  await choose(page, slot(page), 'fury');
  await expect(page.locator('#dossier').getByRole('alert')).toHaveText('Cette âme n’est plus disponible. Choisis-en une autre.');
  await slot(page).click();
  await expect(page.locator('#dossier-error')).toBeEmpty();
  await expect(page.locator('#soul-invitation')).toHaveText('Tu as 12 âmes scellées à ouvrir dans « Mes âmes ».');
  await expect(page.locator('.soul, #soul-none').filter({ visible: true })).toHaveCount(0);
});

test('a soul chosen with the team fights with its dragon', async ({ page }) => {
  const server = await openAs(page, playerOf());
  await openMap(page);
  await openCard(page);
  await page.locator('#open-squad').click();
  await expect(teamSlot(page)).toBeHidden();
  await expect(recruit(page, 'Shizuku')).toHaveAccessibleName('Shizuku, niveau 9, 1 fusion, âme Jumelle');
  await expect(recruit(page, 'Shizuku').locator('.soul-badge')).toHaveAttribute('data-soul', 'twin');
  await recruit(page, 'Okibi').click();
  await expect(teamSlot(page)).toHaveAccessibleName('Âme d’Okibi : aucune');
  await recruit(page, 'Sango').click();
  await expect(teamSlot(page)).toHaveAccessibleName('Âme de Sango : aucune');

  server.refusal = 'soul';
  await choose(page, teamSlot(page), 'fury');
  await expect(page.locator('#squad').getByRole('alert')).toHaveText('Cette âme n’est plus disponible. Choisis-en une autre.');
  server.refusal = null;
  await choose(page, teamSlot(page), 'fury');
  await expect(teamSlot(page)).toHaveAccessibleName('Âme de Sango : Fureur');
  await expect(page.locator('#squad-alert')).toBeEmpty();
  await expect(recruit(page, 'Sango')).toHaveAccessibleName(/, âme Fureur$/);
  await expect(page.locator('#squad-note')).toContainText('Sango, peu commun');

  await page.locator('#squad-done').click();
  await startCard(page);
  expect(await page.evaluate(() => window.ryujin!.game.battle.souls)).toEqual({ sango: 'fury', shizuku: 'twin' });
  await expect(page.locator('[data-dragon=sango] .soul-badge')).toBeVisible();
  await expect(page.locator('[data-dragon=sango]')).toHaveAccessibleName(/, âme Fureur$/);
  await expect(page.locator('[data-dragon=hibana] .soul-badge')).toBeHidden();
});

test('only a counted victory speaks of souls, and a sealed one is a joy', async ({ page }) => {
  const server = await openAs(page, playerOf());
  const result = page.locator('#result');
  await openMap(page);
  await openCard(page);
  await endBattle(page, 'Combattre', false);
  await expect(result).not.toContainText(/âme/i, { useInnerText: true });

  await endBattle(page, 'Réessayer', true);
  await expect(page.locator('#gains-text')).toContainText('Pas de réseau');
  await expect(result).not.toContainText(/âme/i, { useInnerText: true });

  server.luck = { soul: false, rank: 9 };
  await expect(page.locator('#gains-shards')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Continuer' }).click();
  await openCard(page);
  await endBattle(page, 'Combattre', true);
  await expect(page.locator('#gains-luck')).toHaveText('Pas d’âme cette fois (12 % de chances par victoire).');
  await expect(page.locator('#gains-open')).toBeHidden();

  server.luck = { soul: true, rank: 10 };
  await page.getByRole('button', { name: 'Continuer' }).click();
  await openCard(page);
  await endBattle(page, 'Combattre', true);
  await expect(page.locator('#gains-soul')).toContainText('Une âme scellée ! 12 % de chances par victoire');
  await expect(page.locator('#gains-luck')).toBeHidden();
  expect(await page.locator('#gains-soul img').evaluate((image: HTMLImageElement) => image.decode().then(() => image.naturalWidth))).toBeGreaterThan(0);
  for (const viewport of SIZES) {
    await page.setViewportSize(viewport);
    await expectInside(page, page.locator('#gains-open'), page.locator('#replay'));
    expect(await overflowOf(page, '#result')).toBe(0);
  }
  const entrance = await page.locator('#gains-soul').evaluate((gift: HTMLElement) => {
    gift.hidden = true;
    gift.getBoundingClientRect();
    gift.hidden = false;
    return gift.getAnimations({ subtree: true }).map((animation) => {
      const effect = animation.effect as KeyframeEffect;
      return { end: Number(effect.getComputedTiming().endTime), changed: effect.getKeyframes().flatMap((frame) => Object.keys(frame)) };
    });
  });
  expect(entrance).toHaveLength(2);
  expect(Math.max(...entrance.map(({ end }) => end))).toBeLessThanOrEqual(LONGEST_ENTRANCE);
  expect(entrance.flatMap(({ changed }) => changed).filter((name) => !['offset', 'computedOffset', 'easing', 'composite', 'opacity', 'transform'].includes(name))).toEqual([]);
  await page.locator('#gains-open').click();
  await expect(result).toBeHidden();
});

test('every dragon and fifteen kinds of souls fit every screen', async ({ page }) => {
  const stock = soulIds.flatMap((soul, kind) => Array.from({ length: kind % 2 ? 1 : 128 }, (_, index) => own(kind * 1000 + index + 1, soul)));
  const worn = stock.map((soul) => (soul.id === soulIds.indexOf('slayer') * 1000 + 1 ? { ...soul, dragon: 'tsukikage' as const } : soul));
  await openAs(page, playerOf({ rank: 60, dragons: dragonIds.map((id) => ({ id, rank: 60, experience: 0, fusions: 5, spares: 0 })), souls: worn }));
  await page.locator('#open-collection').click();
  await openTab(page, `gallery/${dragons.tsukikage.rarity}`);
  for (const viewport of SIZES) {
    await page.setViewportSize(viewport);
    const hidden = await tile(page, 'Tsukikage').evaluate((button) => {
      const badge = button.querySelector('.soul-badge')!.getBoundingClientRect();
      return [...button.querySelectorAll('.collectible-name, .collectible-rank, .marks, .collectible-badge')].filter((part) => {
        const { left, right, top, bottom, width } = part.getBoundingClientRect();
        return width > 0 && left < badge.right && right > badge.left && top < badge.bottom && bottom > badge.top;
      }).length;
    });
    expect(hidden).toBe(0);
    await openSheet(page, 'Tsukikage');
    await expect(slot(page)).toHaveAccessibleName('Âme : Tueuse de géants. Changer');
    await expectInside(page, slot(page));
    expect(await overflowOf(page, '#dossier-text')).toBe(0);
    await slot(page).click();
    await expect.poll(async () => (await page.locator('#soul-sheet').boundingBox())!.y + (await page.locator('#soul-sheet').boundingBox())!.height).toBe(viewport.height);
    await expect(row(page, 'slayer')).toBeInViewport();
    expect(await overflowOf(page, '#soul-shelves')).toBe(0);
    expect(await page.locator('.soul').evaluateAll((rows, smallest) => rows.filter((one) => one.clientHeight < smallest || one.scrollWidth > one.clientWidth).length, MIN_TAP)).toBe(0);
    await expectInside(page, page.locator('#soul-none'), page.locator('#soul-back'));
    await page.locator('#soul-back').click();
    await page.locator('#dossier-close').click();
  }
  await page.locator('#gallery [data-home]').click();
  await openMap(page);
  await openCard(page);
  await page.locator('#open-squad').click();
  for (const viewport of SIZES) {
    await page.setViewportSize(viewport);
    for (const name of ['Tsukikage', 'Dokunuma']) {
      await recruit(page, name).click();
      await expect(teamSlot(page)).toContainText(name);
      await expectInside(page, teamSlot(page), page.locator('#squad-done'), recruit(page, name));
      expect(await teamSlot(page).evaluate((button) => button.querySelector('b')!.getBoundingClientRect().bottom <= button.getBoundingClientRect().bottom && button.scrollWidth <= button.clientWidth)).toBe(true);
    }
  }
});
