import type { Page } from '@playwright/test';
import type { Outcome, Player, StartRequest, Ticket } from '@ryujin/server/protocol';
import { dragons } from '@ryujin/sim';
import { noQuests } from '../packages/client/test/players.ts';
import { openCard, openMap, openTab, startCard, waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const PHONES = [{ width: 320, height: 568 }, { width: 393, height: 852 }, { width: 852, height: 393 }];
const MIN_TAP = 44;
const BURN = 'rgb(26, 8, 3)';
const CHAR = 'rgb(26, 10, 5)';
const PLANK = 'rgb(156, 114, 72)';
const MENUS = ['hoard', 'collection', 'training', 'account', 'join', 'recover', 'code', 'squad', 'result'];

const player: Player = {
  name: 'Aiko',
  rank: 9,
  experience: 40,
  shards: 1240,
  dragons: (['okibi', 'shizuku', 'hibana', 'sango', 'kurayami'] as const).map((id, place) => ({ id, rank: 9, experience: 0, fusions: place === 0 ? 5 : 1, spares: place === 1 ? 1 : 0 })),
  team: ['okibi', 'shizuku', 'hibana'],
  sealed: 2,
  events: [],
  quests: noQuests,
  lesson: null,
  tips: [],
  eventsEndIn: 3_600_000,
  souls: [{ id: 1, soul: 'fury', dragon: null }, { id: 2, soul: 'fury', dragon: null }, { id: 3, soul: 'twin', dragon: 'shizuku' }, { id: 4, soul: 'spyglass', dragon: null }],
  won: [],
};

async function openAs(page: Page, part: Partial<Player> = {}): Promise<void> {
  await page.route('**/api/me', (route) => route.fulfill({ json: { ...player, ...part } }));
  await page.route('**/api/friends', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/battles', (route) => {
    const { hex, event, team } = route.request().postDataJSON() as StartRequest;
    const ticket: Ticket = { id: 'battle', seed: 7, hex, event, ranks: Object.fromEntries(team.map((id) => [id, 9])), fusions: {}, souls: { shizuku: 'twin' } };
    return route.fulfill({ json: ticket });
  });
  await page.route('**/api/battles/*/finish', (route) => {
    const outcome: Outcome = { won: true, challenge: true, event: null, soul: true, experience: 58, shards: 22, quests: [{ id: 'companion', progress: 1, goal: 1, shards: 20, souls: 0 }, { id: 'bulwark', progress: 389, goal: 600, shards: 0, souls: 0 }, { id: 'caster', progress: 40, goal: 40, shards: 15, souls: 0 }], player: { ...player, rank: 10, sealed: 3 } };
    return route.fulfill({ json: outcome });
  });
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
}

const showOnly = (page: Page, id: string) => page.evaluate((shown) => {
  for (const panel of document.querySelectorAll<HTMLElement>('.panel')) panel.hidden = panel.id !== shown;
}, id);

const paintOf = (page: Page, selector: string) => page.locator(selector).first().evaluate((node) => {
  const { backgroundColor, backgroundImage, color } = getComputedStyle(node);
  return { fill: backgroundColor, image: backgroundImage, text: color };
});

async function expectBoard(page: Page, selector: string): Promise<void> {
  const { image, text } = await paintOf(page, selector);
  expect(image, selector).toContain('cedar');
  expect(text, selector).toBe(BURN);
}

async function expectFits(page: Page, id: string): Promise<void> {
  for (const phone of PHONES) {
    await page.setViewportSize(phone);
    const name = `#${id} at ${phone.width}`;
    expect(await page.locator(`#${id}`).evaluate((panel) => [panel, ...panel.querySelectorAll('*')].filter((node) => getComputedStyle(node).overflowX !== 'hidden' && node.clientWidth > 0 && node.scrollWidth > node.clientWidth + 1).map((node) => node.id || node.className)), name).toEqual([]);
    for (const button of await page.locator(`#${id} button:visible`).all()) expect(await button.evaluate((node: HTMLElement) => node.offsetHeight), name).toBeGreaterThanOrEqual(MIN_TAP);
  }
}

test('the battlefield rests behind the pages that hide it, and wakes with the home page and the map', async ({ page }) => {
  await openAs(page);
  const pictures = (): Promise<number> => page.evaluate(() => window.ryujin!.game.stage.renderer.info.render.frame);
  const drawnIn = async (duration: number): Promise<number> => {
    const before = await pictures();
    await page.waitForTimeout(duration);
    return (await pictures()) - before;
  };
  for (const id of ['training', 'hoard', 'quests', 'collection']) {
    await page.locator(`#open-${id}`).click();
    await expect(page.locator(`#${id}`)).toBeVisible();
    await page.waitForTimeout(100);
    expect(await drawnIn(300), id).toBe(0);
    await page.locator(`#${id} .return`).first().click();
    const before = await pictures();
    await expect.poll(pictures, { message: id }).toBeGreaterThan(before);
  }
  await openMap(page);
  const before = await pictures();
  await expect.poll(pictures).toBeGreaterThan(before);
  await page.getByRole('button', { name: 'Tenkaku' }).click();
  await expect(page.locator('#tenkaku')).toBeVisible();
  await page.waitForTimeout(100);
  expect(await drawnIn(300)).toBe(0);
});

test('every menu is carved in the same board', async ({ page }) => {
  await openAs(page);
  for (const isInstalled of [false, true]) {
    await page.locator('#edge').evaluate((edge: HTMLElement, isHidden) => { edge.hidden = isHidden; }, !isInstalled);
    for (const id of MENUS) {
      await showOnly(page, id);
      await expectBoard(page, `#${id}`);
      expect((await paintOf(page, 'body')).fill, id).toBe(PLANK);
    }
  }
});

test('the battle, its pause and the map keep the night', async ({ page }) => {
  await openAs(page);
  for (const id of ['veil', 'sheet', 'details', 'dock']) expect((await paintOf(page, `#${id}`)).image, id).not.toContain('cedar');
  expect((await paintOf(page, '#home .notice')).text).toBe('rgb(255, 255, 255)');
  await showOnly(page, 'veil');
  expect((await paintOf(page, 'body')).fill).not.toBe(PLANK);
});

test('an error stays readable on the wood', async ({ page }) => {
  await openAs(page);
  for (const id of ['join', 'recover', 'account']) {
    await showOnly(page, id);
    const error = page.locator(`#${id}-error`);
    await expect(error).toBeHidden();
    await error.evaluate((node) => { node.textContent = 'Le serveur ne répond pas. Réessaie.'; });
    expect((await paintOf(page, `#${id}-error`)).fill, id).toBe(CHAR);
  }
});

test('the entry pages fit on every phone', async ({ page }) => {
  await openAs(page);
  await page.locator('#join-install').evaluate((notice: HTMLElement) => { notice.hidden = false; });
  await page.locator('#code-value').evaluate((code) => { code.textContent = '7KQ2-M9XD-4TRB-H3VA'; });
  await page.locator('#open-training').click();
  for (const id of ['training', 'join', 'recover', 'code', 'account']) {
    await showOnly(page, id);
    await expectFits(page, id);
  }
});

const lightOf = (color: string): number => Math.max(...color.match(/\d+(\.\d+)?/g)!.slice(0, 3).map(Number));

const openDragon = async (page: Page, name: string): Promise<void> => {
  if (await page.locator('#dossier').isVisible()) await page.locator('#dossier-close').click();
  await openTab(page, `gallery/${Object.values(dragons).find((dragon) => dragon.name === name)!.rarity}`);
  await page.locator('#gallery').getByRole('button', { name: new RegExp(`^${name},`) }).click();
  await expect(page.getByRole('dialog', { name })).toBeVisible();
};

test('the souls keep their colours on charred plates', async ({ page }) => {
  await openAs(page);
  await page.locator('#open-hoard').click();
  await openTab(page, 'hoard/owned');
  await page.locator('.lot:visible').first().click();
  expect((await paintOf(page, '.lot:not([hidden])')).image).toContain('rgb(31, 13, 7)');
  expect((await paintOf(page, '#hoard-odds li')).fill).toBe('rgb(31, 13, 7)');
  expect((await paintOf(page, '#lot-recycle')).fill).toBe('rgb(58, 31, 16)');
  expect(lightOf((await paintOf(page, '.lot:not([hidden])')).text)).toBeGreaterThan(150);
  await expectBoard(page, '#hoard-lot');
  expect(await page.locator('#nest').evaluate((nest) => getComputedStyle(nest).borderImageSource)).toContain('burnt-frame');
  for (const word of ['#hoard-gain', '#hoard-error']) {
    await page.locator(word).evaluate((node) => { node.textContent = 'Le serveur ne répond pas. Réessaie.'; });
    expect((await paintOf(page, word)).fill, word).toBe(CHAR);
    expect(lightOf((await paintOf(page, word)).text), word).toBeGreaterThan(200);
  }
  await expectFits(page, 'hoard');
  await openTab(page, 'hoard/opening');
  await expectFits(page, 'hoard');
  const [purse, nest] = await page.evaluate(() => ['#nest .purse', '#nest'].map((id) => document.querySelector(id)!.getBoundingClientRect().top));
  expect(purse! - nest!).toBeGreaterThanOrEqual(20);
});

test('the sheet of a dragon is carved, whatever its state', async ({ page }) => {
  await openAs(page);
  await page.locator('#open-collection').click();
  for (const [name, part] of [['Okibi', '#dossier-fusions'], ['Shizuku', '#dossier-spares'], ['Nichirin', '#dossier-odds']] as const) {
    await openDragon(page, name);
    await expectBoard(page, '#dossier');
    expect((await paintOf(page, part)).text, name).toBe(BURN);
    await expectFits(page, 'dossier');
  }
  await page.locator('#dossier-error').evaluate((node) => { node.textContent = 'Le serveur ne répond pas. Réessaie.'; });
  const error = await paintOf(page, '#dossier-error');
  expect(error.fill).toBe(CHAR);
  expect(lightOf(error.text)).toBeGreaterThan(200);
});

test('the soul picker rises as a board', async ({ page }) => {
  await openAs(page);
  await page.locator('#open-collection').click();
  await openDragon(page, 'Shizuku');
  await page.locator('#dossier-soul').click();
  await expectBoard(page, '#soul-sheet');
  expect((await paintOf(page, '#soul-wearer')).text).toBe(BURN);
  expect((await paintOf(page, '#soul-shelves .soul-shelf:has(.soul:not([hidden]))')).image).toContain('rgb(31, 13, 7)');
  expect(await page.locator('#soul-shelves .soul[aria-pressed="true"]').evaluate((row) => getComputedStyle(row, '::after').backgroundImage)).toContain('svg');
});

test('a card in battle keeps its look', async ({ page }) => {
  await openAs(page);
  await page.evaluate(() => window.ryujin!.start(42));
  await expect(page.locator('#tray .card').first()).toBeVisible();
  expect((await paintOf(page, '#details')).fill).toBe('rgba(30, 34, 51, 0.94)');
  const symbol = await page.locator('#tray .soul-badge').first().evaluate((badge) => getComputedStyle(badge, '::after').backgroundColor);
  expect(symbol).toBe('rgb(20, 23, 42)');
});

async function endBattle(page: Page, isWon: boolean): Promise<void> {
  await openMap(page);
  await startCard(page);
  await page.evaluate((won) => {
    const { game } = window.ryujin!;
    if (won) Object.assign(game.battle, { spawned: game.battle.spawns.length, enemies: [] });
    else game.battle.lives = 0;
    game.skip(1);
  }, isWon);
  await expect(page.locator('#result-title')).toHaveText(isWon ? 'Victoire' : 'Défaite');
  await expect(page.locator('#result')).toBeVisible();
}

test('the team page and its footer are one board', async ({ page }) => {
  await openAs(page);
  await openMap(page);
  await openCard(page);
  await page.locator('#open-squad').click();
  for (const part of ['#squad', '#squad footer']) expect((await paintOf(page, part)).image, part).toContain('cedar');
  for (const part of ['#squad-event', '#squad-rule']) expect((await paintOf(page, part)).fill, part).toBe(CHAR);
  expect(await page.locator('.threat').evaluate((threat) => getComputedStyle(threat).borderImageSource)).toContain('burnt-frame');
  await expectFits(page, 'squad');
  expect((await paintOf(page, '#squad footer')).image).toBe('none');
  expect((await page.locator('#squad-note').boundingBox())!.x).toBeGreaterThanOrEqual(34);
});

test('a victory is carved, and fits', async ({ page }) => {
  await openAs(page);
  await endBattle(page, true);
  await expect(page.locator('#gains-quests li')).toHaveCount(3);
  expect(await page.locator('#gains').evaluate((gains) => getComputedStyle(gains).borderImageSource)).toContain('burnt-frame');
  for (const part of ['#gains-experience', '#gains-challenge', '#gains-soul b', '#gains-soul p', '#gains-luck', '#gains-quests li']) expect((await paintOf(page, part)).text, part).toBe(BURN);
  await expectFits(page, 'result');
});

test('a defeat is carved, and fits', async ({ page }) => {
  await openAs(page);
  await endBattle(page, false);
  await expectBoard(page, '#result');
  expect((await paintOf(page, '#result-text')).text).toBe(BURN);
  await expectFits(page, 'result');
});

test('the guide speaks from a wooden sign', async ({ page }) => {
  await openAs(page, { tips: ['map'] });
  await page.locator('#play').click();
  await expect(page.locator('#visit-card')).toBeVisible();
  await expectBoard(page, '#visit-card');
  expect((await paintOf(page, '#visit-count')).text).toBe(BURN);
  expect(lightOf((await paintOf(page, '#visit-skip')).text)).toBe(255);
  await page.setViewportSize(PHONES[0]!);
  expect((await page.locator('#visit-count').boundingBox())!.height).toBeLessThan(30);
  expect(await page.locator('#visit-actions').evaluate((row) => row.scrollWidth - row.clientWidth)).toBeLessThanOrEqual(0);
  for (const button of await page.locator('#visit-card button:visible').all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(MIN_TAP);
});

test('small counts are bold enough to be read across the grain', async ({ page }) => {
  await openAs(page);
  for (const count of ['.shelf .choice p', '#hoard-shards']) await expect(page.locator(count).first()).toHaveCSS('font-weight', '600');
});

test('the counts of the collection stay off the burnt edge of the board', async ({ page }) => {
  await openAs(page);
  await page.locator('#open-collection').click();
  for (const phone of PHONES) {
    await page.setViewportSize(phone);
    const count = (await page.locator('.shelf .choice p').first().boundingBox())!;
    expect(phone.width - count.x - count.width, `${phone.width}`).toBeGreaterThanOrEqual(34);
  }
});

test('the handbook is a carved board, from home and from the pause', async ({ page }) => {
  await openAs(page);
  await page.locator('#open-handbook').click();
  await expectBoard(page, '#handbook');
  expect((await paintOf(page, 'body')).fill).toBe(PLANK);
  expect(await page.locator('#handbook details').first().evaluate((chapter) => getComputedStyle(chapter).borderImageSource)).toContain('burnt-frame');
  await page.locator('#handbook summary').first().click();
  for (const part of ['h2', 'h3', 'h4', 'p', 'li', 'b']) expect((await paintOf(page, `#handbook ${part}`)).text, part).toBe(BURN);
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.ryujin!.start(42));
  await page.locator('#pause').click();
  await page.locator('#pause-handbook').click();
  await expectBoard(page, '#handbook');
  await page.keyboard.press('Escape');
  expect((await paintOf(page, '#veil')).image).not.toContain('cedar');
});
