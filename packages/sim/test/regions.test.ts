import { describe, expect, it } from 'vitest';
import { biomeAt, describeCard, hexDistance, hexKey, levelOf, neighbors, regionOf, SANCTUARY, spiral } from '../src/index.ts';
import type { Hex } from '../src/index.ts';

const RINGS = 40;
const places = Array.from({ length: 3 * RINGS * (RINGS + 1) }, (_, i) => spiral(i));
const marshes = places.filter((hex) => biomeAt(hex) === 'marsh');
const nameOf = (hex: Hex): string => hexKey(regionOf(hex).block);
const sizes = (cells: readonly Hex[]): number[] => [...cells.reduce((counts, hex) => counts.set(nameOf(hex), (counts.get(nameOf(hex)) ?? 0) + 1), new Map<string, number>()).values()];

describe('the regions of the world', () => {
  it('keep the forest alone up to difficulty 5, with the maps already known', () => {
    const home = places.filter((hex) => hexDistance(hex, SANCTUARY) <= 5);
    expect(home).toHaveLength(90);
    expect(home.every((hex) => biomeAt(hex) === 'forest')).toBe(true);
    const text = JSON.stringify(home.map((hex) => levelOf(describeCard(hex))));
    const sum = [...text].reduce((total, letter) => (Math.imul(total, 31) + letter.charCodeAt(0)) >>> 0, 7);
    expect(sum).toBe(2_903_203_811);
  });

  it('start with three marshes around the first forest', () => {
    const near = new Set(marshes.filter((hex) => hexDistance(hex, SANCTUARY) === 6).map(nameOf));
    expect(near.size).toBe(3);
    const ring = places.filter((hex) => hexDistance(hex, SANCTUARY) === 6);
    const furthest = Math.max(...ring.map((hex) => Math.min(...marshes.map((marsh) => hexDistance(hex, marsh)))));
    expect(furthest).toBeLessThanOrEqual(6);
  });

  it('are about forty places wide and in one piece', () => {
    const inside = marshes.filter((hex) => hexDistance(regionOf(hex).heart, SANCTUARY) < RINGS - 8);
    const counts = sizes(inside);
    expect(counts.reduce((sum, count) => sum + count, 0) / counts.length).toBeGreaterThan(36);
    expect(Math.min(...counts)).toBeGreaterThanOrEqual(25);
    expect(Math.max(...counts)).toBeLessThanOrEqual(60);
    for (const hex of inside) expect(neighbors(hex).some((near) => biomeAt(near) === 'marsh')).toBe(true);
  });

  it('never put two marshes side by side', () => {
    const names = new Map(marshes.map((hex) => [hexKey(hex), nameOf(hex)]));
    const touching = marshes.filter((hex) => neighbors(hex).some((near) => names.has(hexKey(near)) && names.get(hexKey(near)) !== nameOf(hex)));
    expect(touching).toEqual([]);
  });

  it('are the same wherever the walk starts', () => {
    const far = { q: 700, r: -1200 };
    expect(regionOf(far)).toEqual(regionOf({ ...far }));
    expect(hexDistance(regionOf(far).heart, far)).toBeLessThan(8);
  });
});
