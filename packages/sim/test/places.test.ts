import { describe, expect, it } from 'vitest';
import { careful, hexDistance, SANCTUARY, skilled, spiral } from '../src/index.ts';
import { isWonAt } from './field.ts';

describe('the places of the world', () => {
  it('has no map that cannot be won', () => {
    const tries = Array.from({ length: 40 }, (_, i) => i + 1);
    const impossible = Array.from({ length: 330 }, (_, place) => place).filter((place) => !tries.some((seed) => isWonAt(place, seed, seed % 4 === 0 ? careful : skilled)));
    expect(impossible.map(spiral)).toEqual([]);
  }, 120_000);

  it('walks every place once, ring after ring', () => {
    const places = Array.from({ length: 330 }, (_, i) => spiral(i));
    expect(new Set(places.map(({ q, r }) => `${q},${r}`)).size).toBe(330);
    expect(places.map((hex) => hexDistance(hex, SANCTUARY))).toEqual(Array.from({ length: 10 }, (_, i) => Array<number>(6 * (i + 1)).fill(i + 1)).flat());
  });
});
