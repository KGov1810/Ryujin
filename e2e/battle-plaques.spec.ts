import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { dragonIds, dragons, sameRank } from '@ryujin/sim';
import { drawingOf } from './drawings.ts';
import { waitForGame } from './explorer.ts';

const SIZES = [3, 4, 5, 9] as const;
const tints = { '#f3d79f': 'fresh', '#8d7a60': 'old', '#e4644d': 'lacquer', '#e0503a': 'bright', '#7d3a30': 'dull', '#ffe489': 'gold' };
const SCREENS = [{ width: 320, height: 568 }, { width: 360, height: 740 }, { width: 393, height: 852 }, { width: 852, height: 393 }];
const HEIGHTS = { portrait: { 3: 128, 4: 100, 5: 74, 9: 74 }, landscape: { 3: 98, 4: 98, 5: 64, 9: 64 } };
const WINDOWS = { portrait: { 3: 48, 4: 52, 5: 32, 9: 32 }, landscape: { 3: 38, 4: 52, 5: 30, 9: 30 } };
const words = [...dragonIds.flatMap((id) => [dragons[id].name, dragons[id].power.name]), 'Libérer'];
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
    const kept = card.getAttribute('class')!;
    card.setAttribute('class', `card ${added}`);
    const style = getComputedStyle(card);
    const [glow, wood] = ['::before', '::after'].map((part) => getComputedStyle(card, part)) as [CSSStyleDeclaration, CSSStyleDeclaration];
    const recharge = card.querySelector('.card-recharge')!;
    const look = {
      layers: wood.content === 'none' ? [] : wood.backgroundImage.match(/url\("[^"]*"\)/g) ?? [],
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
    card.setAttribute('class', kept);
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
  const other = await lookAs(page, 'is-placed');
  for (const classes of ['is-selected', 'is-placed is-ready']) {
    const { shadow, halo, haloDepth, depth } = await lookAs(page, classes);
    expect({ classes, shadow, haloDepth }).toEqual({ classes, shadow: 'none', haloDepth: '-1' });
    expect(halo).not.toBe('none');
    expect(Number(other.depth), classes).toBeGreaterThan(Number(depth) || 0);
  }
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
    const kept = button.getAttribute('class')!;
    const seen = all.map((classes) => {
      button.setAttribute('class', `card ${classes}`);
      return getComputedStyle(button).outlineStyle;
    });
    button.setAttribute('class', kept);
    return seen;
  }, states.map(([classes]) => classes));
  expect(outlines).toEqual(states.map(() => 'solid'));
});

for (const size of SCREENS) {
  const lay = size.width > size.height ? 'landscape' : 'portrait';
  const at = `${size.width}×${size.height}`;

  test(`cards and energy keep their height, and the portrait its room, at ${at}`, async ({ page }) => {
    await page.setViewportSize(size);
    await openBattle(page, 3);
    for (const count of SIZES) {
      await deal(page, count);
      const { cards, energy, portraits } = await page.locator('#dock').evaluate((dock) => {
        const heightsOf = (selector: string) => [...dock.querySelectorAll(selector)].map((part) => part.getBoundingClientRect().height);
        return { cards: heightsOf('.card'), energy: heightsOf('.energy'), portraits: heightsOf('.card img') };
      });
      expect({ count, heights: [...new Set([...cards, ...energy].map(Math.round))] }).toEqual({ count, heights: [HEIGHTS[lay][count]] });
      expect(Math.min(...portraits), `${count} dragons`).toBeGreaterThanOrEqual(WINDOWS[lay][count]);
    }
  });

  test(`every name and power stays on the wood at ${at}`, async ({ page }) => {
    await page.setViewportSize(size);
    await openBattle(page, 3);
    for (const count of SIZES) {
      await deal(page, count);
      const tight = await page.locator('#tray .card').evaluateAll((cards, all) => cards.flatMap((card) => {
        const label = card.querySelector('.card-name')!;
        const kept = label.textContent;
        const eave = Number.parseFloat(getComputedStyle(card).getPropertyValue('--eave'));
        const faults = all.flatMap((word) => {
          label.textContent = word;
          const range = document.createRange();
          range.selectNodeContents(label);
          const [text, box] = [range.getBoundingClientRect(), card.getBoundingClientRect()];
          const room = Math.min(text.left - box.left, box.right - text.right) - eave;
          return room >= 1 && text.bottom <= box.bottom && range.getClientRects().length === 1 ? [] : [`${word} ${room.toFixed(1)}`];
        });
        label.textContent = kept;
        return faults;
      }), words);
      expect({ count, tight: [...new Set(tight)] }).toEqual({ count, tight: [] });
    }
  });

  test(`nothing covers the price, the countdown, the name or the soul at ${at}`, async ({ page }) => {
    await page.setViewportSize(size);
    await openBattle(page, 3);
    for (const count of SIZES) {
      await deal(page, count);
      const crossed = await page.locator('#tray').evaluate((tray) => {
        const cards = [...tray.querySelectorAll<HTMLElement>('.card')];
        const kept = cards.map((card) => [...card.querySelectorAll('.card-timer, .card-cost b')].map((part) => part.textContent));
        for (const card of cards) {
          card.querySelector('.card-timer')!.textContent = '88';
          card.querySelector('.card-cost b')!.textContent = '20';
          card.querySelector<HTMLElement>('.soul-badge')!.dataset['soul'] = 'force';
        }
        const textOf = (part: Element) => {
          const range = document.createRange();
          range.selectNodeContents(part);
          const [words, box] = [range.getBoundingClientRect(), part.getBoundingClientRect()];
          return new DOMRect(words.left, box.top, words.width, box.height);
        };
        const meet = (one: DOMRect, other: DOMRect) => Math.min(one.right, other.right) - Math.max(one.left, other.left) > 0.5 && Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top) > 0.5;
        const faults = cards.flatMap((card) => {
          const part = (name: string) => card.querySelector(name)!;
          const price = part('.card-cost').getBoundingClientRect();
          const areas = Object.entries({ price, timer: textOf(part('.card-timer')), name: textOf(part('.card-name')), soul: part('.soul-badge').getBoundingClientRect() });
          const pairs = areas.flatMap(([name, area], place) => areas.slice(place + 1).filter(([, next]) => meet(area, next)).map(([other]) => `${name} meets ${other}`));
          const empty = areas.filter(([, area]) => area.width === 0).map(([name]) => `${name} is missing`);
          const strays = cards.some((other) => other !== card && meet(price, other.getBoundingClientRect())) || price.left < 0 || price.right > innerWidth ? ['price leaves its card'] : [];
          return [...pairs, ...empty, ...strays];
        });
        cards.forEach((card, i) => {
          delete card.querySelector<HTMLElement>('.soul-badge')!.dataset['soul'];
          card.querySelectorAll('.card-timer, .card-cost b').forEach((part, j) => (part.textContent = kept[i]![j]!));
        });
        return [...new Set(faults)];
      });
      expect({ count, crossed }).toEqual({ count, crossed: [] });
    }
  });
}

test('the row keeps its width in landscape', async ({ page }) => {
  await page.setViewportSize({ width: 852, height: 393 });
  await openBattle(page, 3);
  for (const count of [3, 9]) {
    await deal(page, count);
    const widths = await page.locator('#dock').evaluate((dock) => {
      const before = dock.getBoundingClientRect().width;
      const labels = [...dock.querySelectorAll('.card-name')];
      const kept = labels.map((label) => label.textContent);
      for (const label of labels) label.textContent = 'Raz-marée';
      const after = dock.getBoundingClientRect().width;
      labels.forEach((label, i) => (label.textContent = kept[i]!));
      return [before, after];
    });
    expect({ count, widths }).toEqual({ count, widths: [344, 344] });
  }
});

test('the energy counter wears the dark timber', async ({ page }) => {
  await openBattle(page, 3);
  const [energy, chip] = await Promise.all(['.energy', '#top .chip'].map((part) => page.locator(part).first().evaluate((box) => getComputedStyle(box).borderImageSource)));
  expect(chip).toContain('url(');
  expect(energy).toBe(chip);
});
