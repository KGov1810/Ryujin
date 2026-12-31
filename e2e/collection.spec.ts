import type { Page, Route } from '@playwright/test';
import type { DragonProgress, Player } from '@ryujin/server/protocol';
import { dragonIds, dragons, fusionPrice } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import { noQuests } from '../packages/client/test/players.ts';
import { openTab, waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const MIN_TAP = 44;
const LONGEST_EFFECT = 1000;
const SIZES = [{ width: 320, height: 568 }, { width: 393, height: 852 }, { width: 852, height: 393 }];

const keep = (id: DragonId, rank: number, fusions = 0, spares = 0): DragonProgress => ({ id, rank, experience: 0, fusions, spares });

const player: Player = {
  name: 'Élève',
  rank: 12,
  experience: 0,
  shards: 340,
  dragons: [keep('okibi', 12, 2, 4), keep('shizuku', 12, 5), keep('hibana', 11), keep('wakaba', 9, 0, 3), keep('kurayami', 9, 4, 16)],
  team: ['okibi', 'shizuku', 'hibana'],
  sealed: 0,
  events: [],
  quests: noQuests,
  lesson: null,
  tips: [],
  eventsEndIn: 3_600_000,
  souls: [],
  won: [],
};

function fused(before: Player, id: DragonId): Player {
  return { ...before, dragons: before.dragons.map((dragon) => (dragon.id === id ? { ...dragon, fusions: dragon.fusions + 1, spares: dragon.spares - fusionPrice(dragon.fusions) } : dragon)) };
}

const tile = (page: Page, name: string) => page.locator('#gallery').getByRole('button', { name: new RegExp(`^${name},`) });
const openShelf = (page: Page, name: string) => openTab(page, `gallery/${dragons[dragonIds.find((id) => dragons[id].name === name)!].rarity}`);
const fuseButton = (page: Page) => page.getByRole('button', { name: 'Fusionner' });
const marks = (page: Page) => page.locator('#dossier-marks i').evaluateAll((all) => all.map((mark) => (mark as HTMLElement).dataset['state']));

async function openCollection(page: Page, served: Player = player): Promise<void> {
  await page.route('**/api/me', (route) => route.fulfill({ json: served }));
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await page.getByRole('button', { name: 'Collection' }).click();
  await expect(page.locator('#gallery-count')).toHaveText(`${served.dragons.length} sur ${dragonIds.length}`);
}

function measure(page: Page, dragon: string | null): Promise<string[]> {
  return page.evaluate(([name, minimum]) => {
    const problems: string[] = [];
    const inside = (selector: string, smallest = 0) => {
      for (const part of document.querySelectorAll<HTMLElement>(selector)) {
        const { left, top, right, bottom, width, height } = part.getBoundingClientRect();
        if (width === 0) continue;
        if (left < 0 || top < 0 || right > window.innerWidth || bottom > window.innerHeight) problems.push(`${part.id || part.className} is outside`);
        if (Math.min(width, height) < smallest) problems.push(`${part.id || part.className} is too small`);
      }
    };
    const fits = (selector: string) => {
      const part = document.querySelector<HTMLElement>(selector)!;
      if (part.scrollWidth > part.clientWidth) problems.push(`${selector} scrolls sideways`);
    };
    if (!name) {
      inside('#gallery h2, .gallery-total');
      inside('#gallery :is([data-home], .tab)', minimum);
      for (const tab of document.querySelectorAll<HTMLElement>('#gallery .tab')) {
        tab.click();
        if (tab.scrollWidth > tab.clientWidth) problems.push(`${tab.textContent} is cut`);
        fits('#gallery .page:not([hidden])');
        for (const tile of document.querySelectorAll<HTMLElement>('.page:not([hidden]) > * > .collectible')) {
          const { left, right } = tile.getBoundingClientRect();
          const words = [...tile.querySelectorAll('.collectible-text > *')].map((word) => word.getBoundingClientRect());
          if (left < 0 || right > window.innerWidth || words.some((word) => word.width > 0 && (word.left < left + 3 || word.right > right - 3))) problems.push(`${tile.textContent} is cut`);
        }
      }
      return problems;
    }
    [...document.querySelectorAll<HTMLElement>('.collectible')].find((tile) => tile.textContent!.startsWith(name))!.click();
    for (const animation of document.querySelector('#dossier')!.getAnimations()) animation.finish();
    inside('#dossier, #dossier-name, #dossier-rarity');
    inside('#dossier .button', minimum);
    fits('#dossier-text');
    document.querySelector('#dossier-power-text')!.scrollIntoView({ block: 'end' });
    inside('#dossier-power-text');
    document.querySelector<HTMLElement>('#dossier-close')!.click();
    return problems.map((problem) => `${name}: ${problem}`);
  }, [dragon, MIN_TAP] as const);
}

test('one rarity shows at a time, the missing dragons as silhouettes', async ({ page }) => {
  await openCollection(page);
  const names = await page.locator('.collectible-name').allTextContents();
  expect(names).toHaveLength(28);
  expect(names[0]).toBe('Okibi');
  expect(names.slice(-3)).toEqual(['Nichirin', 'Kurayami', 'Enishi']);
  await expect(page.locator('.shelf p')).toHaveText(['4 sur 7', '0 sur 7', '0 sur 7', '0 sur 4', '1 sur 3']);
  await expect(page.locator('.shelf').filter({ visible: true })).toHaveCount(1);
  await expect(page.locator('.collectible').filter({ visible: true })).toHaveCount(7);
  const tabs = page.locator('#gallery-tabs').getByRole('tab');
  await expect(tabs).toHaveText(['Commun', 'Peu commun', 'Rare', 'Épique', 'Légendaire']);
  await expect(tabs.first()).toHaveAccessibleName('Commun, 2 dragons à fusionner');
  await expect(tabs.nth(1)).toHaveAccessibleName('Peu commun');

  const okibi = tile(page, 'Okibi');
  await expect(okibi).toHaveAccessibleName('Okibi, commun, niveau 12, 2 sur 5 fusions, 1 fusion à faire');
  await expect(okibi.locator('.collectible-rank')).toHaveText('Niveau 12');
  await expect(okibi.locator('.collectible-badge')).toHaveText('+1');
  await expect(okibi.locator('[data-state=done]')).toHaveCount(2);
  await expect(okibi.locator('img')).toHaveCSS('filter', 'none');
  await expect(tile(page, 'Shizuku').locator('.collectible-badge')).toBeHidden();

  await openShelf(page, 'Sango');
  await expect(okibi).toBeHidden();
  const sango = tile(page, 'Sango');
  await expect(sango).toHaveAccessibleName('Sango, peu commun, pas encore obtenu');
  await expect(sango.locator('img')).toHaveCSS('filter', /brightness\(0\)/);
  await expect(sango.locator('.collectible-rank, .marks, .collectible-badge').filter({ visible: true })).toHaveCount(0);
});

test('the sheet of an owned dragon tells everything, then gives the place back', async ({ page }) => {
  await openCollection(page);
  await openShelf(page, 'Kurayami');
  await tile(page, 'Kurayami').click();

  const sheet = page.getByRole('dialog', { name: 'Kurayami' });
  await expect(sheet).toBeVisible();
  await expect(sheet).toHaveAttribute('data-element', 'void');
  await expect(page.locator('#dossier-rarity')).toHaveText('légendaire');
  await expect(page.locator('#dossier-rank')).toHaveText('9');
  await expect(page.locator('#dossier-cost')).toHaveText('20');
  await expect(page.locator('#dossier-range')).toHaveText('toute la carte');
  await expect(page.locator('#dossier-ability')).toContainText('Frappe partout sur la carte.');
  await expect(page.locator('#dossier-power')).toHaveText('Néant');
  await expect(page.locator('#dossier-power-text')).toContainText('Aspire tous les ennemis');
  await expect(page.locator('#dossier-fusions')).toHaveText('4 sur 5\u00a0: +40\u00a0% de dégâts');
  await expect(page.locator('#dossier-spares')).toHaveText('Fusion prête : elle prend 16 doublons.');
  await expect(page.locator('#dossier-next-damage')).toHaveText('+10\u00a0% de dégâts');
  await expect(page.locator('#dossier-missing')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Invoquer' })).toBeHidden();

  await page.getByRole('button', { name: 'Retour à la collection' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.locator('#gallery-tab-legendary')).toHaveAttribute('aria-selected', 'true');
  await expect(tile(page, 'Kurayami')).toBeFocused();
  await tile(page, 'Kurayami').click();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await page.getByRole('button', { name: 'Accueil' }).click();
  await expect(page.locator('#home')).toBeVisible();
});

test('the sheet of a missing dragon gives its odds and leads to the summons', async ({ page }) => {
  await openCollection(page);
  await openShelf(page, 'Nichirin');
  await tile(page, 'Nichirin').click();
  await expect(page.locator('#dossier-portrait')).toHaveCSS('filter', /brightness\(0\)/);
  await expect(page.locator('#dossier-odds')).toHaveText('0,5\u00a0% de chances à chaque invocation.');
  await expect(page.locator('#dossier-ability')).toContainText('Son rayon gagne');
  await expect(page.locator('#dossier-level')).toBeHidden();
  await expect(page.locator('#dossier-fusion')).toBeHidden();
  await expect(fuseButton(page)).toBeHidden();
  await page.getByRole('button', { name: 'Invoquer' }).click();
  await expect(page.locator('#summon')).toBeVisible();
  await expect(page.locator('#collection')).toBeHidden();
});

test('a fusion spends the duplicate, lights a mark and strengthens the dragon', async ({ page }) => {
  await openCollection(page);
  const requests: unknown[] = [];
  const waiting: Route[] = [];
  await page.route('**/api/fusions', (route) => {
    requests.push(route.request().postDataJSON());
    waiting.push(route);
  });
  await tile(page, 'Okibi').click();
  expect(await marks(page)).toEqual(['done', 'done', 'waiting', 'empty', 'empty']);
  await expect(page.locator('#dossier-spares')).toHaveText('Fusion prête : elle prend 4 doublons.');
  await fuseButton(page).click();
  await expect(fuseButton(page)).toBeDisabled();
  await expect.poll(() => waiting.length).toBe(1);
  await waiting[0]!.fulfill({ json: fused(player, 'okibi') });

  await expect(page.locator('#dossier-fusions')).toHaveText('3 sur 5\u00a0: +30\u00a0% de dégâts');
  const effects = await page.locator('#dossier.is-fusing').evaluate((sheet) => sheet.getAnimations({ subtree: true }).filter((animation) => animation instanceof CSSAnimation).map((animation) => {
    const effect = animation.effect as KeyframeEffect;
    return { end: Number(effect.getComputedTiming().endTime), changed: effect.getKeyframes().flatMap((frame) => Object.keys(frame)) };
  }));
  const allowed = ['offset', 'computedOffset', 'easing', 'composite', 'opacity', 'transform'];
  expect(Math.max(...effects.map(({ end }) => end))).toBeLessThanOrEqual(LONGEST_EFFECT);
  expect(effects.flatMap(({ changed }) => changed).filter((name) => !allowed.includes(name))).toEqual([]);
  expect(await marks(page)).toEqual(['done', 'done', 'done', 'empty', 'empty']);
  await expect(page.locator('#dossier-spares')).toHaveText('Doublons : 0 sur 8.');
  await expect(page.locator('#dossier-done')).toBeVisible();
  await expect(fuseButton(page)).toBeHidden();
  expect(requests).toEqual([{ dragon: 'okibi' }]);

  await page.getByRole('button', { name: 'Retour à la collection' }).click();
  await expect(tile(page, 'Okibi').locator('.collectible-badge')).toBeHidden();
  await expect(tile(page, 'Okibi').locator('[data-state=done]')).toHaveCount(3);
});

test('the fifth fusion is the last one, and explains the shards', async ({ page }) => {
  await openCollection(page);
  await page.route('**/api/fusions', (route) => route.fulfill({ json: fused(player, 'kurayami') }));
  await openShelf(page, 'Kurayami');
  await tile(page, 'Kurayami').click();
  await fuseButton(page).click();
  await expect(page.locator('#dossier-spares')).toHaveText('Kurayami est au maximum. Chaque nouveau doublon devient tout de suite 100 éclats.');
  await expect(page.locator('#dossier-next')).toBeHidden();
  await expect(fuseButton(page)).toBeHidden();
  expect(await marks(page)).toEqual(Array(5).fill('done'));
  await page.getByRole('button', { name: 'Retour à la collection' }).click();
  await openShelf(page, 'Shizuku');
  await tile(page, 'Shizuku').click();
  await expect(page.locator('#dossier-spares')).toContainText('10 éclats');
  await expect(page.locator('#dossier-done')).toBeHidden();
  await expect(fuseButton(page)).toBeHidden();
});

test('a refused fusion is explained and changes nothing', async ({ page }) => {
  await openCollection(page);
  await page.route('**/api/fusions', (route) => route.abort());
  await tile(page, 'Wakaba').click();
  await fuseButton(page).click();
  await expect(page.locator('#dossier-error')).toHaveText('Le serveur ne répond pas. Vérifie ta connexion et réessaie.');
  await expect(fuseButton(page)).toBeEnabled();
  expect(await marks(page)).toEqual(['waiting', 'waiting', 'empty', 'empty', 'empty']);

  await page.route('**/api/me', (route) => route.fulfill({ json: { ...player, dragons: [keep('wakaba', 9)] } }));
  await page.route('**/api/fusions', (route) => route.fulfill({ status: 409, json: { error: 'fusion' } }));
  await fuseButton(page).click();
  await expect(page.locator('#dossier-error')).toHaveText('Ce dragon n’a pas assez de doublons pour fusionner.');
  await expect(fuseButton(page)).toBeHidden();
  await expect(page.locator('#dossier.is-fusing')).toHaveCount(0);
  await page.getByRole('button', { name: 'Retour à la collection' }).click();
  await tile(page, 'Wakaba').click();
  await expect(page.locator('#dossier-error')).toBeEmpty();
});

test('the collection fits small and sideways screens', async ({ page }) => {
  await openCollection(page);
  for (const size of SIZES) {
    await page.setViewportSize(size);
    expect(await measure(page, null)).toEqual([]);
    for (const id of dragonIds) expect(await measure(page, dragons[id].name)).toEqual([]);
  }
});
