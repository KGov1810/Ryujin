import type { Page } from '@playwright/test';
import type { Player } from '@ryujin/server/protocol';
import { noQuests } from '../packages/client/test/players.ts';
import { drawingOf } from './drawings.ts';
import { waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const SIZES = [{ width: 320, height: 568 }, { width: 393, height: 852 }, { width: 852, height: 393 }];
const player: Player = { name: 'Aperçu', rank: 1, experience: 0, shards: 0, dragons: [], team: [], sealed: 0, events: [], quests: noQuests, lesson: null, tips: [], eventsEndIn: 3_600_000, souls: [], won: [] };
const materials = { '#df5a43': 'lacquer', '#eceff2': 'stone', '#7d3331': 'charred', '#434a72': 'timber', '#fff0a8': 'gilded' };

const longest = {
  '#wave': 'Lancer la vague 8',
  '#lives': '20',
  '#map-name': 'Marie-Antoinette',
  '#map-rank': 'niveau 60',
  '#map-shards': '12 340',
  '#map-friends': '9 amis',
  '#unleash': 'Floraison (12)',
  '#retreat': 'Retirer (+10)',
  '#hoard-many': 'Ouvrir 10',
  '#ceremony-next': 'Continuer',
  '#ceremony-count': '10 sur 10',
  '#hatching-next': 'Continuer',
  '#hatching-count': '10 sur 10',
  '#erase': 'Confirmer : tout effacer',
};

async function openHome(page: Page, isMember = true): Promise<void> {
  if (isMember) await page.route('**/api/me', (route) => route.fulfill({ json: player }));
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await expect(page.locator('body')).toHaveAttribute('data-account', isMember ? 'member' : 'guest');
}

const styleOf = (page: Page, selector: string) =>
  page.locator(selector).evaluate((button) => {
    const { borderImageSource, backgroundColor, filter, textShadow, outlineStyle, color } = getComputedStyle(button);
    return { borderImageSource, backgroundColor, filter, textShadow, outlineStyle, color };
  });

async function materialOf(page: Page, selector: string): Promise<string> {
  const { borderImageSource } = await styleOf(page, selector);
  if (borderImageSource === 'none') return 'none';
  const drawing = await drawingOf(page, borderImageSource);
  return Object.entries(materials).find(([colour]) => drawing.includes(colour))?.[1] ?? 'unknown';
}

function problemsOf(page: Page, selector: string): Promise<{ problems: string[]; measured: number }> {
  return page.evaluate(([wanted, texts]) => {
    for (const [name, text] of Object.entries(texts)) document.querySelector(name)!.textContent = text;
    const problems: string[] = [];
    let measured = 0;
    for (const button of document.querySelectorAll<HTMLElement>(wanted)) {
      const undo: (() => void)[] = [];
      for (let part: HTMLElement | null = button; part && part !== document.body; part = part.parentElement) {
        const shown = part;
        if (shown.hidden) {
          shown.hidden = false;
          undo.push(() => (shown.hidden = true));
        }
        if (shown instanceof HTMLDialogElement && !shown.open) {
          shown.setAttribute('open', '');
          undo.push(() => shown.removeAttribute('open'));
        }
        if (shown.id === 'sheet') {
          const place = shown.dataset['place'];
          shown.dataset['place'] = 'open';
          undo.push(() => (place === undefined ? delete shown.dataset['place'] : (shown.dataset['place'] = place)));
        }
      }
      const box = button.getBoundingClientRect();
      const style = getComputedStyle(button);
      if (box.width > 0 && style.borderImageSource !== 'none') {
        measured += 1;
        const range = document.createRange();
        range.selectNodeContents(button);
        const shortened = button.querySelector('#map-name')?.getBoundingClientRect();
        const words = [...range.getClientRects()].filter((word) => word.width > 0).map(({ left, right, top, bottom, height }) => ({ left, right: shortened && left < shortened.right ? Math.min(right, shortened.right) : right, top, bottom, height }));
        const sides = style.borderImageWidth.replace(/calc\((.*?)\)/g, '$1').split(' ').map(Number.parseFloat);
        const [corner, base] = [sides[0]!, sides[2] ?? sides[0]!];
        const lip = Number.parseFloat(style.borderImageOutset.split(' ')[2] ?? '0');
        const room = Math.min(...words.flatMap((word) => {
          const trim = word.height * 0.2;
          return [word.left - box.left, box.right - word.right].flatMap((side) => [
            side / corner + (word.top + trim - box.top) / corner,
            side / corner + (box.bottom + lip - word.bottom + trim) / base,
          ]);
        }));
        const name = button.id || button.textContent!.trim();
        if (room < 1.07) problems.push(`${name} touches a fitting`);
        if (words.some((word) => word.left < box.left || word.right > box.right)) problems.push(`${name} is cut`);
        if (corner + base > box.height + lip || corner * 2 > box.width) problems.push(`${name} fittings overlap`);
      } else if (box.width > 0) problems.push(`${button.id || button.textContent!.trim()} has no material`);
      for (const step of undo) step();
    }
    return { problems, measured };
  }, [selector, longest] as const);
}

function reddenedShareOf(page: Page, selector: string): Promise<number> {
  return page.locator(selector).evaluate((chip) => {
    chip.classList.add('is-hit');
    for (const animation of chip.getAnimations({ subtree: true })) {
      animation.pause();
      animation.currentTime = 0;
    }
  }).then(async () => {
    const picture = (await page.locator(selector).screenshot()).toString('base64');
    return page.evaluate(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const brush = canvas.getContext('2d')!;
      brush.drawImage(image, 0, 0);
      const { data: dots } = brush.getImageData(0, 0, image.width, image.height);
      let red = 0;
      for (let i = 0; i < dots.length; i += 4) if (Math.abs(dots[i]! - 255) < 8 && Math.abs(dots[i + 1]! - 90) < 10 && Math.abs(dots[i + 2]! - 74) < 10) red += 1;
      return red / (image.width * image.height);
    }, picture);
  });
}

test('each kind of button wears its own material', async ({ page }) => {
  await openHome(page);
  expect(await materialOf(page, '#play')).toBe('lacquer');
  expect(await materialOf(page, '#open-collection')).toBe('stone');
  expect(await materialOf(page, '#erase')).toBe('charred');
});

test('erasing the account turns bright before it is confirmed', async ({ page }) => {
  await openHome(page);
  await page.getByRole('button', { name: 'Mon compte' }).click();
  await page.locator('#erase').click();
  await expect(page.locator('#erase')).toHaveText('Confirmer : tout effacer');
  expect(await materialOf(page, '#erase')).toBe('lacquer');
});

test('the chosen threat wears the lacquer, the others the stone', async ({ page }) => {
  await openHome(page);
  await page.getByRole('button', { name: 'Entraînement', exact: true }).click();
  const threats = page.locator('#drill-threats');
  for (const chosen of ['Siège', 'Cavalcade']) {
    await threats.getByRole('button', { name: chosen }).click();
    await expect(threats.locator('[aria-pressed=true]')).toHaveText(chosen);
    expect(await materialOf(page, '#drill-threats [aria-pressed=true]')).toBe('lacquer');
    for (const place of [0, 1, 2]) expect(await materialOf(page, `#drill-threats [aria-pressed=false] >> nth=${place}`)).toBe('stone');
  }
});

test('a visitor keeps a plain link to play', async ({ page }) => {
  await openHome(page, false);
  expect(await materialOf(page, '#open-join')).toBe('lacquer');
  expect(await styleOf(page, '#play')).toMatchObject({ borderImageSource: 'none', textShadow: 'none', backgroundColor: 'rgba(0, 0, 0, 0)' });
});

test('an unavailable button fades but keeps its material', async ({ page }) => {
  await openHome(page);
  await page.getByRole('button', { name: 'Invoquer' }).click();
  await expect(page.locator('#summon-ten')).toBeDisabled();
  await expect(page.locator('#summon-ten')).toHaveCSS('filter', 'saturate(0.35) brightness(0.75)');
  expect(await materialOf(page, '#summon-ten')).toBe('lacquer');
});

test('pressing an unavailable button changes nothing', async ({ page }) => {
  await openHome(page);
  await page.getByRole('button', { name: 'Invoquer' }).click();
  await expect(page.locator('#summon-ten')).toBeDisabled();
  await page.locator('#summon-ten').hover();
  await page.mouse.down();
  const pressed = await page.locator('#summon-ten').evaluate(async (button) => {
    await new Promise(requestAnimationFrame);
    await Promise.all(button.getAnimations().map((animation) => animation.finished));
    const { filter, transform } = getComputedStyle(button);
    return { isPressed: button.matches(':active'), filter, transform };
  });
  expect(pressed).toEqual({ isPressed: true, filter: 'saturate(0.35) brightness(0.75)', transform: 'none' });
});

test('a pressed button sinks and darkens', async ({ page }) => {
  await openHome(page);
  await page.locator('#open-collection').hover();
  await page.mouse.down();
  await expect(page.locator('#open-collection')).toHaveCSS('filter', 'brightness(0.88)');
  await expect(page.locator('#open-collection')).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, 3)');
});

for (const [ceremony, phase, link] of [['#ceremony', 'climb', '#ceremony-next'], ['#ceremony', 'flight', '#ceremony-next'], ['#hatching', 'sleep', '#hatching-next'], ['#hatching', 'flight', '#hatching-next']] as const) {
  test(`${link} is a plain link while the ceremony can be skipped, in ${phase}`, async ({ page }) => {
    await openHome(page);
    expect(await materialOf(page, link)).toBe('stone');
    await page.locator(ceremony).evaluate((dialog: HTMLElement, name) => (dialog.dataset['phase'] = name), phase);
    expect(await styleOf(page, link)).toMatchObject({ borderImageSource: 'none', textShadow: 'none', backgroundColor: 'rgba(0, 0, 0, 0)' });
  });
}

test('the lives turn red when one is lost', async ({ page }) => {
  await openHome(page);
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('#home')!.hidden = true;
    document.querySelector<HTMLElement>('#top')!.hidden = false;
    document.querySelector('#lives')!.textContent = '19';
  });
  expect(await reddenedShareOf(page, '#top .chip:has(#lives)')).toBeGreaterThan(0.5);
});

test('the keyboard outline stays', async ({ page }) => {
  await openHome(page);
  await expect(async () => {
    await page.keyboard.press('Tab');
    await expect(page.locator('#play')).toBeFocused({ timeout: 100 });
  }).toPass();
  expect(await styleOf(page, '#play')).toMatchObject({ outlineStyle: 'solid' });
});

test('the counters and small buttons are made of timber', async ({ page }) => {
  await openHome(page);
  for (const selector of ['#pause', '#speed', '#map-home']) expect({ selector, material: await materialOf(page, selector) }).toEqual({ selector, material: 'timber' });
});

test('the wave turns to gold only when it can be called', async ({ page }) => {
  await openHome(page);
  expect(await materialOf(page, '#wave')).toBe('timber');
  await page.locator('#wave').evaluate((wave: HTMLButtonElement) => (wave.disabled = false));
  expect(await materialOf(page, '#wave')).toBe('gilded');
  expect(await styleOf(page, '#wave')).toMatchObject({ color: 'rgb(30, 34, 51)' });
});

test('the friends keep their turquoise', async ({ page }) => {
  await openHome(page);
  expect(await materialOf(page, '#map-friends')).toBe('timber');
  expect(await styleOf(page, '#map-friends')).toMatchObject({ color: 'rgb(143, 230, 224)' });
});

test('the materials pass the security policy', async ({ page }) => {
  const blocked: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) blocked.push(message.text());
  });
  await openHome(page);
  expect(await materialOf(page, '#play')).toBe('lacquer');
  expect(await styleOf(page, '#play')).toMatchObject({ backgroundColor: 'rgb(200, 64, 47)' });
  expect(blocked).toEqual([]);
});

for (const size of SIZES) {
  test(`no label touches a fitting at ${size.width}×${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openHome(page);
    await page.evaluate(() => document.fonts.ready);
    for (const account of ['member', 'guest', 'offline']) {
      await page.locator('body').evaluate((body, state) => (body.dataset['account'] = state), account);
      const { problems, measured } = await problemsOf(page, account === 'guest' ? '.button:not(#play), .chip' : '.button, .chip');
      expect({ account, problems }).toEqual({ account, problems: [] });
      expect(measured).toBeGreaterThan(20);
    }
  });
}
