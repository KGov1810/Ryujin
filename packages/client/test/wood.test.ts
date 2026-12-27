import { statSync } from 'node:fs';
import { expect, it } from 'vitest';
import { drawing, weightOf } from './drawings.ts';

const pictures = ['cedar', 'grain', 'burnt-frame', 'burnt-cloud', 'etched-dragon'];
const symbols = ['lantern', 'lantern-out', 'journey', 'daruma-blind', 'daruma-begun', 'daruma-done', 'stamp'];

it('the fade arrives with the style sheet, so carved text never waits in the dark', () => {
  expect(statSync(new URL('../src/icons/grain.webp', import.meta.url)).size).toBeLessThan(4096);
});

it('the painted pictures stay light', () => {
  const weights = pictures.map((name) => statSync(new URL(`../src/icons/${name}.webp`, import.meta.url)).size);
  expect(weights.reduce((total, weight) => total + weight)).toBeLessThanOrEqual(200 * 1024);
});

it.each(symbols)('%s travels inside the style sheet, and needs no font', (name) => {
  expect(weightOf(name)).toBeLessThan(4096);
  expect(drawing(name)).not.toMatch(/<text|font-/);
});
