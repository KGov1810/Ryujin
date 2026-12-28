import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const HEIGHT = 900;
const blender = process.argv[2] ?? 'blender';
const picture = join(mkdtempSync(join(tmpdir(), 'ryujin-')), 'ryujin.png');
execFileSync(blender, ['-b', '--factory-startup', '--python-exit-code', '1', '--python', fileURLToPath(new URL('ryujin.py', import.meta.url)), '--', picture, '1600', '128'], { stdio: 'inherit' });

const browser = await chromium.launch();
const page = await browser.newPage();
const address = await page.evaluate(async ([uri, height]) => {
  const image = new Image();
  image.src = uri;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, image.width, image.height);
  const box = { left: image.width, right: 0, top: image.height, bottom: 0 };
  for (let at = 3; at < data.length; at += 4) {
    if (data[at] <= 40) continue;
    const spot = (at - 3) / 4;
    const [x, y] = [spot % image.width, Math.floor(spot / image.width)];
    box.left = Math.min(box.left, x);
    box.right = Math.max(box.right, x + 1);
    box.top = Math.min(box.top, y);
    box.bottom = Math.max(box.bottom, y + 1);
  }
  const [wide, tall] = [box.right - box.left, box.bottom - box.top];
  canvas.width = Math.round((wide * height) / tall);
  canvas.height = height;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, box.left, box.top, wide, tall, 0, 0, canvas.width, height);
  return canvas.toDataURL('image/webp', 0.86);
}, [`data:image/png;base64,${readFileSync(picture).toString('base64')}`, HEIGHT]);
await browser.close();
writeFileSync(new URL('../../../packages/client/src/icons/ryujin.webp', import.meta.url), Buffer.from(address.split(',')[1], 'base64'));
