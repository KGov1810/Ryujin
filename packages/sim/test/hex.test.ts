import { describe, expect, it } from 'vitest';
import { fromOffset, hexDistance, hexKey, neighbors, toPlane } from '../src/hex.ts';

describe('hex grid', () => {
  it('counts one step between two neighbours', () => {
    const origin = { q: 0, r: 0 };
    expect(neighbors(origin).map((n) => hexDistance(origin, n))).toEqual([1, 1, 1, 1, 1, 1]);
  });

  it('shifts odd rows half a cell to the right', () => {
    const even = toPlane(fromOffset(0, 0));
    const odd = toPlane(fromOffset(0, 1));
    expect(odd.x - even.x).toBe(866);
    expect(odd.z - even.z).toBe(1500);
  });

  it('gives each cell its own key', () => {
    expect(hexKey({ q: 1, r: -2 })).not.toBe(hexKey({ q: -2, r: 1 }));
  });
});
