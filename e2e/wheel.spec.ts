import type { Page } from '@playwright/test';
import type { Player, Spin } from '@ryujin/server/protocol';
import { prizeIds } from '@ryujin/sim';
import type { PrizeId, TipId } from '@ryujin/sim';
import { noQuests } from '../packages/client/test/players.ts';
import { ask, createGame, waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const PHONES = [{ width: 320, height: 568 }, { width: 393, height: 852 }, { width: 852, height: 393 }];
const MIN_TAP = 44;
const DAY = 20_818;
const team = (['okibi', 'shizuku', 'hibana'] as const).map((id) => ({ id, rank: 7, experience: 0, fusions: 0, spares: 0 }));
const spinOf = (prize: PrizeId, part: Partial<Spin> = {}): Spin => ({ prize, shards: Number(/\d+/.exec(prize)?.[0] ?? 0), experience: 0, draws: [], isSoulGifted: false, ...part });

interface Server {
  spin: Spin;
  spins: number;
  day: number;
  isSpun: boolean;
  isCut: boolean;
  asked: number;
  tips: TipId[];
  won: [number, number][];
  endsIn: number;
}

const serve = (part: Partial<Server> = {}): Server => ({ spin: spinOf('shards-25'), spins: 3, day: DAY, isSpun: false, isCut: false, asked: 0, tips: [], won: [[1, 0]], endsIn: 3_600_000, ...part });

function playerOf({ spin, spins, day, isSpun, tips, won, endsIn }: Server): Player {
  return { name: 'Alexandre-Louis', rank: 7, experience: 0, shards: isSpun ? 340 + spin.shards : 340, dragons: team, team: team.map(({ id }) => id), sealed: 1, events: [], quests: noQuests, lesson: null, tips, eventsEndIn: endsIn, souls: [], won, wheel: { day, spins: isSpun ? spins + 1 : spins, spin: isSpun ? spin : null } };
}

async function openGame(page: Page, server: Server): Promise<void> {
  await page.route('**/api/me', (route) => route.fulfill({ json: playerOf(server) }));
  await page.route('**/api/friends', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/tips', (route) => route.fulfill({ json: { ...playerOf(server), tips: [] } }));
  await page.route('**/api/summons', (route) => route.fulfill({ json: { total: 0, byRarity: {}, last: [] } }));
  await page.route('**/api/wheel', (route) => {
    server.asked += 1;
    server.isSpun = true;
    return server.isCut ? route.abort() : route.fulfill({ json: playerOf(server) });
  });
  await visit(page);
}

async function visit(page: Page): Promise<void> {
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
}

const wheel = (page: Page) => page.locator('#wheel');
const opener = (page: Page) => page.locator('#open-wheel');
const turn = (page: Page) => page.locator('#wheel-turn');
const title = (page: Page) => page.locator('#wheel-title');
const goHome = (page: Page) => wheel(page).getByRole('button', { name: 'Accueil' }).click();

async function stopWheel(page: Page): Promise<void> {
  await expect(async () => {
    await page.evaluate(() => {
      for (const motion of document.querySelector('#wheel-disc')!.getAnimations()) if (motion.effect!.getComputedTiming().iterations !== Infinity) motion.finish();
    });
    await expect(turn(page)).toBeEnabled({ timeout: 200 });
  }).toPass();
}

const prizeUnderClaw = (page: Page) => page.evaluate(() => {
  const svg = document.querySelector<SVGSVGElement>('#wheel-disc svg')!;
  const { x, y, width } = document.querySelector('#wheel-stage')!.getBoundingClientRect();
  const slices = [...svg.querySelectorAll<SVGPathElement>('path[data-prize]')];
  const found = slices.find((slice) => slice.isPointInFill(new DOMPoint(x + width / 2, y + width * 0.12).matrixTransform(slice.getScreenCTM()!.inverse())));
  return [found?.dataset['prize'], svg.querySelector<SVGPathElement>('.is-winner')?.dataset['prize']];
});

test('the wheel opens at the first visit of the day, then waits behind its button', async ({ page }) => {
  await openGame(page, serve());
  await expect(wheel(page)).toBeVisible();
  await expect(title(page)).toHaveText('Ton tour du jour t’attend');
  await goHome(page);
  await expect(page.locator('#home')).toBeVisible();
  await expect(opener(page)).toHaveAccessibleName('Roue du jour, un tour t’attend');
  await visit(page);
  await expect(opener(page)).toBeVisible();
  await expect(wheel(page)).toBeHidden();
  await opener(page).click();
  await expect(turn(page)).toHaveText('Tourner la roue');
});

test('a new day opens the wheel again, once', async ({ page }) => {
  const server = serve();
  await openGame(page, server);
  await goHome(page);
  server.day += 1;
  await visit(page);
  await expect(wheel(page)).toBeVisible();
});

test('midnight passing on the wheel does not open it a second time', async ({ page }) => {
  const server = serve({ isSpun: true, endsIn: 3000 });
  await openGame(page, server);
  Object.assign(server, { day: DAY + 1, isSpun: false, endsIn: 3_600_000 });
  await opener(page).click();
  await expect(title(page)).toHaveText('Ton tour du jour t’attend');
  await goHome(page);
  await expect(page.locator('#home')).toBeVisible();
  await expect(wheel(page)).toBeHidden();
});

test('the longest prize is read above the button, under the disc', async ({ page }) => {
  await page.setViewportSize(PHONES[0]!);
  await openGame(page, serve({ isSpun: true, spin: spinOf('experience', { experience: 1234, isSoulGifted: true }), spins: 6 }));
  await opener(page).click();
  for (const phone of [PHONES[0]!, { width: 360, height: 740 }, PHONES[1]!]) {
    await page.setViewportSize(phone);
    const [disc, words, detail, button] = await page.evaluate(() => {
      const boxOf = (id: string, isText = false): { top: number; bottom: number } => {
        const range = document.createRange();
        range.selectNodeContents(document.getElementById(id)!);
        const { top, bottom } = isText ? range.getBoundingClientRect() : document.getElementById(id)!.getBoundingClientRect();
        return { top, bottom };
      };
      return [boxOf('wheel-stage'), boxOf('wheel-title', true), boxOf('wheel-detail', true), boxOf('wheel-turn')];
    });
    expect(words!.top, `title at ${phone.width}`).toBeGreaterThanOrEqual(disc!.bottom - 1);
    expect(detail!.bottom, `text at ${phone.width}`).toBeLessThanOrEqual(button!.top + 1);
    await expect(turn(page)).toBeInViewport({ ratio: 0.99 });
  }
});

test('nothing hides the home page of a beginner, of a finished day or of a pointed tip', async ({ page }) => {
  const server = serve({ won: [] });
  await openGame(page, server);
  await expect(opener(page)).toHaveClass(/is-ready/);
  await expect(wheel(page)).toBeHidden();
  Object.assign(server, { won: [[1, 0]], isSpun: true });
  await visit(page);
  await expect(opener(page)).toHaveAccessibleName('Roue du jour, déjà tournée');
  await expect(wheel(page)).toBeHidden();
  Object.assign(server, { isSpun: false, tips: ['quests'] });
  await visit(page);
  await expect(page.locator('#open-quests')).toHaveClass(/is-pointed/);
  await expect(wheel(page)).toBeHidden();
});

for (const prize of prizeIds) {
  test(`the claw stops on ${prize}`, async ({ page }) => {
    const server = serve({ spin: spinOf(prize) });
    await openGame(page, server);
    await turn(page).click();
    await expect(title(page)).toHaveText('La roue tourne…');
    await expect(turn(page)).toBeDisabled();
    await stopWheel(page);
    expect(await prizeUnderClaw(page)).toEqual([prize, prize]);
    await goHome(page);
    await opener(page).click();
    await expect(title(page)).toHaveText(/^Aujourd’hui/);
    expect(await prizeUnderClaw(page)).toEqual([prize, prize]);
    expect(server.asked).toBe(1);
  });
}

test('the prize stays secret while the wheel turns, and two taps ask once', async ({ page }) => {
  const server = serve();
  await openGame(page, server);
  await turn(page).evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await page.locator('#wheel-stage').click();
  await expect.poll(() => server.asked).toBe(1);
  await expect(wheel(page)).not.toHaveClass(/is-won/);
  await expect(page.locator('#wheel-gift-text')).toHaveText('Âme offerte dans 4 tours.');
  await stopWheel(page);
  await expect(title(page)).toHaveText('25 éclats !');
  await expect(page.locator('#wheel-gift-text')).toHaveText('Âme offerte dans 3 tours.');
  await expect(page.locator('#wheel-pips .is-lit')).toHaveCount(4);
  await expect(turn(page)).toBeFocused();
  await turn(page).click();
  await expect(page.locator('#player-shards')).toHaveText('365');
  expect(server.asked).toBe(1);
});

test('a cut keeps the spin, and the next try shows the same prize', async ({ page }) => {
  const server = serve({ isCut: true, spin: spinOf('shards-200') });
  await openGame(page, server);
  await turn(page).click();
  await expect(page.locator('#wheel-error')).toContainText('Le serveur ne répond pas');
  await expect(turn(page)).toHaveText('Tourner la roue');
  server.isCut = false;
  await turn(page).click();
  await expect(page.locator('#wheel-error')).toBeHidden();
  await stopWheel(page);
  await expect(title(page)).toHaveText('200 éclats !');
});

test('a lost account leads home instead of a dead button', async ({ page }) => {
  await openGame(page, serve());
  await expect(turn(page)).toBeVisible();
  for (const path of ['**/api/me', '**/api/wheel']) await page.route(path, (route) => route.fulfill({ status: 401, json: { error: 'signed-out' } }));
  await turn(page).click();
  await expect(page.locator('#wheel-error')).toContainText('Ta session a expiré');
  await expect(page.locator('body')).toHaveAttribute('data-account', 'guest');
  await turn(page).click();
  await expect(page.locator('#open-recover')).toBeVisible();
});

test('leaving during the spin keeps the prize', async ({ page }) => {
  await openGame(page, serve());
  await turn(page).click();
  await goHome(page);
  await expect(page.locator('#player-shards')).toHaveText('365');
  await expect(opener(page)).not.toHaveClass(/is-ready/);
  await opener(page).click();
  await expect(title(page)).toHaveText('Aujourd’hui : 25 éclats');
  await turn(page).click();
  await expect(page.locator('#home')).toBeVisible();
});

test('a soul leads to the souls, a dragon to the sanctuary', async ({ page }) => {
  const server = serve({ spin: spinOf('shards-10', { isSoulGifted: true }), spins: 6 });
  await openGame(page, server);
  await turn(page).click();
  await stopWheel(page);
  await expect(page.locator('#wheel-detail')).toContainText('Cadeau du 7e tour');
  await expect(page.locator('#wheel-pips .is-lit')).toHaveCount(7);
  await turn(page).click();
  await expect(page.locator('#hoard')).toBeVisible();

  Object.assign(server, { isSpun: false, day: DAY + 1, spin: spinOf('summon', { draws: [{ dragon: 'kurayami', fate: 'new', shards: 0, at: 1 }] }) });
  await visit(page);
  await turn(page).click();
  await stopWheel(page);
  await expect(wheel(page)).not.toContainText('Kurayami');
  await turn(page).click();
  const ceremony = page.getByRole('dialog', { name: 'Invocation' });
  await expect(ceremony).toContainText('Kurayami', { timeout: 60_000 });
  await ceremony.getByRole('button', { name: 'Continuer' }).click({ timeout: 30_000 });
  await expect(ceremony).toBeHidden();
  await expect(page.locator('#summon-one')).toBeEnabled();
});

test('reduced motion shows the prize without turning', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openGame(page, serve({ spin: spinOf('soul') }));
  await turn(page).click();
  await expect(title(page)).toHaveText('Âme scellée !');
  await expect.poll(() => prizeUnderClaw(page)).toEqual(['soul', 'soul']);
  expect(await wheel(page).evaluate((panel) => panel.getAnimations({ subtree: true }).filter((motion) => !(motion instanceof CSSTransition)).length)).toBe(0);
});

test('only the disc and light effects move while the wheel turns', async ({ page }) => {
  await openGame(page, serve());
  await turn(page).click();
  const keys = await wheel(page).evaluate((panel) => [...new Set(panel.getAnimations({ subtree: true }).flatMap((motion) => (motion.effect as KeyframeEffect).getKeyframes().flatMap((frame) => Object.keys(frame))))]);
  expect(keys).toContain('transform');
  expect(keys.filter((key) => !['offset', 'computedOffset', 'easing', 'composite', 'opacity', 'transform'].includes(key))).toEqual([]);
});

for (const size of PHONES) {
  test(`the wheel fits ${size.width}×${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await openGame(page, serve({ spin: spinOf('experience', { experience: 51, isSoulGifted: true }), spins: 6 }));
    await turn(page).click();
    await stopWheel(page);
    expect(await wheel(page).evaluate((panel) => panel.scrollWidth - panel.clientWidth)).toBe(0);
    const [disc, news, button, back, heading] = await Promise.all(['#wheel-stage', '#wheel-news', '#wheel-turn', '#wheel .return', '#wheel h2'].map(async (part) => (await page.locator(part).boundingBox())!));
    for (const part of [disc!, news!, button!]) {
      expect(part.x).toBeGreaterThanOrEqual(0);
      expect(part.x + part.width).toBeLessThanOrEqual(size.width);
      expect(part.y + part.height).toBeLessThanOrEqual(size.height);
    }
    expect(button!.height).toBeGreaterThanOrEqual(MIN_TAP);
    const letters = await page.locator('#wheel h2').evaluate((text) => {
      const range = document.createRange();
      range.selectNodeContents(text);
      return range.getBoundingClientRect().left;
    });
    expect(letters >= back!.x + back!.width || heading!.y >= back!.y + back!.height).toBe(true);
    await expect(page.locator('#wheel-odds li')).toHaveCount(prizeIds.length);

    await goHome(page);
    const [medal, plank] = [(await opener(page).boundingBox())!, (await page.locator('#board').boundingBox())!];
    expect(Math.min(medal.width, medal.height)).toBeGreaterThanOrEqual(MIN_TAP);
    expect(Math.min(medal.x, medal.y)).toBeGreaterThanOrEqual(0);
    expect(medal.y + medal.height <= plank.y || medal.x + medal.width <= plank.x).toBe(true);
    expect(await page.locator('#home').evaluate((home) => [home.scrollHeight - home.clientHeight, home.scrollWidth - home.clientWidth])).toEqual([0, 0]);
  });
}

test('a real spin pays once', async ({ page }, { retry }) => {
  await createGame(page, `Roue ${retry} ${Date.now() % 1e5}`);
  await opener(page).click();
  await turn(page).click();
  await stopWheel(page);
  const { wheel: spun, shards } = await ask<Player>(page, 'me');
  expect(spun).toMatchObject({ spins: 1, spin: { prize: expect.any(String) } });
  expect(await prizeUnderClaw(page)).toEqual([spun!.spin!.prize, spun!.spin!.prize]);
  await visit(page);
  await opener(page).click();
  await expect(title(page)).toHaveText(/^Aujourd’hui/);
  expect((await ask<Player>(page, 'me')).shards).toBe(shards);
});
