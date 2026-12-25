import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import type { Player } from '@ryujin/server/protocol';
import { rings } from '../packages/client/src/scene/plates.ts';
import { waitForGame } from './explorer.ts';

const MIN_TAP = 44;
const newcomers = ['Ishigaki', 'Wakaba', 'Hayate', 'Tsurara', 'Dokunuma', 'Kurogane'];
const steps = [[4, 'easy', 'facile'], [5, 'fair', 'à ton niveau'], [8, 'fair', 'à ton niveau'], [9, 'hard', 'difficile'], [10, 'brutal', 'très difficile'], [20, 'brutal', 'très difficile']] as const;

const slider = (page: Page) => page.locator('#drill-difficulty');
const level = (page: Page) => page.locator('#drill-level');
const recruit = (page: Page, name: string) => page.locator('#drill-dragons').getByRole('button', { name });
const variableOf = (target: Locator, name: string) => target.evaluate((part, variable) => getComputedStyle(part).getPropertyValue(variable).trim(), name);

async function openTraining(page: Page, rank = 7): Promise<void> {
  const player: Player = { name: 'Élève', rank, experience: 0, shards: 0, dragons: [], team: [], sealed: 0, souls: [], won: [] };
  await page.route('**/api/me', (route) => route.fulfill({ json: player }));
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await page.getByRole('button', { name: 'Entraînement', exact: true }).click();
  await expect(page.locator('#training')).toBeVisible();
}

test('the handle, the colour and the word follow the difficulty', async ({ page }) => {
  await openTraining(page);
  for (const [difficulty, effort, word] of steps) {
    await slider(page).fill(String(difficulty));
    await expect(slider(page)).toHaveAttribute('data-effort', effort);
    await expect(slider(page)).toHaveAttribute('aria-valuetext', `${difficulty}, ${word}`);
    await expect(level(page)).toHaveText(`${difficulty}, ${word}`);
    expect(await variableOf(slider(page), '--effort')).toBe(rings[effort]);
    expect(Number(await variableOf(slider(page), '--share'))).toBeCloseTo((difficulty - 1) / 19, 3);
  }
});

test('picking more dragons does not change the difficulty', async ({ page }) => {
  await openTraining(page);
  await slider(page).fill('9');
  for (const name of newcomers) await recruit(page, name).click();
  await expect(page.locator('#drill-count')).toHaveText('9 sur 9');
  await expect(slider(page)).toHaveAttribute('data-effort', 'hard');
});

for (const [rank, effort, word] of [[7, 'brutal', 'très difficile'], [60, 'easy', 'facile']] as const) {
  test(`the choices kept from last time open with the right handle at level ${rank}`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('ryujin.training', JSON.stringify({ threat: 'siege', difficulty: 12, team: ['okibi'] })));
    await openTraining(page, rank);
    await expect(slider(page)).toHaveValue('12');
    await expect(slider(page)).toHaveAttribute('data-effort', effort);
    await expect(level(page)).toHaveText(`12, ${word}`);
  });
}

test('the difficulty of a great player stays easy up to the end', async ({ page }) => {
  await openTraining(page, 60);
  await slider(page).fill('20');
  await expect(slider(page)).toHaveAttribute('data-effort', 'easy');
  expect(Number(await variableOf(slider(page), '--share'))).toBe(1);
});

test('the slider lets the page scroll and answers the keyboard', async ({ page }) => {
  await openTraining(page);
  await expect(slider(page)).toHaveCSS('touch-action', 'pan-y');
  expect((await slider(page).boundingBox())!.height).toBeGreaterThanOrEqual(MIN_TAP);
  await expect(slider(page)).toHaveValue('7');
  await slider(page).focus();
  await page.keyboard.press('ArrowRight');
  await expect(slider(page)).toHaveValue('8');
  await expect(slider(page)).toHaveCSS('outline-style', 'solid');
});

test('the word stays on one line on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openTraining(page);
  await slider(page).fill('20');
  await expect(level(page)).toHaveText('20, très difficile');
  const lines = await level(page).evaluate((output) => {
    const range = document.createRange();
    range.selectNodeContents(output);
    return new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size;
  });
  expect(lines).toBe(1);
  expect(await page.locator('#training').evaluate((panel) => panel.scrollWidth - panel.clientWidth)).toBe(0);
});
