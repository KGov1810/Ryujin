import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const QUALITY = {
  room: 0.78,
  'room-light': 0.5,
  petals: 0.8,
  egg: 0.82,
  band: 0.82,
  seal: 0.82,
  'egg-open': 0.8,
  'egg-open-light': 0.7,
  'crack-1': 0.7,
  'crack-2': 0.7,
  'crack-3': 0.7,
  'crack-4': 0.7,
  'crack-5': 0.7,
  shards: 0.78,
  dragon: 0.8,
};
const WHOLE = ['room', 'room-light', 'shards', 'dragon'];
const client = new URL('../../../packages/client/', import.meta.url);
const blender = process.argv[2] ?? 'blender';
const folder = mkdtempSync(join(tmpdir(), 'hatching-'));
for (const script of ['layers.py', 'shards.py', 'dragon.py']) {
  execFileSync(blender, ['-b', '--factory-startup', '--python-exit-code', '1', '--python', fileURLToPath(new URL(script, import.meta.url)), '--', folder], { stdio: 'inherit' });
}

const browser = await chromium.launch();
const page = await browser.newPage();
const boxes = [];
for (const [name, quality] of Object.entries(QUALITY)) {
  const { address, box } = await page.evaluate(async ([uri, sharpness, whole]) => {
    const image = new Image();
    image.src = uri;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    if (whole) return { address: canvas.toDataURL('image/webp', sharpness), box: [0, 0, image.width, image.height] };
    const { data } = context.getImageData(0, 0, image.width, image.height);
    let [left, top, right, bottom] = [image.width, image.height, 0, 0];
    for (let at = 3; at < data.length; at += 4) {
      if (data[at] <= 6) continue;
      const spot = (at - 3) / 4;
      const [x, y] = [spot % image.width, Math.floor(spot / image.width)];
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + 1);
    }
    canvas.width = right - left;
    canvas.height = bottom - top;
    context.drawImage(image, -left, -top);
    return { address: canvas.toDataURL('image/webp', sharpness), box: [left, top, right - left, bottom - top] };
  }, [`data:image/png;base64,${readFileSync(join(folder, `${name}.png`)).toString('base64')}`, quality, WHOLE.includes(name)]);
  writeFileSync(new URL(`public/souls/hatch/${name}.webp`, client), Buffer.from(address.split(',')[1], 'base64'));
  boxes.push([name, box]);
}
await browser.close();

const shell = JSON.parse(readFileSync(join(folder, 'shell.json'), 'utf8'));
writeFileSync(new URL('src/ui/hatch-pieces.ts', client), `export type Point = readonly [number, number, number];

export const pieces = {
${boxes.map(([name, box]) => `  ${name.includes('-') ? `'${name}'` : name}: [${box.join(', ')}],`).join('\n')}
} as const;

export type PieceName = keyof typeof pieces;

export const shell: readonly { at: Point; row: number }[] = [
${shell.map(({ at, row }) => `  { at: [${at.join(', ')}], row: ${row} },`).join('\n')}
];
`);
