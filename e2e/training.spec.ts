import type { Locator, Page } from '@playwright/test';
import type { Player } from '@ryujin/server/protocol';
import { buildableCells, dragonIds, dragons, hexDistance, roadCells, sameRank, soulIds, souls, trainingLevel } from '@ryujin/sim';
import type { Biome, DragonId, Hex, Level, SoulId, Trial } from '@ryujin/sim';
import { effectOf } from '../packages/client/src/ui/soul-texts.ts';
import { noQuests } from '../packages/client/test/players.ts';
import { openTab, waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const player: Player = { name: 'Élève', rank: 7, experience: 0, shards: 0, dragons: [], team: [], sealed: 0, events: [], quests: noQuests, lesson: null, tips: [], eventsEndIn: 3_600_000, souls: [], won: [] };
const newcomers = ['Ishigaki', 'Wakaba', 'Hayate', 'Tsurara', 'Dokunuma', 'Kurogane'];
const MIN_TAP = 44;
const NAME_MARGIN = 2;

async function openTraining(page: Page): Promise<void> {
  await page.route('**/api/me', (route) => route.fulfill({ json: player }));
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await page.getByRole('button', { name: 'Entraînement', exact: true }).click();
  await expect(page.locator('#drill-count')).toHaveText('3 sur 9');
}

const recruit = (page: Page, name: string) => page.locator('#drill-dragons').getByRole('button', { name });
const wearer = (page: Page, name: string) => page.locator('#drill-souls').getByRole('button', { name });
const soulRow = (page: Page, soul: SoulId) => page.locator('#soul-shelves').getByRole('button', { name: souls[soul].name });
const picker = (page: Page) => page.getByRole('dialog');

async function toggle(page: Page, ...names: string[]): Promise<void> {
  await openTab(page, 'training/team');
  for (const name of names) await recruit(page, name).click();
}

async function offerSoul(page: Page, name: string): Promise<void> {
  await openTab(page, 'training/souls');
  await wearer(page, name).click();
}

async function giveSoul(page: Page, name: string, soul: SoulId): Promise<void> {
  await offerSoul(page, name);
  await soulRow(page, soul).click();
  await expect(picker(page)).toBeHidden();
}

async function expectToFit(page: Page, targets: Locator): Promise<void> {
  const { width } = page.viewportSize()!;
  for (const target of await targets.filter({ visible: true }).all()) {
    await target.scrollIntoViewIfNeeded();
    const box = (await target.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(MIN_TAP);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    const [across, down] = await target.evaluate((button) => {
      const range = document.createRange();
      range.selectNodeContents(button.querySelector('span')!);
      const [text, frame] = [range.getBoundingClientRect(), button.getBoundingClientRect()];
      return [frame.right - text.right, Math.min(text.top - frame.top, frame.bottom - text.bottom)];
    });
    expect(across).toBeGreaterThanOrEqual(NAME_MARGIN);
    expect(down).toBeGreaterThanOrEqual(0);
  }
}

const overflowOf = (page: Page, selector: string): Promise<number> => page.locator(selector).evaluate(({ scrollWidth, clientWidth }) => scrollWidth - clientWidth);

async function begin(page: Page): Promise<Level> {
  await page.getByRole('button', { name: 'Commencer' }).click();
  await expect(page.locator('#toast')).toContainText('Glisse un dragon');
  const [, biome, threat, difficulty, place] = (await page.evaluate(() => window.ryujin!.game.battle.level.id)).split(':');
  return trainingLevel(threat as Trial, Number(difficulty), Number(place), biome as Biome);
}

async function dragTo(page: Page, dragon: DragonId, hex: Hex): Promise<void> {
  const card = (await page.locator(`[data-dragon=${dragon}]`).boundingBox())!;
  const target = await page.evaluate((cell) => window.ryujin!.game.screenOf(cell), hex);
  await page.mouse.move(card.x + card.width / 2, card.y + card.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x, target.y, { steps: 6 });
  await page.mouse.up();
}

test('nine dragons fit a small phone and fight at the player level', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openTraining(page);
  await toggle(page, ...newcomers);
  await expect(page.locator('#drill-count')).toHaveText('9 sur 9');
  await toggle(page, 'Sango');
  await expect(page.locator('#drill-note')).toContainText('9 dragons au maximum');
  await expect(recruit(page, 'Sango')).toHaveAttribute('aria-pressed', 'false');
  await openTab(page, 'training/fight');
  await page.getByRole('button', { name: 'Siège' }).click();
  await page.locator('#drill-difficulty').fill('12');
  await begin(page);

  const { level, ranks } = await page.evaluate(() => {
    const { battle } = window.ryujin!.game;
    return { level: battle.level.id, ranks: Object.values(battle.ranks) };
  });
  expect(level).toMatch(/^training:forest:siege:12:/);
  expect(ranks).toEqual(Array(9).fill(7));
  const cards = page.locator('#tray .card');
  await expect(cards).toHaveCount(9);
  for (const card of await cards.all()) {
    const { x, y, width, height } = (await card.boundingBox())!;
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(MIN_TAP);
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x + width).toBeLessThanOrEqual(320);
    expect(y + height).toBeLessThanOrEqual(568);
  }
});

test('the name and the power of every dragon fit their card', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openTraining(page);
  for (let first = 0; first < dragonIds.length; first += 9) {
    const team = dragonIds.slice(Math.min(first, dragonIds.length - 9)).slice(0, 9);
    await page.evaluate((ranks) => window.ryujin!.start(1, ranks), sameRank(team, 1));
    await expect(page.locator('#tray .card')).toHaveCount(9);
    const spares = await page.locator('#tray .card').evaluateAll((cards, texts) => cards.flatMap((card) => {
      const label = card.querySelector('.card-name')!;
      return texts[(card as HTMLElement).dataset['dragon']!]!.map((words) => {
        label.textContent = words;
        const range = document.createRange();
        range.selectNodeContents(label);
        return { words, spare: card.clientWidth - range.getBoundingClientRect().width };
      });
    }), Object.fromEntries(team.map((id) => [id, [dragons[id].name, dragons[id].power.name]])));
    expect(spares.filter(({ spare }) => spare < NAME_MARGIN)).toEqual([]);
  }
});

test('Ishigaki stands on the road, the others beside it', async ({ page }) => {
  await openTraining(page);
  await toggle(page, 'Ishigaki');
  await expect(page.locator('#drill-note')).toContainText('Se pose sur le chemin');
  const road = roadCells(await begin(page));
  const middle = road[Math.trunc(road.length / 2)]!;
  await dragTo(page, 'okibi', middle);
  await expect(page.locator('#toast')).toHaveText('Pose Okibi sur une case d’herbe libre.');
  await dragTo(page, 'ishigaki', middle);
  await expect(page.locator('[data-dragon=ishigaki]')).toHaveClass(/is-placed/);
  await expect(page.locator('[data-dragon=ishigaki]')).toContainText('Rempart');
});

test('the fires of Kitsunebi cover the road, in training', async ({ page }) => {
  await openTraining(page);
  await toggle(page, 'Kitsunebi');
  const level = await begin(page);
  const road = roadCells(level);
  const beside = buildableCells(level).toSorted((a, b) => Math.min(...road.map((hex) => hexDistance(a, hex))) - Math.min(...road.map((hex) => hexDistance(b, hex))))[0]!;
  await dragTo(page, 'okibi', beside);
  await expect(page.locator('[data-dragon=okibi]')).toHaveClass(/is-placed/);
  await page.evaluate(() => window.ryujin!.game.battle.energy.fill(200));
  const next = buildableCells(level).find((hex) => hexDistance(hex, beside) > 0 && road.some((cell) => hexDistance(hex, cell) === 1))!;
  await dragTo(page, 'kitsunebi', next);
  await expect(page.locator('[data-dragon=kitsunebi]')).toHaveClass(/is-placed/);
  await page.waitForFunction(() => window.ryujin!.game.battle.wisps.length > 0);
  await page.locator('[data-dragon=kitsunebi]').click();
  await expect(page.locator('#toast')).toHaveText('Procession !');
  await page.waitForFunction(() => window.ryujin!.game.battle.wisps.length > 9);
});

test('a mirror copies its neighbour and repeats the last power, in training', async ({ page }) => {
  await openTraining(page);
  await toggle(page, 'Kagami');
  const level = await begin(page);
  const cells = buildableCells(level);
  const road = roadCells(level);
  const [first, second] = cells
    .flatMap((hex) => cells.filter((other) => hexDistance(hex, other) === 1).map((other) => [hex, other] as const))
    .toSorted((a, b) => Math.min(...road.map((hex) => hexDistance(a[0], hex))) - Math.min(...road.map((hex) => hexDistance(b[0], hex))))[0]!;
  await dragTo(page, 'hibana', first);
  await expect(page.locator('[data-dragon=hibana]')).toHaveClass(/is-placed/);
  await page.evaluate(() => window.ryujin!.game.battle.energy.fill(200));
  await dragTo(page, 'kagami', second);
  await expect(page.locator('[data-dragon=kagami]')).toHaveClass(/is-placed/);
  await page.waitForFunction(() => window.ryujin!.game.battle.enemies.length > 0);
  await page.evaluate(() => {
    for (const enemy of window.ryujin!.game.battle.enemies) Object.assign(enemy, { health: 1e9, maxHealth: 1e9, stunTicks: 1e6 });
  });
  await page.locator('[data-dragon=kagami]').click();
  await expect(page.locator('#toast')).toHaveText(/^Rien à rejouer/);
  await page.locator('[data-dragon=hibana]').click();
  await expect(page.locator('#toast')).toHaveText('Orage !');
  await page.locator('[data-dragon=kagami]').click();
  await expect(page.locator('#toast')).toHaveText('Écho : Orage !');
});

test('the panel of Tatsuko follows her while she grows', async ({ page }) => {
  await openTraining(page);
  await toggle(page, 'Tatsuko');
  const level = await begin(page);
  const road = roadCells(level);
  const seat = buildableCells(level).find((hex) => road.some((cell) => hexDistance(hex, cell) === 1) && !level.highlands?.some((cell) => hexDistance(hex, cell) === 0))!;
  await page.evaluate(() => window.ryujin!.game.battle.energy.fill(200));
  await dragTo(page, 'tatsuko', seat);
  await expect(page.locator('[data-dragon=tatsuko]')).toHaveClass(/is-placed/);
  const grow = (felled: number): Promise<void> => page.evaluate((count) => {
    window.ryujin!.game.battle.dragons[0]!.felled = count;
  }, felled);
  await page.locator('#scene').click({ position: await page.evaluate((hex) => window.ryujin!.game.screenOf(hex), seat) });
  await expect(page.locator('#details-text')).toContainText('sur 10 ennemis.');
  await expect(page.locator('#details-text')).toContainText('Portée\u00a0: 2 cases');
  await grow(10);
  await expect(page.locator('#details-text')).toContainText('sur 30 ennemis.');
  await expect(page.locator('#details-text')).toContainText('Portée\u00a0: 3 cases');
  await expect(page.locator('[data-dragon=tatsuko]')).toHaveClass(/is-ready/);
  await grow(30);
  await expect(page.locator('#details-text')).toContainText('Dernière forme atteinte.');
  await expect(page.locator('#details-text')).toContainText('Portée\u00a0: 4 cases');
  await expect(page.locator('[data-dragon=tatsuko]')).not.toHaveClass(/is-ready/);
  await page.locator('[data-dragon=tatsuko]').click();
  await expect(page.locator('#toast')).toHaveText('Tatsuko a déjà sa dernière forme.');
});

test('training can be left before placing a dragon, and remembers the choices', async ({ page }) => {
  await openTraining(page);
  await toggle(page, 'Okibi');
  await toggle(page, 'Tsukikage');
  await openTab(page, 'training/fight');
  await page.getByRole('button', { name: 'Cavalcade' }).click();
  await begin(page);
  await page.locator('#pause').click();
  await expect(page.locator('#veil')).toBeVisible();
  await page.locator('#resume').click();
  await expect(page.locator('#veil')).toBeHidden();
  expect(await page.evaluate(() => window.ryujin!.game.battle.tick)).toBe(0);
  await page.locator('#pause').click();
  await page.getByRole('button', { name: 'Quitter le niveau' }).click();
  await expect(page.locator('#training')).toBeVisible();
  await expect(page.locator('#toast')).not.toHaveClass(/is-visible/);

  await page.reload();
  await waitForGame(page);
  await page.getByRole('button', { name: 'Entraînement', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Cavalcade' })).toHaveAttribute('aria-pressed', 'true');
  await openTab(page, 'training/team');
  await expect(recruit(page, 'Okibi')).toHaveAttribute('aria-pressed', 'false');
  await expect(recruit(page, 'Tsukikage')).toHaveAttribute('aria-pressed', 'true');
});

test('training in the marsh opens a marsh level, and is remembered', async ({ page }) => {
  await openTraining(page);
  const [forest, marsh] = ['Forêt', 'Marais'].map((name) => page.locator('#drill-biomes').getByRole('button', { name }));
  await expect(forest!).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#drill-ground')).toBeHidden();
  await marsh!.click();
  await expect(forest!).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#drill-ground')).toContainText('Eau\u00a0: peu de cases pour tes dragons');
  const level = await begin(page);
  expect(level.biome).toBe('marsh');
  expect(await page.evaluate(() => window.ryujin!.game.battle.level)).toEqual(level);

  await page.reload();
  await waitForGame(page);
  await page.getByRole('button', { name: 'Entraînement', exact: true }).click();
  await expect(marsh!).toHaveAttribute('aria-pressed', 'true');
  await forest!.click();
  await expect(page.locator('#drill-ground')).toBeHidden();
  expect((await begin(page)).biome).toBe('forest');
});

test('the boss of every biome can be tried at once', async ({ page }) => {
  await openTraining(page);
  const boss = page.locator('#drill-threats').getByRole('button', { name: 'Boss' });
  await boss.click();
  await expect(page.locator('#drill-advice')).toContainText('son filet immobilise un dragon');
  await page.locator('#drill-biomes').getByRole('button', { name: 'Volcan' }).click();
  await expect(page.locator('#drill-advice')).toContainText('il met une armure aux ennemis proches');
  const level = await begin(page);
  expect(level).toMatchObject({ biome: 'volcano', lava: true });
  await expect(page.locator('#toast')).toHaveText('Glisse un dragon sur une case de cendre.');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(67, 48, 47)');
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Quitter le niveau' }).click();
  await page.getByRole('button', { name: 'Accueil', exact: true }).click();
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(67, 48, 47)');
  expect(level.waves.at(-1)!.groups[0]!.enemy).toBe('smith');
  expect(await page.evaluate(() => window.ryujin!.game.battle.level)).toEqual(level);
});

for (const [width, height] of [[320, 568], [393, 852], [812, 375]] as const) {
  test(`the terrains fit a screen of ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openTraining(page);
    const buttons = page.locator('#drill-biomes button');
    await expect(buttons).toHaveText(['Forêt', 'Marais', 'Récif', 'Volcan', 'Ciel d’orage']);
    await buttons.last().click();
    const boxes = await buttons.evaluateAll((all) => all.map((button) => ({ ...button.getBoundingClientRect().toJSON(), spare: button.clientWidth - button.scrollWidth }) as DOMRect & { spare: number }));
    for (const { x, right, height: tall, spare } of boxes) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(right).toBeLessThanOrEqual(width);
      expect(tall).toBeGreaterThanOrEqual(MIN_TAP);
      expect(spare).toBeGreaterThanOrEqual(0);
    }
    expect(boxes[0]!.y).toBe(boxes[1]!.y);
    expect(await overflowOf(page, '#training .page:not([hidden])')).toBe(0);
  });
}

test('training asks for at least one dragon and earns nothing', async ({ page }) => {
  let results = 0;
  await page.route('**/api/battles/**', (route) => {
    results += 1;
    return route.abort();
  });
  await openTraining(page);
  await toggle(page, 'Okibi', 'Shizuku', 'Hibana');
  await expect(page.getByRole('button', { name: 'Commencer' })).toBeDisabled();
  await openTab(page, 'training/souls');
  await expect(page.locator('#drill-bare')).toBeVisible();
  await expect(page.locator('.wearer:visible')).toHaveCount(0);
  await toggle(page, 'Sango');
  await begin(page);
  await page.evaluate(() => window.ryujin!.game.skip(20_000));
  await expect(page.locator('#result-title')).toHaveText('Défaite');
  await expect(page.locator('#gains')).toBeHidden();
  await page.locator('#leave').click();
  await expect(page.locator('#training')).toBeVisible();
  expect(results).toBe(0);
});

test('a soul follows its dragon into battle and is kept', async ({ page }) => {
  await openTraining(page);
  await expect(page.locator('#drill-worn')).toHaveText('0 sur 3');
  await openTab(page, 'training/souls');
  await expect(wearer(page, 'Okibi')).toHaveAccessibleName('Okibi, aucune âme');
  await offerSoul(page, 'Okibi');
  await expect(picker(page)).toHaveAccessibleName('Okibi');
  await expect(page.locator('#soul-none')).toBeDisabled();
  await expect(page.locator('#soul-shelves').getByRole('button')).toHaveCount(soulIds.length);
  await soulRow(page, 'fury').click();
  await expect(picker(page)).toBeHidden();
  await giveSoul(page, 'Hibana', 'ryujin');
  await expect(wearer(page, 'Okibi')).toHaveAccessibleName('Okibi, âme Fureur');
  await expect(page.locator('#drill-worn')).toHaveText('2 sur 3');

  const level = await begin(page);
  expect(await page.evaluate(() => window.ryujin!.game.battle.souls)).toEqual({ okibi: 'fury', hibana: 'ryujin' });
  const card = page.locator('[data-dragon=okibi]');
  await expect(card.locator('.soul-badge')).toBeVisible();
  await expect(card.locator('.soul-badge')).toHaveAttribute('data-soul', 'fury');
  await expect(card).toHaveAccessibleName('Okibi, coûte 3 d’énergie, âme Fureur');
  await expect(page.locator('[data-dragon=shizuku] .soul-badge')).toBeHidden();
  const road = roadCells(level);
  const middle = road[Math.trunc(road.length / 2)]!;
  const spot = buildableCells(level).toSorted((a, b) => hexDistance(a, middle) - hexDistance(b, middle))[0]!;
  await dragTo(page, 'okibi', spot);
  await expect(card).toHaveClass(/is-placed/);
  const { x, y } = await page.evaluate((cell) => window.ryujin!.game.screenOf(cell), spot);
  await page.mouse.click(x, y);
  await expect(page.locator('#details-name')).toHaveText('Okibi, niveau 7');
  await expect(page.locator('#details-soul')).toHaveText(`Âme Fureur\u00a0: ${effectOf('fury')}`);

  await page.reload();
  await waitForGame(page);
  await page.getByRole('button', { name: 'Entraînement', exact: true }).click();
  await openTab(page, 'training/souls');
  await expect(wearer(page, 'Okibi')).toHaveAccessibleName('Okibi, âme Fureur');
  await offerSoul(page, 'Okibi');
  await expect(soulRow(page, 'fury')).toHaveAttribute('aria-pressed', 'true');
  await expect(soulRow(page, 'fury')).toBeInViewport();
  await page.locator('#soul-none').click();
  await expect(wearer(page, 'Okibi')).toHaveAccessibleName('Okibi, aucune âme');
});

test('a soul that would do nothing cannot be chosen, and says why', async ({ page }) => {
  await openTraining(page);
  await toggle(page, 'Kurogane', 'Kurayami');
  await offerSoul(page, 'Kurayami');
  await expect(soulRow(page, 'spyglass')).toBeDisabled();
  await expect(soulRow(page, 'spyglass')).toContainText('Kurayami voit déjà toute la carte.');
  await expect(soulRow(page, 'piercing')).toBeEnabled();
  await expect(soulRow(page, 'wisdom')).toContainText('Sans effet à l’entraînement.');
  await picker(page).getByRole('button', { name: 'Retour' }).click();
  await expect(picker(page)).toBeHidden();
  await offerSoul(page, 'Kurogane');
  await expect(soulRow(page, 'piercing')).toBeDisabled();
  await expect(soulRow(page, 'piercing')).toContainText('Kurogane traverse déjà les boucliers.');
  await expect(soulRow(page, 'spyglass')).toBeEnabled();
  await page.touchscreen.tap(200, 8);
  await expect(picker(page)).toBeHidden();
  await expect(page.locator('#drill-worn')).toHaveText('0 sur 5');
});

test('one soul goes to the whole team, and leaves with its dragon', async ({ page }) => {
  await openTraining(page);
  await toggle(page, 'Kurayami');
  await giveSoul(page, 'Kurayami', 'force');
  await giveSoul(page, 'Toute l’équipe', 'spyglass');
  await expect(page.locator('#drill-worn')).toHaveText('4 sur 4');
  await expect(wearer(page, 'Hibana')).toHaveAccessibleName('Hibana, âme Longue-vue');
  await expect(wearer(page, 'Kurayami')).toHaveAccessibleName('Kurayami, âme Force');
  await toggle(page, 'Hibana');
  await openTab(page, 'training/souls');
  await expect(wearer(page, 'Hibana')).toBeHidden();
  await toggle(page, 'Hibana');
  await openTab(page, 'training/souls');
  await expect(wearer(page, 'Hibana')).toHaveAccessibleName('Hibana, aucune âme');
  await offerSoul(page, 'Toute l’équipe');
  await page.locator('#soul-none').click();
  await expect(page.locator('#drill-worn')).toHaveText('0 sur 4');
});

for (const [width, height] of [[320, 568], [393, 852]] as const) {
  test(`nine souls fit a screen of ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openTraining(page);
    await toggle(page, ...newcomers);
    await giveSoul(page, 'Toute l’équipe', 'slayer');
    await expect(page.locator('#drill-worn')).toHaveText('9 sur 9');
    await expectToFit(page, page.locator('.wearer'));
    expect(await overflowOf(page, '#training .page:not([hidden])')).toBe(0);
    await offerSoul(page, 'Dokunuma');
    await expect.poll(async () => (await page.locator('#soul-sheet').boundingBox())!.y + (await page.locator('#soul-sheet').boundingBox())!.height).toBe(height);
    await expectToFit(page, page.locator('.soul'));
    expect(await overflowOf(page, '#soul-shelves')).toBe(0);
    for (const button of await page.locator('#soul-picker footer button').all()) {
      const box = (await button.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(MIN_TAP);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
    }
    await picker(page).getByRole('button', { name: 'Retour' }).click();

    await begin(page);
    const hidden = await page.locator('#tray .card').evaluateAll((cards) => cards.flatMap((card) => {
      const badge = card.querySelector('.soul-badge')!.getBoundingClientRect();
      card.querySelector('.card-timer')!.textContent = '88';
      return ['.card-cost', '.card-timer', '.card-name'].filter((part) => {
        const range = document.createRange();
        range.selectNodeContents(card.querySelector(part)!);
        const text = range.getBoundingClientRect();
        return badge.width === 0 || (text.right > badge.left && text.left < badge.right && text.bottom > badge.top && text.top < badge.bottom);
      });
    }));
    expect(hidden).toEqual([]);
    expect(await overflowOf(page, 'html')).toBe(0);
  });
}

for (const [width, height] of [[320, 568], [393, 852]] as const) {
  test(`the end of a training battle tells what the souls brought, on ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openTraining(page);
    await giveSoul(page, 'Okibi', 'force');
    await giveSoul(page, 'Hibana', 'ryujin');
    const level = await begin(page);
    const cells = buildableCells(level).filter((cell) => roadCells(level).some((road) => hexDistance(cell, road) === 1));
    const chosen = (['okibi', 'hibana'] as const).map((dragon, i) => ({ dragon, hex: cells[Math.trunc(cells.length / 2) + i]! }));
    await page.evaluate((places) => {
      const { game } = window.ryujin!;
      for (const { dragon, hex } of places) while (game.place(dragon, hex) !== 'ok') game.skip(1);
      while (game.battle.status === 'running') game.skip(20);
    }, chosen);
    const row = (name: string) => page.locator('.effort').filter({ hasText: name });
    await expect(page.locator('#report-bare')).toHaveText(/^Le même combat sans tes âmes\s: (victoire|défaite)/);
    await expect(row('Okibi')).toContainText(/\d\sdégâts/);
    const gainOf = async (name: string): Promise<number> => {
      await expect(row(name).locator('strong')).toHaveText(/^\+\d+\s%$/);
      return Number.parseInt(await row(name).locator('strong').innerText(), 10);
    };
    expect(Math.abs((await gainOf('Okibi')) - souls.force.damage!)).toBeLessThanOrEqual(1);
    expect(await gainOf('Hibana')).toBeGreaterThanOrEqual(80);
    expect(await overflowOf(page, '#result')).toBe(0);
    await page.getByRole('button', { name: 'Rejouer' }).click();
    await expect(page.locator('#report')).toBeHidden();
  });
}
