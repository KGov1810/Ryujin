import type { Page } from '@playwright/test';
import type { Player } from '@ryujin/server/protocol';
import { noQuests } from '../packages/client/test/players.ts';
import { openMap, tapPlace, waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const SMALL = { width: 320, height: 568 };
const player: Player = { name: 'Aperçu', rank: 1, experience: 0, shards: 0, dragons: [], team: [], sealed: 0, events: [], quests: noQuests, lesson: null, tips: [], eventsEndIn: 3_600_000, souls: [], won: [] };

async function openAsMember(page: Page, part: Partial<Player> = {}): Promise<void> {
  await page.route('**/api/me', (route) => route.fulfill({ json: { ...player, ...part } }));
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await expect(page.locator('#player-name')).toHaveText(player.name);
}

async function open(page: Page): Promise<void> {
  await page.goto('/?debug&drawing=page');
  await page.getByRole('button', { name: 'Jouer' }).click();
  await expect(page.locator('#toast')).toContainText('Glisse un dragon');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.rouse')).toHaveCount(0);
}

const press = (page: Page, selector: string, times = 1, isHeld = false) =>
  page.evaluate(
    ([target, count, held]) => {
      const button = document.querySelector<HTMLButtonElement>(target)!;
      const { left, top } = button.getBoundingClientRect();
      for (let i = 0; i < count; i++) {
        button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: left + 8, clientY: top + 8 }));
        if (!held) button.click();
      }
      const effects = [...document.querySelectorAll<HTMLElement>('.rouse')];
      return {
        screen: document.body.dataset['screen'],
        elements: effects.map((effect) => effect.dataset['element']),
        horns: document.querySelectorAll('.rouse-horn').length,
        end: Math.max(0, ...effects.flatMap((effect) => effect.getAnimations({ subtree: true }).map((animation) => Number(animation.effect!.getComputedTiming().endTime)))),
      };
    },
    [selector, times, isHeld] as const,
  );

const hold = (page: Page, selector: string) => press(page, selector, 1, true);

test('the play button wakes a fire dragon that leaves with the home screen', async ({ page }) => {
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await expect(page.locator('body')).toHaveAttribute('data-account', 'guest');
  const { screen, elements, horns, end } = await hold(page, '#play');
  expect({ screen, elements, horns }).toEqual({ screen: 'home', elements: ['fire'], horns: 2 });
  expect(end).toBeGreaterThan(0);
  expect(end).toBeLessThanOrEqual(500);
  await expect(page.locator('.rouse')).toHaveCount(0);
  expect(await press(page, '#play')).toMatchObject({ screen: 'play', elements: [] });
});

test('no effect outlives the page of its button', async ({ page }) => {
  await openAsMember(page);
  for (const name of ['account', 'collection', 'training', 'hoard', 'quests']) {
    expect(await press(page, `#open-${name}`), name).toMatchObject({ screen: name, elements: [] });
    expect(await press(page, `#${name} .return`), name).toMatchObject({ screen: 'home', elements: [] });
  }
});

test('a page that opens late still puts the effect out', async ({ page }) => {
  await openAsMember(page);
  const left = await page.evaluate(async () => {
    const count = () => document.querySelectorAll('.rouse').length;
    document.querySelector('#open-summon')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    const before = count();
    document.body.dataset['screen'] = 'map';
    await Promise.resolve();
    return [before, count()];
  });
  expect(left).toEqual([1, 0]);
});

test('the effect plays on while the page stays', async ({ page }) => {
  await openAsMember(page);
  await page.locator('#open-training').click();
  for (const choice of ['#drill-threats .button:nth-child(2)', '#drill-biomes .button:nth-child(2)']) expect(await press(page, choice), choice).toMatchObject({ screen: 'training', elements: ['fire'] });
});

test('the symbols of the events are round, for the finger and for the flames', async ({ page }) => {
  await openAsMember(page, { events: [{ hex: { q: 1, r: 0 }, event: 'rain' }] });
  await openMap(page);
  await expect(page.locator('#map-events .badge')).toBeVisible();
  const { width, far, center, corner } = await page.locator('#map-events .badge').evaluate((badge) => {
    const { left, top, width } = badge.getBoundingClientRect();
    const isUnder = (x: number, y: number) => badge.contains(document.elementFromPoint(left + x, top + y));
    const under = { center: isUnder(width / 2, width / 2), corner: isUnder(3, 3) };
    badge.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: left + width / 2, clientY: top + width / 2 }));
    const roots = [...document.querySelectorAll('.rouse-burst:not(.is-core)')].map((flame) => flame.getAttribute('d')!.match(/-?[\d.]+/g)!.slice(0, 2).map(Number));
    return { width, far: Math.max(...roots.map(([x, y]) => Math.hypot(x! - width / 2, y! - width / 2))), ...under };
  });
  expect({ width, center, corner }).toEqual({ width: 48, center: true, corner: false });
  expect(far).toBeLessThan(26);
  await expect(page.locator('.rouse')).toHaveCSS('border-radius', '24px');
});

test('a phone held sideways keeps the selected place clear of the map sheet', async ({ page }) => {
  await page.setViewportSize({ width: 812, height: 375 });
  await openAsMember(page);
  await openMap(page);
  await tapPlace(page, { q: 1, r: 0 });
  await expect.poll(async () => {
    const at = await page.evaluate(() => window.ryujin!.game.map.screenOf({ q: 1, r: 0 }));
    return at.x < (await page.locator('#sheet').boundingBox())!.x;
  }).toBe(true);
});

test('each card wakes its own element, once', async ({ page }) => {
  await open(page);
  for (const [dragon, element] of [['okibi', 'fire'], ['shizuku', 'water'], ['hibana', 'lightning']] as const) {
    expect((await press(page, `[data-dragon=${dragon}] img`, 5)).elements).toEqual([element]);
    await expect(page.locator('.rouse')).toHaveCount(0);
  }
});

test('the dragon sheet wakes the element of its dragon', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.ryujin!.game.place('shizuku', { q: 2, r: 3 }));
  const cell = await page.evaluate(() => window.ryujin!.game.screenOf({ q: 2, r: 3 }));
  await page.mouse.click(cell.x, cell.y);
  await expect(page.locator('#details')).toBeVisible();
  expect((await hold(page, '#retreat')).elements).toEqual(['water']);
});

test('a cancelled drag puts the effect out', async ({ page }) => {
  await open(page);
  const left = await page.locator('[data-dragon=okibi]').evaluate((card) => {
    const count = () => document.querySelectorAll('.rouse').length;
    card.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    const before = count();
    card.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }));
    return [before, count()];
  });
  expect(left).toEqual([1, 0]);
});

test('the keyboard wakes the button too', async ({ page }) => {
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await page.evaluate(() => {
    new MutationObserver((changes) => {
      for (const { addedNodes } of changes) for (const node of addedNodes) if (node instanceof HTMLElement && node.matches('.rouse')) document.body.dataset['woken'] = node.dataset['element'];
    }).observe(document.body, { childList: true });
  });
  await page.locator('#play').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('body')).toHaveAttribute('data-woken', 'fire');
  await expect(page.locator('body')).toHaveAttribute('data-screen', 'play');
});

test('reduced motion keeps a glow without horns', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  expect(await hold(page, '#play')).toMatchObject({ elements: ['fire'], horns: 0 });
  await expect(page.locator('.rouse')).toHaveCount(0);
});

test('the wave label stays on one line on a small phone', async ({ page }) => {
  await page.setViewportSize(SMALL);
  await open(page);
  for (const text of ['Prépare-toi', 'Vague 8 sur 8', 'Lancer la vague 2', 'Lancer la vague 8']) {
    const { lines, cut } = await page.locator('#wave').evaluate((label, value) => {
      label.textContent = value;
      const range = document.createRange();
      range.selectNodeContents(label);
      const box = label.getBoundingClientRect();
      const words = range.getBoundingClientRect();
      return { lines: range.getClientRects().length, cut: words.left < box.left || words.right > box.right };
    }, text);
    expect({ text, lines, cut }).toEqual({ text, lines: 1, cut: false });
  }
});

for (const viewport of [SMALL, { width: 375, height: 812 }, { width: 812, height: 375 }]) {
  test(`the opening hint leaves the entrances visible at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await open(page);
    const overlaps = () =>
      page.evaluate(() => {
        const { game } = window.ryujin!;
        const { path, detour } = game.battle.level;
        const hint = document.querySelector('#toast')!.getBoundingClientRect();
        return [path[0]!, ...(detour ? [detour[0]!] : [])].some((hex) => {
          const { x, y } = game.screenOf(hex);
          const half = Math.abs(game.screenOf({ q: hex.q + 1, r: hex.r }).x - x) / 2;
          return x + half > hint.left && x - half < hint.right && y + half > hint.top && y - half < hint.bottom;
        });
      });
    await expect.poll(overlaps).toBe(false);
    for (const hex of [{ q: 1, r: 0 }, { q: 2, r: 1 }, { q: -3, r: 2 }]) {
      await page.evaluate((place) => window.ryujin!.preview(place), hex);
      await expect.poll(overlaps).toBe(false);
    }
  });
}

test('the price stays clear of the dragon’s face', async ({ page }) => {
  await open(page);
  for (const viewport of [SMALL, { width: 375, height: 812 }, { width: 812, height: 375 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport);
    for (const dragon of ['okibi', 'shizuku', 'hibana']) {
      const portrait = (await page.locator(`[data-dragon=${dragon}] img`).boundingBox())!;
      const price = (await page.locator(`[data-dragon=${dragon}] .card-cost`).boundingBox())!;
      expect(price.y).toBeGreaterThanOrEqual(portrait.y + portrait.height / 2);
    }
  }
});

test('pausing closes the dragon sheet and resuming restarts the battle', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.ryujin!.game.place('okibi', { q: 2, r: 3 }));
  const cell = await page.evaluate(() => window.ryujin!.game.screenOf({ q: 2, r: 3 }));
  await page.mouse.click(cell.x, cell.y);
  await expect(page.locator('#details')).toBeVisible();
  await page.locator('#pause').click();
  await expect(page.locator('#veil')).toBeVisible();
  await expect(page.locator('#details')).toBeHidden();
  const before = await page.evaluate(() => window.ryujin!.game.battle.tick);
  await page.locator('#resume').click();
  await expect.poll(() => page.evaluate(() => window.ryujin!.game.battle.tick)).toBeGreaterThan(before);
});

test('energy and shards have their own icons', async ({ page }) => {
  const blocked: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) blocked.push(message.text());
  });
  await open(page);
  const pictureOf = (selector: string) => page.locator(selector).first().evaluate((icon) => getComputedStyle(icon).backgroundImage);
  const [reserve, price, shard] = [await pictureOf('.energy .gem'), await pictureOf('.card-cost .gem'), await pictureOf('#map-top .shard')];
  for (const picture of [reserve, price, shard]) expect(picture).toMatch(/^url\(/);
  expect(new Set([reserve, price, shard]).size).toBe(3);
  await expect(page.locator('.shard:not(#wheel-disc .shard)')).toHaveCount(7);
  const loads = await page.evaluate(
    (pictures) => Promise.all(pictures.map((picture) => {
      const image = new Image();
      image.src = picture.slice(5, -2);
      return image.decode().then(() => true, () => false);
    })),
    [reserve, price, shard],
  );
  expect(loads).toEqual([true, true, true]);
  expect(blocked).toEqual([]);
});

test('prices stay on one line on a small phone', async ({ page }) => {
  await page.setViewportSize(SMALL);
  await open(page);
  for (const dragon of ['okibi', 'shizuku', 'hibana']) {
    const fits = await page.locator(`[data-dragon=${dragon}]`).evaluate((card) => {
      const cost = card.querySelector('.card-cost')!;
      const [outer, line, icon] = [card, cost, cost.querySelector('.gem')!].map((part) => part.getBoundingClientRect());
      return { oneLine: line!.height < 1.5 * parseFloat(getComputedStyle(cost).lineHeight), inside: icon!.left >= outer!.left && line!.right <= outer!.right && icon!.bottom <= outer!.bottom };
    });
    expect({ dragon, ...fits }).toEqual({ dragon, oneLine: true, inside: true });
  }
});
