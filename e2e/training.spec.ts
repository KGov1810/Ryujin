import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { Player } from '@ryujin/server/protocol';
import { dragonIds, dragons, roadCells, sameRank, trainingLevel } from '@ryujin/sim';
import type { DragonId, Hex, ThreatId } from '@ryujin/sim';
import { waitForGame } from './explorer.ts';

const player: Player = { name: 'Élève', rank: 7, experience: 0, shards: 0, dragons: [], team: [], won: [] };
const newcomers = ['Ishigaki', 'Wakaba', 'Hayate', 'Tsurara', 'Dokunuma', 'Kurogane'];
const MIN_TAP = 44;
const NAME_MARGIN = 2;

async function openTraining(page: Page): Promise<void> {
  await page.route('**/api/me', (route) => route.fulfill({ json: player }));
  await page.goto('/?debug');
  await waitForGame(page);
  await page.getByRole('button', { name: 'Entraînement', exact: true }).click();
  await expect(page.locator('#drill-count')).toHaveText('3 sur 9');
}

const recruit = (page: Page, name: string) => page.locator('#drill-dragons').getByRole('button', { name });

async function begin(page: Page): Promise<Hex[]> {
  await page.getByRole('button', { name: 'Commencer' }).click();
  await expect(page.locator('#toast')).toContainText('Glisse un dragon');
  const [, threat, difficulty, place] = (await page.evaluate(() => window.ryujin!.game.battle.level.id)).split(':');
  return roadCells(trainingLevel(threat as ThreatId, Number(difficulty), Number(place)));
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
  for (const name of newcomers) await recruit(page, name).click();
  await expect(page.locator('#drill-count')).toHaveText('9 sur 9');
  await recruit(page, 'Sango').click();
  await expect(page.locator('#drill-note')).toContainText('9 dragons au maximum');
  await expect(recruit(page, 'Sango')).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Siège' }).click();
  await page.locator('#drill-difficulty').fill('12');
  await begin(page);

  const { level, ranks } = await page.evaluate(() => {
    const { battle } = window.ryujin!.game;
    return { level: battle.level.id, ranks: Object.values(battle.ranks) };
  });
  expect(level).toMatch(/^training:siege:12:/);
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

test('the name and the power of the twenty dragons fit their card', async ({ page }) => {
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
  await recruit(page, 'Ishigaki').click();
  await expect(page.locator('#drill-note')).toContainText('Se pose sur le chemin');
  const road = await begin(page);
  const middle = road[Math.trunc(road.length / 2)]!;
  await dragTo(page, 'okibi', middle);
  await expect(page.locator('#toast')).toHaveText('Pose Okibi sur une case d’herbe libre.');
  await dragTo(page, 'ishigaki', middle);
  await expect(page.locator('[data-dragon=ishigaki]')).toHaveClass(/is-placed/);
  await expect(page.locator('[data-dragon=ishigaki]')).toContainText('Rempart');
});

test('training can be left before placing a dragon, and remembers the choices', async ({ page }) => {
  await openTraining(page);
  await recruit(page, 'Okibi').click();
  await recruit(page, 'Tsukikage').click();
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
  await expect(recruit(page, 'Okibi')).toHaveAttribute('aria-pressed', 'false');
  await expect(recruit(page, 'Tsukikage')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Cavalcade' })).toHaveAttribute('aria-pressed', 'true');
});

test('training asks for at least one dragon and earns nothing', async ({ page }) => {
  let results = 0;
  await page.route('**/api/battles/**', (route) => {
    results += 1;
    return route.abort();
  });
  await openTraining(page);
  for (const name of ['Okibi', 'Shizuku', 'Hibana']) await recruit(page, name).click();
  await expect(page.getByRole('button', { name: 'Commencer' })).toBeDisabled();
  await recruit(page, 'Sango').click();
  await begin(page);
  await page.evaluate(() => window.ryujin!.game.skip(20_000));
  await expect(page.locator('#result-title')).toHaveText('Défaite');
  await expect(page.locator('#gains')).toBeHidden();
  await page.locator('#leave').click();
  await expect(page.locator('#training')).toBeVisible();
  expect(results).toBe(0);
});
