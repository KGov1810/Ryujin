import type { Locator, Page } from '@playwright/test';
import type { Player } from '@ryujin/server/protocol';
import { dragonIds } from '@ryujin/sim';
import { rings } from '../packages/client/src/scene/plates.ts';
import { noQuests } from '../packages/client/test/players.ts';
import { drawingOf } from './drawings.ts';
import { openCard, openMap, openTab, waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const MIN_TAP = 44;
const SIZES = [{ width: 320, height: 568 }, { width: 360, height: 740 }, { width: 393, height: 852 }, { width: 852, height: 393 }];
const tints = { '#f3d79f': 'fresh', '#8d7a60': 'old', '#e0503a': 'bright', '#7d3a30': 'dull' };
const newcomers = ['Ishigaki', 'Wakaba', 'Hayate', 'Tsurara', 'Dokunuma', 'Kurogane'];
const steps = [[4, 'easy', 'facile'], [5, 'fair', 'à ton niveau'], [8, 'fair', 'à ton niveau'], [9, 'hard', 'difficile'], [10, 'brutal', 'très difficile'], [20, 'brutal', 'très difficile']] as const;

const slider = (page: Page) => page.locator('#drill-difficulty');
const level = (page: Page) => page.locator('#drill-level');
const recruit = (page: Page, name: string) => page.locator('#drill-dragons').getByRole('button', { name });
const variableOf = (target: Locator, name: string) => target.evaluate((part, variable) => getComputedStyle(part).getPropertyValue(variable).trim(), name);

function lookOf(tile: Locator) {
  return tile.evaluate((plaque) => {
    const { backgroundImage, color, filter } = getComputedStyle(plaque);
    return { wood: backgroundImage, eaves: getComputedStyle(plaque, '::before').backgroundImage, color, glow: filter.includes('drop-shadow'), portrait: getComputedStyle(plaque.querySelector('img')!).filter };
  });
}

async function tintOf(page: Page, image: string): Promise<string> {
  if (image === 'none') return 'none';
  const drawing = await drawingOf(page, image);
  return Object.entries(tints).find(([colour]) => drawing.includes(colour))?.[1] ?? 'unknown';
}

function problemsOf(page: Page, tiles: string): Promise<string[]> {
  return page.locator(tiles).evaluateAll((plaques, least) => plaques.flatMap((plaque) => {
    const kept = plaque.getAttribute('aria-pressed')!;
    const problems = ['false', 'true'].flatMap((pressed) => {
      plaque.setAttribute('aria-pressed', pressed);
      const box = plaque.getBoundingClientRect();
      const eave = Number.parseFloat(getComputedStyle(plaque).getPropertyValue('--eave'));
      const faults = [...plaque.querySelectorAll('b, span')].filter((text) => text.textContent).flatMap((text) => {
        const range = document.createRange();
        range.selectNodeContents(text);
        const words = range.getBoundingClientRect();
        const room = Math.min(words.left - box.left, box.right - words.right) - eave;
        const name = `${text.textContent} (${pressed})`;
        return [...(room >= 2 ? [] : [`${name} touches the edge`]), ...(words.bottom <= box.bottom && words.top >= box.top ? [] : [`${name} is cut`])];
      });
      if (plaque.scrollWidth > plaque.clientWidth) faults.push(`${plaque.textContent} sticks out`);
      if (Math.min(box.width, box.height) < least) faults.push(`${plaque.textContent} is too small`);
      return faults;
    });
    plaque.setAttribute('aria-pressed', kept);
    return problems;
  }), MIN_TAP);
}

function crossingsOf(tile: Locator): Promise<string[]> {
  return tile.evaluate((plaque) => {
    const box = plaque.getBoundingClientRect();
    const style = getComputedStyle(plaque);
    const check = getComputedStyle(plaque, '::after');
    const [top, right, width, height] = [check.top, check.right, check.width, check.height].map(Number.parseFloat) as [number, number, number, number];
    const areaOf = (part: string) => plaque.querySelector(part)!.getBoundingClientRect();
    const areas = {
      eaves: new DOMRect(box.left, box.top, box.width, Number.parseFloat(style.getPropertyValue('--roof'))),
      check: new DOMRect(box.right - right - width, box.top + top, width, height),
      soul: areaOf('.soul-badge'),
      fusions: areaOf('.fusions'),
      name: areaOf('b'),
      level: areaOf('span'),
    };
    const empty = Object.entries(areas).filter(([, area]) => !(area.width > 0 && area.height > 0)).map(([name]) => `${name} is missing`);
    const pairs = Object.entries(areas).flatMap(([name, area], place, all) => all.slice(place + 1).map(([other, next]) => [name, area, other, next] as const));
    const crossed = pairs.filter(([, one, , next]) => Math.min(one.right, next.right) - Math.max(one.left, next.left) > 0.5 && Math.min(one.bottom, next.bottom) - Math.max(one.top, next.top) > 0.5);
    return [...empty, ...crossed.map(([name, , other]) => `${name} covers ${other}`)];
  });
}

async function openTraining(page: Page, rank = 7): Promise<void> {
  const player: Player = { name: 'Élève', rank, experience: 0, shards: 0, dragons: [], team: [], sealed: 0, events: [], quests: noQuests, lesson: null, tips: [], eventsEndIn: 3_600_000, souls: [], won: [] };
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
    expect(await drawingOf(page, await variableOf(slider(page), '--votive'))).toContain(rings[effort]);
    expect(Number(await variableOf(slider(page), '--share'))).toBeCloseTo((difficulty - 1) / 19, 3);
  }
});

test('picking more dragons does not change the difficulty', async ({ page }) => {
  await openTraining(page);
  await slider(page).fill('9');
  await openTab(page, 'training/team');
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

async function swipe(page: Page, from: { x: number; y: number }, by: { x: number; y: number }): Promise<void> {
  const finger = await page.context().newCDPSession(page);
  await finger.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [from] });
  for (let step = 1; step <= 10; step += 1) {
    await finger.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (by.x * step) / 10, y: from.y + (by.y * step) / 10 }] });
    await page.waitForTimeout(16);
  }
  await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

const savedDifficulty = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem('ryujin.training')!) as { difficulty: number }).difficulty);

for (const place of [0.2, 0.5, 0.8]) {
  test(`scrolling the page from ${place * 100} % of the rope keeps the difficulty`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await openTraining(page);
    await slider(page).fill('10');
    await page.locator('#drill-fight').evaluate((panel) => (panel.scrollTop = 160));
    const box = (await slider(page).boundingBox())!;
    await swipe(page, { x: box.x + box.width * place, y: box.y + box.height / 2 }, { x: 0, y: 150 });
    await expect.poll(() => page.locator('#drill-fight').evaluate((panel) => panel.scrollTop)).toBeLessThan(110);
    await expect(slider(page)).toHaveValue('10');
    await expect(level(page)).toHaveText('10, très difficile');
    expect(await savedDifficulty(page)).toBe(10);
  });
}

test('sliding the handle sideways changes the difficulty', async ({ page }) => {
  await openTraining(page);
  await slider(page).fill('10');
  const box = (await slider(page).boundingBox())!;
  await swipe(page, { x: box.x + 23 + ((box.width - 46) * 9) / 19, y: box.y + box.height / 2 }, { x: 80, y: 0 });
  await expect.poll(async () => Number(await slider(page).inputValue())).toBeGreaterThan(12);
  expect(await savedDifficulty(page)).toBe(Number(await slider(page).inputValue()));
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
  expect(await page.locator('#drill-fight').evaluate((panel) => panel.scrollWidth - panel.clientWidth)).toBe(0);
});

for (const size of SIZES) {
  test(`every name fits its plaque at ${size.width}×${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await openTraining(page);
    await openTab(page, 'training/team');
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('#drill-dragons .recruit')).toHaveCount(dragonIds.length);
    expect(await problemsOf(page, '#drill-dragons .recruit')).toEqual([]);
  });
}

test('a chosen plaque is fresh and glows, the others are old', async ({ page }) => {
  await openTraining(page);
  await openTab(page, 'training/team');
  for (const [okibi, kurayami] of [[true, false], [false, true]] as const) {
    for (const [name, isChosen] of [['Okibi', okibi], ['Kurayami', kurayami]] as const) {
      await expect(recruit(page, name)).toHaveAttribute('aria-pressed', String(isChosen));
      const { wood, eaves, color, glow, portrait } = await lookOf(recruit(page, name));
      expect({ name, wood: await tintOf(page, wood), eaves: await tintOf(page, eaves), color, glow, isBright: portrait === 'none' }).toEqual(
        isChosen
          ? { name, wood: 'fresh', eaves: 'bright', color: 'rgb(30, 16, 5)', glow: true, isBright: true }
          : { name, wood: 'old', eaves: 'dull', color: 'rgb(255, 255, 255)', glow: false, isBright: false },
      );
    }
    await recruit(page, 'Okibi').click();
    await recruit(page, 'Kurayami').click();
  }
});

test('neighbours do not share the same wood', async ({ page }) => {
  await openTraining(page);
  await openTab(page, 'training/team');
  const looks = await Promise.all(['Ishigaki', 'Wakaba', 'Hayate'].map((name) => lookOf(recruit(page, name))));
  expect(new Set(looks.map(({ wood }) => wood)).size).toBe(3);
});

async function openTeam(page: Page, count: number): Promise<void> {
  const owned = dragonIds.slice(0, count);
  const player: Player = {
    name: 'Élève',
    rank: 60,
    experience: 0,
    shards: 0,
    dragons: owned.map((id) => ({ id, rank: 60, experience: 0, fusions: 5, spares: 0 })),
    team: owned.slice(0, 3),
    sealed: 0,
    events: [],
    quests: noQuests,
    lesson: null,
    tips: [],
    eventsEndIn: 3_600_000,
    souls: [{ id: 1, soul: 'fury', dragon: owned[0]! }],
    won: [],
  };
  await page.route('**/api/me', (route) => route.fulfill({ json: player }));
  await page.route('**/api/friends', (route) => route.fulfill({ json: [] }));
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await openMap(page);
  await openCard(page);
  await page.locator('#open-squad').click();
  await expect(page.locator('#squad-dragons .recruit')).toHaveCount(count);
  await page.evaluate(() => document.fonts.ready);
}

for (const size of SIZES) {
  for (const count of [3, 9, 20]) {
    test(`the team plaques fit with ${count} dragons at ${size.width}×${size.height}`, async ({ page }) => {
      await page.setViewportSize(size);
      await openTeam(page, count);
      expect(await problemsOf(page, '#squad-dragons .recruit')).toEqual([]);
      expect(await crossingsOf(page.locator('#squad-dragons .recruit').first())).toEqual([]);
    });
  }
}

test('a team plaque wears the same wood as in training', async ({ page }) => {
  await openTeam(page, 9);
  const plaques = page.locator('#squad-dragons .recruit');
  for (const [place, wood, eaves] of [[0, 'fresh', 'bright'], [8, 'old', 'dull']] as const) {
    const look = await lookOf(plaques.nth(place));
    expect({ wood: await tintOf(page, look.wood), eaves: await tintOf(page, look.eaves), glow: look.glow }).toEqual({ wood, eaves, glow: wood === 'fresh' });
  }
});
