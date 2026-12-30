import type { Page } from '@playwright/test';
import type { Draw, Player } from '@ryujin/server/protocol';
import { dragons } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import { noQuests } from '../packages/client/test/players.ts';
import { waitForGame } from './explorer.ts';
import { expect, SHARP, test } from './test.ts';

const FILES = '**/summon/*.{glb,webp}';
const ROOF_IN_OPENINGS = 1.71;
const PICTURES = 7;
const iphone = { width: 390, height: 844 };
const small = { width: 320, height: 568 };
const lying = { width: 852, height: 393 };
const drawOf = (dragon: DragonId): Draw => ({ dragon, fate: 'new', at: Date.now(), shards: 0 });
const ten = Array.from({ length: 10 }, () => drawOf('okibi'));

async function visit(page: Page, draws: Draw[]): Promise<void> {
  const player: Player = { name: 'Élève', rank: 7, experience: 0, shards: 5340, dragons: [], team: [], sealed: 0, events: [], quests: noQuests, lesson: null, tips: [], eventsEndIn: 3_600_000, souls: [], won: [] };
  await page.route('**/api/me', (route) => route.fulfill({ json: player }));
  await page.route('**/api/summons', (route) => route.fulfill({ json: route.request().method() === 'GET' ? { total: 0, byRarity: { common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 0 }, last: [] } : { player, draws } }));
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await expect(page.locator('#player-shards')).toHaveText(/5\s340/);
}

const body = (page: Page) => page.locator('body');
const ceremony = (page: Page) => page.getByRole('dialog', { name: 'Invocation' });
const open = (page: Page) => page.locator('#open-summon').click();
const goHome = (page: Page) => page.locator('#summon').getByRole('button', { name: 'Accueil' }).click();
const next = (page: Page, label: string) => ceremony(page).getByRole('button', { name: label, exact: true }).click();
const textures = (page: Page) => page.evaluate(() => window.ryujin!.game.stage.renderer.info.memory.textures);
const loseContext = (page: Page) => page.evaluate(() => window.ryujin!.game.stage.renderer.forceContextLoss());
const restoreContext = (page: Page) => page.evaluate(() => window.ryujin!.game.stage.renderer.forceContextRestore());
const pictures = (page: Page) => page.evaluate(() => window.ryujin!.game.stage.renderer.info.render.frame);

function filesAskedBy(page: Page): string[] {
  const asked: string[] = [];
  page.on('request', (request) => /\/summon\/[^/]+$/.test(request.url()) && asked.push(request.url()));
  return asked;
}

async function holdFiles(page: Page): Promise<() => void> {
  let release = (): void => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(FILES, async (route) => {
    await held;
    await route.continue();
  });
  return release;
}

async function texturesAtHome(page: Page): Promise<number> {
  await page.evaluate(() => (window.ryujin!.game.stage['quality'].update = () => false));
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(500);
  const drawn = await pictures(page);
  await expect.poll(() => pictures(page)).toBeGreaterThan(drawn + 10);
  return textures(page);
}

async function isStill(page: Page): Promise<boolean> {
  await page.waitForTimeout(300);
  const before = await pictures(page);
  await page.waitForTimeout(500);
  return (await pictures(page)) === before;
}

async function redrawsOnce(page: Page, change: () => Promise<unknown>): Promise<void> {
  const before = await pictures(page);
  await change();
  await expect.poll(() => pictures(page)).toBeGreaterThan(before);
  expect(await isStill(page)).toBe(true);
}

async function openSanctuary(page: Page): Promise<void> {
  await open(page);
  await expect(body(page)).toHaveClass(/has-sanctuary/);
}

async function summon(page: Page, dragon: DragonId): Promise<void> {
  await page.locator('#summon-one').click();
  await expect(ceremony(page)).toBeVisible();
  await expect(page.locator('#ceremony-name')).toHaveText(dragons[dragon].name);
  await next(page, 'Continuer');
  await expect(ceremony(page)).toBeHidden();
}

const recordPhases = (page: Page) => page.evaluate(() => {
  const dialog = document.querySelector<HTMLElement>('#ceremony')!;
  const phases: string[] = ((window as unknown as { phases: string[] }).phases = []);
  new MutationObserver(() => phases.push(dialog.dataset['phase']!)).observe(dialog, { attributeFilter: ['data-phase'] });
});
const phasesOf = (page: Page) => page.evaluate(() => (window as unknown as { phases: string[] }).phases);

const comingOf = (page: Page) => ceremony(page).evaluate((dialog) => Number.parseInt(dialog.style.getPropertyValue('--come')));

const lookAtGate = (page: Page) => page.evaluate(async () => {
  for (let frame = 0; frame < 2; frame++) await new Promise(requestAnimationFrame);
  const { camera } = window.ryujin!.scenery['shrine']!;
  const spot = (x: number) => {
    const at = camera.position.clone().set(x, 0, 0).project(camera);
    return { x: ((at.x + 1) / 2) * window.innerWidth, y: ((1 - at.y) / 2) * window.innerHeight };
  };
  const ball = document.querySelector('#stage')!.getBoundingClientRect();
  return { ...spot(0), width: spot(1).x - spot(-1).x, ball: { x: ball.x, y: ball.y } };
});

test('the sanctuary is asked for once, when the summon opens, and the battle comes back the same', SHARP, async ({ page }) => {
  const asked = filesAskedBy(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await visit(page, [drawOf('okibi')]);
  const battle = () => page.evaluate(async () => {
    window.ryujin!.start(1);
    await new Promise((resolve) => window.setTimeout(resolve, 1500));
    const { stage, rig } = window.ryujin!.game;
    stage.render(rig.camera, 0);
    const gl = stage.renderer.getContext();
    const pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
    gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    const kept = window as unknown as { before?: Uint8Array };
    const { before } = kept;
    kept.before = pixels;
    return { changed: before ? pixels.filter((value, i) => Math.abs(value - before[i]!) > 8).length / pixels.length : 0, isLit: pixels.some((value, i) => i % 4 < 3 && value > 60) };
  });
  const before = await battle();
  expect(before.isLit).toBe(true);
  expect(asked).toEqual([]);

  await page.locator('#pause').click();
  await page.locator('#quit').click();
  await openSanctuary(page);
  expect(new Set(asked).size).toBe(5);
  await summon(page, 'okibi');
  await goHome(page);
  await expect(body(page)).not.toHaveClass(/has-sanctuary/);
  await openSanctuary(page);
  expect(asked).toHaveLength(5);
  await goHome(page);

  const after = await battle();
  expect(after.changed).toBeLessThan(0.005);
});

test('without its files the drawn gate stays, the summon goes on, and the next opening tries again', async ({ page }) => {
  await visit(page, [drawOf('okibi')]);
  await page.route(FILES, (route) => route.abort());
  await open(page);
  await expect(page.locator('.gateway .gate')).toBeVisible();
  await recordPhases(page);
  await summon(page, 'okibi');
  expect(await phasesOf(page)).toEqual(['climb', 'reveal']);
  await goHome(page);

  await page.unroute(FILES);
  await page.route('**/summon/shrine.glb', (route) => route.fulfill({ body: 'broken' }));
  const sky = page.waitForResponse('**/summon/sky.webp');
  await open(page);
  await sky;
  await summon(page, 'okibi');
  await expect(page.locator('.gateway .gate')).toBeVisible();
  await expect(body(page)).not.toHaveClass(/has-sanctuary/);
  await goHome(page);

  await page.unroute('**/summon/shrine.glb');
  await openSanctuary(page);
  await expect(page.locator('.gateway .gate')).toBeHidden();
});

test('a sanctuary that arrives during the animation waits for its end', async ({ page }) => {
  await visit(page, [drawOf('okibi')]);
  const release = await holdFiles(page);
  await open(page);
  await page.locator('#summon-one').click();
  await expect(ceremony(page)).toHaveAttribute('data-phase', 'climb');
  release();
  await page.waitForFunction(() => window.ryujin!.scenery['shrine'] !== null);
  await expect(page.locator('#ceremony-name')).toHaveText(dragons.okibi.name);
  await expect(body(page)).not.toHaveClass(/has-sanctuary/);
  await next(page, 'Continuer');
  await expect(body(page)).toHaveClass(/has-sanctuary/);
});

test('the dragon flies out of the open gate, and its words are told at once', async ({ page }) => {
  await visit(page, [drawOf('okibi')]);
  await openSanctuary(page);
  await recordPhases(page);
  await page.locator('#summon-one').click();
  await expect(ceremony(page)).toHaveAttribute('data-phase', 'flight');
  await expect(page.locator('#ceremony-name')).toHaveText(dragons.okibi.name);
  await expect(ceremony(page)).toHaveAttribute('data-phase', 'reveal');
  await expect(page.locator('#stage .dragon')).toHaveCSS('opacity', '1');
  expect(await phasesOf(page)).toEqual(['climb', 'flight', 'reveal']);
});

test('a tap during the flight shows the dragon without closing the summon', async ({ page }) => {
  await visit(page, [drawOf('kurayami')]);
  await openSanctuary(page);
  await page.locator('#summon-one').click();
  const tapped = await page.evaluate(() => new Promise((resolve) => {
    const dialog = document.querySelector<HTMLDialogElement>('#ceremony')!;
    new MutationObserver((_, watch) => {
      if (dialog.dataset['phase'] !== 'flight') return;
      watch.disconnect();
      document.querySelector<HTMLElement>('#stage')!.click();
      const after = dialog.dataset['phase'];
      document.querySelector<HTMLElement>('#stage')!.click();
      resolve({ after, isOpen: dialog.open });
    }).observe(dialog, { attributeFilter: ['data-phase'] });
  }));
  expect(tapped).toEqual({ after: 'reveal', isOpen: true });
  await expect(page.locator('#ceremony-name')).toHaveText(dragons.kurayami.name);
});

test('a dragon that comes out while the game is hidden is there on the return', async ({ page }) => {
  await visit(page, [drawOf('okibi')]);
  await openSanctuary(page);
  await recordPhases(page);
  await page.locator('#summon-one').click();
  await expect(ceremony(page)).toHaveAttribute('data-phase', 'climb');
  await page.evaluate(() => Object.defineProperty(document, 'hidden', { value: true }));
  await expect(ceremony(page)).toHaveAttribute('data-phase', 'reveal');
  expect(await phasesOf(page)).toEqual(['climb', 'reveal']);
  expect(await comingOf(page)).toBe(0);
});

test('a flight that starts late does not delay the portrait', async ({ page }) => {
  await visit(page, [drawOf('okibi')]);
  await openSanctuary(page);
  await page.evaluate(() => {
    const dialog = document.querySelector<HTMLElement>('#ceremony')!;
    new MutationObserver((_, watch) => {
      watch.disconnect();
      window.setTimeout(() => {
        const until = performance.now() + 1000;
        while (performance.now() < until);
      }, 3800);
    }).observe(dialog, { attributeFilter: ['data-phase'] });
  });
  await page.locator('#summon-one').click();
  await expect(page.locator('#ceremony-name')).toHaveText(dragons.okibi.name);
  expect(await comingOf(page)).toBeLessThan(400);
});

for (const size of [iphone, lying]) {
  test(`the gate stays in place from the knocks to the portrait at ${size.width}×${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await visit(page, [drawOf('kurayami')]);
    await openSanctuary(page);
    await page.locator('#summon-one').click();
    await expect(ceremony(page)).toHaveAttribute('data-phase', 'climb');
    await page.waitForTimeout(1500);
    const knocked = await lookAtGate(page);
    await page.waitForTimeout(5000);
    const strained = await lookAtGate(page);
    await expect(ceremony(page)).toHaveAttribute('data-phase', 'flight');
    const flown = await lookAtGate(page);
    await expect(ceremony(page)).toHaveAttribute('data-phase', 'reveal');
    await page.waitForTimeout(1000);
    const shown = await lookAtGate(page);
    for (const [before, after] of [[knocked, strained], [flown, shown]] as const) for (const key of ['x', 'y', 'width'] as const) expect(Math.abs(after[key] - before[key])).toBeLessThan(1);
    expect(flown.width / strained.width).toBeCloseTo(1.08, 2);
    expect(Math.hypot(flown.x - strained.x, flown.y - strained.y)).toBeLessThan(1);
  });
}

test('the ball of light stays in the gate when the phone turns, and the roof is whole', async ({ page }) => {
  await page.setViewportSize(iphone);
  await visit(page, [drawOf('kurayami')]);
  await openSanctuary(page);
  await page.locator('#summon-one').click();
  await expect(ceremony(page)).toHaveAttribute('data-phase', 'climb');
  await page.waitForTimeout(1000);
  for (const size of [iphone, { width: 844, height: 390 }, small]) {
    await page.setViewportSize(size);
    const { x, y, width, ball } = await lookAtGate(page);
    expect(Math.hypot(x - ball.x, y - ball.y)).toBeLessThan(4);
    expect(y - ROOF_IN_OPENINGS * width).toBeGreaterThanOrEqual(0);
  }
  await expect(ceremony(page)).toHaveAttribute('data-phase', 'climb');
});

test('the gate stands under the title, with the buttons and the rates in sight', async ({ page }) => {
  await page.setViewportSize(iphone);
  await visit(page, []);
  await page.evaluate(() => {
    document.documentElement.style.setProperty('--safe-top', '47px');
    document.documentElement.style.setProperty('--safe-bottom', '34px');
  });
  await openSanctuary(page);
  const approved = await lookAtGate(page);
  for (const [value, expected] of [[approved.x, 195], [approved.y, 296], [approved.width, 92]] as const) expect(Math.abs(value - expected)).toBeLessThan(1);
  await expect(page.getByRole('heading', { name: 'Tes chances' })).toBeInViewport({ ratio: 1 });

  for (const size of [small, lying, { width: 1440, height: 900 }]) {
    await page.setViewportSize(size);
    for (const button of ['#summon-one', '#summon-ten']) await expect(page.locator(button)).toBeInViewport({ ratio: 1 });
    const { x, y, width } = await lookAtGate(page);
    const title = await page.evaluate(() => {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector('#summon h2')!);
      return range.getBoundingClientRect();
    });
    const isBeside = x - 1.3 * width > title.right;
    expect(y - ROOF_IN_OPENINGS * width).toBeGreaterThanOrEqual(isBeside ? 0 : title.bottom - 8);
  }
});

test('the buttons and the rates stay in place when the sanctuary arrives', async ({ page }) => {
  await visit(page, []);
  const release = await holdFiles(page);
  await open(page);
  const places = async () => {
    const tops: Record<string, number[]> = {};
    for (const size of [iphone, small, lying]) {
      await page.setViewportSize(size);
      tops[size.width] = await page.locator('#summon :is(#summon-one, #summon-ten, #odds-title)').evaluateAll((parts) => parts.map((part) => part.getBoundingClientRect().top));
    }
    return tops;
  };
  const before = await places();
  await expect(page.locator('.gateway .gate')).toBeVisible();
  release();
  await expect(body(page)).toHaveClass(/has-sanctuary/);
  expect(await places()).toEqual(before);
});

test('the night fades into the carved board', async ({ page }) => {
  await visit(page, []);
  const release = await holdFiles(page);
  await open(page);
  const board = () => page.locator('#summon .ledgers').evaluate((part) => {
    const { backgroundImage, maskImage } = getComputedStyle(part, '::before');
    return { backgroundImage, maskImage };
  });
  expect((await board()).backgroundImage).toBe('none');
  release();
  await expect(body(page)).toHaveClass(/has-sanctuary/);
  const { backgroundImage, maskImage } = await board();
  expect(backgroundImage).toContain('cedar');
  expect(maskImage).toMatch(/^url\("data:image\/webp/);
  await expect(page.locator('#odds-title')).toHaveCSS('color', 'rgb(26, 8, 3)');
  for (const plate of ['#tally', '#history-days']) await expect(page.locator(plate)).toHaveCSS('background-color', 'rgb(26, 10, 5)');
  for (const size of [iphone, small, lying]) {
    await page.setViewportSize(size);
    expect(await page.locator('#summon').evaluate(({ scrollWidth, clientWidth }) => scrollWidth - clientWidth)).toBe(0);
  }
});

test('the pictures leave the graphics card with the screen, and come back without a download', async ({ page }) => {
  const asked = filesAskedBy(page);
  await visit(page, []);
  const home = await texturesAtHome(page);
  for (const _ of ['first', 'second']) {
    await openSanctuary(page);
    expect(await textures(page)).toBe(home + PICTURES);
    await goHome(page);
    await expect.poll(() => textures(page)).toBe(home);
  }

  const halfway = await page.evaluate(async () => {
    const { memory } = window.ryujin!.game.stage.renderer.info;
    const click = (button: string) => document.querySelector<HTMLElement>(button)!.click();
    const released = memory.textures;
    click('#open-summon');
    while (memory.textures === released) await new Promise(requestAnimationFrame);
    const uploaded = memory.textures - released;
    click('#summon [data-home]');
    return uploaded;
  });
  expect(halfway).toBeLessThan(PICTURES);
  await page.waitForTimeout(500);
  expect(await textures(page)).toBe(home);
  await expect(body(page)).not.toHaveClass(/has-sanctuary/);

  await page.evaluate(async () => {
    for (const button of ['#open-summon', '#summon [data-home]', '#open-summon']) {
      document.querySelector<HTMLElement>(button)!.click();
      for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame);
    }
  });
  await expect(body(page)).toHaveClass(/has-sanctuary/);
  expect(await textures(page)).toBe(home + PICTURES);
  expect(asked).toHaveLength(5);
});

test('on a return the drawn gate waits, and shows only if the sanctuary does not come', async ({ page }) => {
  await visit(page, []);
  await openSanctuary(page);
  const comeBack = async () => {
    await goHome(page);
    await expect(body(page)).not.toHaveClass(/has-sanctuary/);
    return page.evaluate(async () => {
      const isVisible = (part: string) => document.querySelector(part)!.checkVisibility({ visibilityProperty: true });
      const start = performance.now();
      let isDrawn = false;
      document.querySelector<HTMLElement>('#open-summon')!.click();
      const areButtonsThere = isVisible('#summon-one') && isVisible('#odds-title');
      while (!document.body.classList.contains('has-sanctuary') && performance.now() - start < 300) {
        isDrawn ||= isVisible('.gateway .gate') || isVisible('.gateway .halo');
        await new Promise(requestAnimationFrame);
      }
      return { isDrawn, areButtonsThere, waited: performance.now() - start };
    });
  };
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion });
    expect(await comeBack()).toMatchObject({ isDrawn: false, areButtonsThere: true });
    await expect(body(page)).toHaveClass(/has-sanctuary/);
  }

  await page.evaluate(() => (window.ryujin!.scenery['shrine']!.prepare = () => new Promise(() => {})));
  expect(await comeBack()).toMatchObject({ isDrawn: false, areButtonsThere: true });
  for (const part of ['.gate', '.halo']) await expect(page.locator(`.gateway ${part}`)).toBeVisible();
  await expect(body(page)).not.toHaveClass(/has-sanctuary/);
});

test('a graphics context lost while the sanctuary loads costs neither a second download nor a second copy', async ({ page }) => {
  const asked = filesAskedBy(page);
  await visit(page, []);
  await texturesAtHome(page);
  const release = await holdFiles(page);
  await open(page);
  await expect.poll(() => asked.length).toBe(5);
  await loseContext(page);
  await page.waitForTimeout(300);
  await restoreContext(page);
  await goHome(page);
  const home = await texturesAtHome(page);
  await open(page);
  release();
  await expect(body(page)).toHaveClass(/has-sanctuary/);
  await page.waitForTimeout(1000);
  expect(await textures(page)).toBe(home + PICTURES);
  expect(asked).toHaveLength(5);
  await goHome(page);
  await expect.poll(() => textures(page)).toBe(home);

  await page.evaluate(async () => {
    const { renderer } = window.ryujin!.game.stage;
    const released = renderer.info.memory.textures;
    document.querySelector<HTMLElement>('#open-summon')!.click();
    while (renderer.info.memory.textures === released) await new Promise(requestAnimationFrame);
    renderer.forceContextLoss();
  });
  await page.waitForTimeout(500);
  await expect(body(page)).not.toHaveClass(/has-sanctuary/);
  await restoreContext(page);
  await expect(body(page)).toHaveClass(/has-sanctuary/);
  expect(asked).toHaveLength(5);
});

test('the terrain comes back behind the souls after the summon', async ({ page }) => {
  await visit(page, []);
  await openSanctuary(page);
  await goHome(page);
  await page.locator('#open-hoard').click();
  await expect(page.locator('#nest')).toBeVisible();
  await expect(body(page)).not.toHaveClass(/has-sanctuary/);
  const terrain = () => page.evaluate(async () => {
    const { stage, rig } = window.ryujin!.game;
    const { render } = stage;
    let drawn = 0;
    stage.render = (...picture) => {
      drawn += Number(picture[0] === rig.camera);
      render.apply(stage, picture);
    };
    for (let frame = 0; frame < 5; frame++) await new Promise(requestAnimationFrame);
    stage.render = render;
    return drawn;
  });
  expect(await terrain()).toBeGreaterThan(0);
});

test('the results of ten scroll no further than their cards, and nothing is drawn again meanwhile', async ({ page }) => {
  await page.setViewportSize(small);
  await visit(page, ten);
  await openSanctuary(page);
  await page.locator('#summon-ten').click();
  await next(page, 'Tout passer');
  await expect(ceremony(page)).toHaveAttribute('data-phase', 'haul');
  const hidden = () => ceremony(page).evaluate((results) => results.scrollHeight - results.clientHeight);
  expect(await hidden()).toBe(0);
  await page.setViewportSize({ width: 320, height: 420 });
  expect(await hidden()).toBeGreaterThan(90);
  await expect.poll(() => isStill(page)).toBe(true);
  const drawn = await pictures(page);
  for (const top of [30, 60, 90]) {
    await ceremony(page).evaluate((results, top) => (results.scrollTop = top), top);
    await page.waitForTimeout(100);
  }
  expect(await ceremony(page).evaluate((results) => results.scrollTop)).toBe(90);
  expect(await pictures(page)).toBe(drawn);
});

test('nothing is drawn again behind the rates nor behind the ten dragons', async ({ page }) => {
  await page.setViewportSize(iphone);
  await visit(page, ten);
  await openSanctuary(page);
  await expect.poll(() => isStill(page)).toBe(false);
  await page.locator('#summon').evaluate((panel) => (panel.scrollTop = panel.scrollHeight));
  expect(await isStill(page)).toBe(true);
  await page.locator('#summon').evaluate((panel) => (panel.scrollTop = 0));
  await expect.poll(() => isStill(page)).toBe(false);

  await page.locator('#summon-ten').click();
  await expect(ceremony(page)).toBeVisible();
  await next(page, 'Tout passer');
  await expect(ceremony(page)).toHaveAttribute('data-phase', 'haul');
  await expect.poll(() => isStill(page)).toBe(true);
  const drawn = await pictures(page);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(() => pictures(page)).toBeGreaterThan(drawn);
  await expect.poll(() => isStill(page)).toBe(true);
  await next(page, 'C’est bon');
  await expect.poll(() => isStill(page)).toBe(false);
});

test('reduced motion draws the sanctuary again only when its picture changes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(iphone);
  await visit(page, [drawOf('okibi'), drawOf('nichirin')]);
  await openSanctuary(page);
  expect(await isStill(page)).toBe(true);
  await redrawsOnce(page, () => page.locator('#summon .gateway').evaluate((gateway) => (gateway.style.marginTop = '20px')));
  await redrawsOnce(page, () => page.setViewportSize({ width: 844, height: 390 }));

  await redrawsOnce(page, () => page.locator('#summon-ten').click());
  await expect(page.locator('#ceremony-name')).toHaveText(dragons.okibi.name);
  await redrawsOnce(page, () => next(page, 'Continuer'));
  await expect(page.locator('#ceremony-name')).toHaveText(dragons.nichirin.name);
  await redrawsOnce(page, () => next(page, 'Continuer'));
  await redrawsOnce(page, () => next(page, 'C’est bon'));

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(() => isStill(page)).toBe(false);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(() => isStill(page)).toBe(true);
});

test('a lost graphics context brings the drawn gate back until it returns, but never during the animation', async ({ page }) => {
  await visit(page, [drawOf('okibi')]);
  await openSanctuary(page);
  await loseContext(page);
  await expect(page.locator('.gateway .gate')).toBeVisible();
  await restoreContext(page);
  await expect(body(page)).toHaveClass(/has-sanctuary/);

  await page.locator('#summon-one').click();
  await expect(ceremony(page)).toHaveAttribute('data-phase', 'climb');
  await loseContext(page);
  await page.waitForTimeout(300);
  await expect(body(page)).toHaveClass(/has-sanctuary/);
  await restoreContext(page);
  await expect(page.locator('#ceremony-name')).toHaveText(dragons.okibi.name);
  await next(page, 'Continuer');
  const drawn = await pictures(page);
  await expect.poll(() => pictures(page)).toBeGreaterThan(drawn);
});
