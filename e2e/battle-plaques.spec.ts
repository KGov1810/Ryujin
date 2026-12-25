import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { dragonIds, sameRank } from '@ryujin/sim';
import { drawingOf } from './drawings.ts';
import { waitForGame } from './explorer.ts';

const SIZES = [3, 4, 5, 9] as const;
const tints = { '#f3d79f': 'fresh', '#8d7a60': 'old', '#e4644d': 'lacquer', '#e0503a': 'bright', '#7d3a30': 'dull', '#ffe489': 'gold' };
const INK = 'rgb(30, 16, 5)';
const WHITE = 'rgb(255, 255, 255)';
const states = [
  ['', 'fresh', 'bright', INK],
  ['is-selected', 'fresh', 'bright', INK],
  ['is-short', 'old', 'dull', WHITE],
  ['is-short is-selected', 'old', 'dull', WHITE],
  ['is-placed', 'old', 'dull', WHITE],
  ['is-placed is-short', 'old', 'dull', WHITE],
  ['is-placed is-ready', 'lacquer', 'gold', WHITE],
  ['is-placed is-held', 'old', 'dull', WHITE],
  ['is-placed is-ready is-held', 'old', 'dull', WHITE],
] as const;

async function deal(page: Page, count: number): Promise<void> {
  await page.evaluate((ranks) => window.ryujin!.start(1, ranks), sameRank(dragonIds.slice(0, count), 1));
  await expect(page.locator('#tray .card')).toHaveCount(count);
  await page.evaluate(() => document.fonts.ready);
}

async function openBattle(page: Page, count: number): Promise<void> {
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await deal(page, count);
}

const lookAs = (page: Page, classes: string) =>
  page.locator('#tray .card').first().evaluate((card, added) => {
    const kept = card.className;
    card.className = `card ${added}`;
    const style = getComputedStyle(card);
    const [glow, wood] = ['::before', '::after'].map((part) => getComputedStyle(card, part)) as [CSSStyleDeclaration, CSSStyleDeclaration];
    const recharge = card.querySelector('.card-recharge')!;
    const look = {
      layers: wood.backgroundImage.match(/url\("[^"]*"\)/g) ?? [],
      ink: style.color,
      isGrey: getComputedStyle(card.querySelector('img')!).filter.includes('grayscale'),
      hasNet: getComputedStyle(recharge).backgroundImage.includes('repeating'),
      hasVeil: getComputedStyle(recharge, '::before').display !== 'none',
      filters: [style, glow, wood].map(({ filter }) => filter),
      shadow: style.boxShadow,
      halo: glow.content === 'none' ? 'none' : glow.boxShadow,
      haloDepth: glow.zIndex,
      depth: style.zIndex,
    };
    card.className = kept;
    return look;
  }, classes);

async function tintOf(page: Page, image: string | undefined): Promise<string> {
  if (!image) return 'none';
  const drawing = await drawingOf(page, image);
  return Object.entries(tints).find(([colour]) => drawing.includes(colour))?.[1] ?? 'unknown';
}

test('the wood and the roof tell what a card can do', async ({ page }) => {
  await openBattle(page, 3);
  for (const [classes, wood, eaves, ink] of states) {
    const look = await lookAs(page, classes);
    const isHeld = classes.includes('is-held');
    expect({ classes, eaves: await tintOf(page, look.layers[0]), wood: await tintOf(page, look.layers[1]), ink: look.ink, isGrey: look.isGrey, hasNet: look.hasNet, hasVeil: look.hasVeil, hasHalo: look.halo !== 'none' })
      .toEqual({ classes, eaves, wood, ink, isGrey: classes.includes('is-short'), hasNet: isHeld, hasVeil: !isHeld, hasHalo: classes.includes('is-selected') || (wood === 'lacquer') });
  }
});

test('neighbours do not share the same wood', async ({ page }) => {
  await openBattle(page, 3);
  const woods = await page.locator('#tray .card').evaluateAll((cards) => cards.map((card) => getComputedStyle(card, '::after').backgroundImage));
  expect(new Set(woods).size).toBe(3);
});

test('the veil and the net cover the portrait only', async ({ page }) => {
  await openBattle(page, 3);
  for (const count of SIZES) {
    await deal(page, count);
    const gaps = await page.locator('#tray .card').evaluateAll((cards) => cards.map((card) => {
      const [portrait, veil] = ['img', '.card-recharge'].map((part) => card.querySelector(part)!.getBoundingClientRect()) as [DOMRect, DOMRect];
      return Math.max(...(['left', 'top', 'right', 'bottom'] as const).map((side) => Math.abs(portrait[side] - veil[side])));
    }));
    expect(Math.max(...gaps)).toBeLessThanOrEqual(1);
  }
});

test('the glow stays behind the roof and the neighbours', async ({ page }) => {
  await openBattle(page, 3);
  const [chosen, other] = [await lookAs(page, 'is-selected'), await lookAs(page, '')];
  expect(chosen.shadow).toBe('none');
  expect(chosen.halo).not.toBe('none');
  expect(chosen.haloDepth).toBe('-1');
  expect(Number(other.depth)).toBeGreaterThan(Number(chosen.depth) || 0);
});

test('a card casts no filtered shadow', async ({ page }) => {
  await openBattle(page, 3);
  for (const [classes] of states) expect((await lookAs(page, classes)).filters.join()).not.toContain('drop-shadow');
});

test('the keyboard outline shows in every state', async ({ page }) => {
  await openBattle(page, 3);
  await page.locator('#pause').focus();
  const card = page.locator('#tray .card').first();
  for (let i = 0; i < 12 && !(await card.evaluate((button) => button === document.activeElement)); i++) await page.keyboard.press('Tab');
  const outlines = await card.evaluate((button, all) => {
    const kept = button.className;
    const seen = all.map((classes) => {
      button.className = `card ${classes}`;
      return getComputedStyle(button).outlineStyle;
    });
    button.className = kept;
    return seen;
  }, states.map(([classes]) => classes));
  expect(outlines).toEqual(states.map(() => 'solid'));
});
