import { expect, it } from 'vitest';
import { rings } from '../src/scene/plates.ts';
import { contrast, drawing, gradientOf, weightOf } from './drawings.ts';

const PATTERNS = [1, 2, 3];
const ink = { fresh: '#1e1005', old: '#ffffff' };
const planks = Object.keys(ink).flatMap((tone) => PATTERNS.map((pattern) => `plank-${tone}-${pattern}`));
const names = [...planks, 'plank-lacquer', 'eaves-bright', 'eaves-dull', 'eaves-gold', ...Object.keys(rings).map((effort) => `votive-${effort}`)];

it.each(names)('%s is light enough to travel inside the style sheet', (name) => {
  expect(weightOf(name)).toBeLessThan(4096);
});

it.each(Object.entries(ink))('a name stays readable on %s wood', (tone, label) => {
  for (const pattern of PATTERNS) {
    const colours = gradientOf(`plank-${tone}-${pattern}`, 'w');
    expect(colours).toHaveLength(3);
    for (const colour of colours.slice(1)) expect(contrast(label, colour)).toBeGreaterThanOrEqual(4.5);
  }
});

it('the three patterns differ', () => {
  expect(new Set(PATTERNS.map((pattern) => drawing(`plank-old-${pattern}`))).size).toBe(3);
});

it.each(Object.entries(rings))('the handle of %s wears the colour of the map', (effort, colour) => {
  expect(drawing(`votive-${effort}`)).toContain(colour);
  expect(drawing(`votive-${effort}`)).not.toMatch(/<text|font-/);
});

it('a power stays readable on lacquered wood', () => {
  const colours = gradientOf('plank-lacquer', 'w');
  expect(colours).toEqual(['#e4644d', '#c8402f', '#96281b']);
  for (const colour of colours.slice(1)) expect(contrast('#ffffff', colour)).toBeGreaterThanOrEqual(4.5);
});

it.each(['#65533d', '#5a4934', '#1d130a'])('a price too high stays readable on %s', (wood) => {
  expect(contrast('#ffc4bb', wood)).toBeGreaterThanOrEqual(4.5);
});
