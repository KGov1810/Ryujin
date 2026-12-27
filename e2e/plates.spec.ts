import type { Page } from '@playwright/test';
import type { Player } from '@ryujin/server/protocol';
import { hexDistance, spiral } from '@ryujin/sim';
import type * as THREE from 'three';
import { noQuests } from '../packages/client/test/players.ts';
import { waitForGame } from './explorer.ts';
import { expect, test } from './test.ts';

const team = ['okibi', 'shizuku', 'hibana'] as const;
const won = Array.from({ length: 331 }, (_, place) => spiral(place)).filter((hex) => hexDistance(hex, { q: 0, r: 0 }) > 0 && (hex.r === 0 || hex.q === 0)).map(({ q, r }): [number, number] => [q, r]);
const player: Player = { name: 'Kévin', rank: 5, experience: 0, shards: 0, dragons: team.map((id) => ({ id, rank: 5, experience: 0, fusions: 0, spares: 0 })), team: [...team], sealed: 0, events: [], quests: noQuests, lesson: null, tips: [], eventsEndIn: 3_600_000, souls: [], won };

const plates = (page: Page) =>
  page.evaluate(() => {
    const seen = new Map<HTMLCanvasElement, { ink: string; above: number; below: number; left: number; right: number }>();
    window.ryujin!.game.map.object.traverse((part) => {
      const sprite = part as THREE.Sprite;
      const canvas = sprite.isSprite ? (sprite.material.map?.image as HTMLCanvasElement | undefined) : undefined;
      if (!canvas || canvas.height !== 104 || seen.has(canvas)) return;
      const { width, height } = canvas;
      const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height);
      const end = width - height * 0.5 - 28;
      const box = { above: height, below: height, left: width, right: 0 };
      for (let y = 8; y < height - 8; y++) for (let x = 8; x < end; x++) {
        const at = (y * width + x) * 4;
        if (Math.min(data[at]!, data[at + 1]!, data[at + 2]!) < 200) continue;
        box.above = Math.min(box.above, y);
        box.below = Math.min(box.below, height - 1 - y);
        box.left = Math.min(box.left, x);
        box.right = Math.max(box.right, x);
      }
      seen.set(canvas, { ink: canvas.toDataURL().slice(-24), ...box });
    });
    return [...seen.values()];
  });

test('the number of a tower sits in the middle of its plate', async ({ page }) => {
  await page.route('**/api/me', (route) => route.fulfill({ json: player }));
  await page.route('**/api/friends', (route) => route.fulfill({ json: [] }));
  await page.goto('/?debug&drawing=page');
  await waitForGame(page);
  await expect(page.locator('body')).toHaveAttribute('data-account', 'member');
  await page.locator('#play').click();
  await expect.poll(async () => (await plates(page)).length).toBeGreaterThan(8);
  for (const plate of await plates(page)) {
    expect(Math.abs(plate.above - plate.below), JSON.stringify(plate)).toBeLessThanOrEqual(3);
    expect(Math.min(plate.above, plate.below), JSON.stringify(plate)).toBeGreaterThanOrEqual(17);
    expect(plate.left).toBeGreaterThanOrEqual(13);
  }
});
