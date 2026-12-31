import type { Page } from '@playwright/test';
import type { Player } from '@ryujin/server/protocol';
import { dragonIds, soulIds } from '@ryujin/sim';
import { noQuests } from '../packages/client/test/players.ts';
import { waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const SIDE = 12;
const DROP = 10;
const SIZE = 48;
const SCREENS = [
  { width: 320, height: 568, notch: 0 },
  { width: 390, height: 844, notch: 47 },
  { width: 412, height: 839, notch: 0 },
  { width: 812, height: 375, notch: 0 },
  { width: 568, height: 320, notch: 0 },
];

const player: Player = {
  name: 'Kévin',
  rank: 12,
  experience: 0,
  shards: 340,
  dragons: dragonIds.slice(0, 13).map((id) => ({ id, rank: 12, experience: 0, fusions: 1, spares: 1 })),
  team: ['okibi', 'shizuku', 'hibana'],
  sealed: 2,
  events: [],
  quests: noQuests,
  lesson: null,
  tips: [],
  eventsEndIn: 3_600_000,
  souls: soulIds.map((soul, id) => ({ id, soul, dragon: null })),
  won: [[1, 0], [2, 0], [0, 1]],
};

const tower = { q: 1, r: 1 };

async function openHome(page: Page, isMember = true): Promise<void> {
  await page.route('**/api/me', (route) => (isMember ? route.fulfill({ json: player }) : route.fulfill({ status: 401, json: { error: 'signed-out' } })));
  await page.route('**/api/friends', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/summons', (route) => route.fulfill({ json: { total: 0, byRarity: {}, last: [] } }));
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await expect(page.locator('body')).toHaveAttribute('data-account', isMember ? 'member' : 'guest');
}

async function openSquad(page: Page): Promise<void> {
  await page.locator('#play').click();
  await page.evaluate((hex) => window.ryujin!.atlas.choose(hex), tower);
  await page.locator('#open-squad').click();
}

const waysBack = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('button')].flatMap((button) => {
      const { x, y, width, height } = button.getBoundingClientRect();
      const label = button.ariaLabel ?? button.textContent!.trim();
      const isBack = /^(Accueil|Retour|Fermer|C’est bon)/.test(label);
      return isBack && button.contains(document.elementFromPoint(x + width / 2, y + height / 2)) ? [{ label, x, y, width, height }] : [];
    }),
  );

const covered = (page: Page, screen: string) =>
  page.locator(screen).evaluate((root) => {
    const arrow = [...root.querySelectorAll('.return')].find((button) => button.getClientRects().length > 0)!;
    const edge = arrow.getBoundingClientRect();
    return [...root.querySelectorAll('h2, h3, p, dt, button, img, input')].flatMap((part) => {
      const range = document.createRange();
      range.selectNodeContents(part);
      const { left, right, top, bottom, width } = (part.matches('button, img, input') ? part : range).getBoundingClientRect();
      const isHidden = part === arrow || width === 0 || left >= edge.right || right <= edge.left || top >= edge.bottom || bottom <= edge.top;
      return isHidden ? [] : [part.id || part.textContent];
    });
  });

const scrollTo = (page: Page, screen: string, share: 0 | 1) =>
  page.locator(screen).evaluate((root, end) => {
    for (const part of [root, ...root.querySelectorAll('*')]) if (part.scrollHeight > part.clientHeight) part.scrollTop = end * part.scrollHeight;
  }, share);

async function expectArrow(page: Page, screen: string, label: string): Promise<void> {
  const before = page.viewportSize()!;
  await expect(page.locator(screen)).toBeVisible();
  for (const { width, height, notch } of SCREENS) {
    await page.setViewportSize({ width, height });
    await page.evaluate((top) => document.documentElement.style.setProperty('--safe-top', `${top}px`), notch);
    const only = [{ label, x: SIDE, y: notch + DROP, width: SIZE, height: SIZE }];
    await scrollTo(page, screen, 0);
    await expect.poll(() => waysBack(page), `${screen} at ${width}×${height}`).toEqual(only);
    await expect.poll(() => covered(page, screen), `under the arrow of ${screen} at ${width}×${height}`).toEqual([]);
    await scrollTo(page, screen, 1);
    expect(await waysBack(page), `end of ${screen} at ${width}×${height}`).toEqual(only);
  }
  await page.setViewportSize(before);
}

const goBack = (page: Page, label: string) => page.getByRole('button', { name: label, exact: true }).click();

test('a visitor finds the same arrow on both forms', async ({ page }) => {
  await openHome(page, false);
  for (const name of ['join', 'recover']) {
    await page.locator(`#open-${name}`).click();
    await expectArrow(page, `#${name}`, 'Accueil');
    await goBack(page, 'Accueil');
    await expect(page.locator('#home')).toBeVisible();
  }
});

for (const name of ['account', 'training', 'summon', 'hoard', 'quests']) {
  test(`the only way out of #${name} is the arrow, and it leads home`, async ({ page }) => {
    await openHome(page);
    await page.locator(`#open-${name}`).click();
    await expectArrow(page, `#${name}`, 'Accueil');
    await goBack(page, 'Accueil');
    await expect(page.locator('#home')).toBeVisible();
  });
}

test('the arrow leaves the title in sight on a phone held sideways, whose camera takes the left side', async ({ page }) => {
  await openHome(page);
  await page.setViewportSize({ width: 852, height: 393 });
  const devtools = await page.context().newCDPSession(page);
  await devtools.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 59, right: 59 } });
  for (const name of ['training', 'summon', 'hoard', 'quests', 'collection']) {
    await page.locator(`#open-${name}`).click();
    await expect(page.locator(`#${name} .return`).first()).toBeVisible();
    const { arrow, title } = await page.locator(`#${name}`).evaluate((root) => {
      const range = document.createRange();
      range.selectNodeContents([...root.querySelectorAll('h2')].find((heading) => heading.getClientRects().length > 0)!);
      return { arrow: root.querySelector('.return')!.getBoundingClientRect().right, title: range.getBoundingClientRect().left };
    });
    expect(title, name).toBeGreaterThan(arrow);
    await goBack(page, 'Accueil');
  }
});

test('the arrow of the handbook leads back to where it was opened', async ({ page }) => {
  await openHome(page);
  await page.locator('#open-handbook').click();
  await expectArrow(page, '#handbook', 'Retour');
  await goBack(page, 'Retour');
  await expect(page.locator('#handbook')).toBeHidden();
  await expect(page.locator('#open-handbook')).toBeFocused();
});

test('the arrow goes back one step at a time, from the souls to the sheet, the collection and home', async ({ page }) => {
  await openHome(page);
  await page.locator('#open-collection').click();
  await expectArrow(page, '#collection', 'Accueil');
  const tile = page.locator('#gallery').getByRole('button', { name: /^Okibi,/ });
  await tile.click();
  await expectArrow(page, '#collection', 'Retour à la collection');
  await page.locator('#dossier-soul').click();
  await expectArrow(page, '#soul-picker', 'Retour');
  await expect(page.locator('#soul-sheet')).toBeFocused();
  await goBack(page, 'Retour');
  await expect(page.locator('#soul-picker')).toBeHidden();
  await expect(page.locator('#dossier-soul')).toBeFocused();
  await goBack(page, 'Retour à la collection');
  await expect(page.locator('#dossier')).toBeHidden();
  await expect(tile).toBeFocused();
  await tile.click();
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('#dossier-close')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#dossier')).toBeHidden();
  await goBack(page, 'Accueil');
  await expect(page.locator('#home')).toBeVisible();
});

test('the arrow keeps the chosen team, and says which one comes back when it is empty', async ({ page }) => {
  await openHome(page);
  await openSquad(page);
  await expectArrow(page, '#squad', 'Retour à la carte');
  const recruit = (name: string) => page.locator('#squad-dragons').getByRole('button', { name: new RegExp(`^${name}`) });
  await recruit('Shizuku').click();
  await expectArrow(page, '#squad', 'Retour à la carte');
  await goBack(page, 'Retour à la carte');
  await expect(page.locator('#sheet')).toBeVisible();
  await expect(page.locator('#open-squad')).toHaveAccessibleName('Équipe : Okibi, Hibana, 2 places libres');

  await page.locator('#open-squad').click();
  for (const name of ['Okibi', 'Hibana']) await recruit(name).click();
  await expect(page.locator('#squad-count')).toHaveText('0 sur 4');
  await expect(page.locator('#squad-alert')).toHaveText('Ton équipe est vide : en revenant à la carte, tu reprends Okibi, Shizuku et Hibana.');
  await goBack(page, 'Retour à la carte');
  await expect(page.locator('#open-squad')).toHaveAccessibleName('Équipe : Okibi, Shizuku, Hibana, 1 place libre');
});
