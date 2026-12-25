import './outside-page.ts';
import grenze from '@fontsource/grenze/files/grenze-latin-600-normal.woff2?url';
import { perform } from './crew.ts';
import type { Obey } from './crew.ts';
import type { Opening, Order, Report } from './orders.ts';

const report = (message: Report): void => self.postMessage(message);

function isAble(): boolean {
  return typeof requestAnimationFrame === 'function' && new OffscreenCanvas(1, 1).getContext('webgl2') !== null;
}

async function loadFont(): Promise<void> {
  const font = await new FontFace('Grenze', `url(${new URL(grenze, import.meta.url).href})`, { weight: '600' }).load();
  (self as unknown as { fonts: FontFaceSet }).fonts.add(font);
}

let obey: Obey | undefined;

self.addEventListener('message', ({ data }: MessageEvent<Opening | Order[]>) => {
  if (Array.isArray(data)) {
    for (const order of data) obey?.(order);
    return;
  }
  try {
    obey = perform(data, report);
  } catch (error) {
    report({ failure: String(error) });
  }
});

loadFont().catch(console.warn);
report({ isAble: isAble() });
