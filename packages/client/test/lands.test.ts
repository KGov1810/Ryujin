import { hexKey, isReachable, neighbors, SANCTUARY, sameHex } from '@ryujin/sim';
import type { Hex } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { FAR } from '../src/scene/ground.ts';
import { Lands } from '../src/scene/lands.ts';
import type { Place } from '../src/scene/map-sight.ts';
import { hexToWorld } from '../src/scene/units.ts';

const won = [{ q: 1, r: 0 }, { q: 2, r: 0 }, { q: 3, r: -1 }];
const isWon = (hex: Hex): boolean => won.some((cell) => sameHex(cell, hex));
const isOpen = (hex: Hex): boolean => isReachable(hex, isWon);

function placeOf(hex: Hex): Place {
  if (sameHex(hex, SANCTUARY)) return 'home';
  if (isWon(hex)) return 'won';
  if (isOpen(hex)) return 'open';
  return neighbors(hex).some(isOpen) ? 'far' : 'hidden';
}

const markAt = (lands: Lands, hex: Hex, dx = 0) => {
  const { x, z } = hexToWorld(hex);
  return lands.read(x + dx, z);
};

describe('the lands of the map', () => {
  it('clears the mist over the known places and keeps it over the others', () => {
    const lands = new Lands(placeOf);
    expect(markAt(lands, SANCTUARY).mist).toBeLessThan(0.1);
    expect(markAt(lands, won[1]!).mist).toBeLessThan(0.1);
    expect(markAt(lands, { q: 5, r: 3 })).toEqual({ path: FAR, shade: 0, wild: 1, mist: 1 });
    const far = markAt(lands, { q: 0, r: 2 }).mist;
    expect(far).toBeGreaterThan(0.5);
    expect(far).toBeLessThan(1);
  });

  it('links every won place to the sanctuary with a path', () => {
    const lands = new Lands(placeOf);
    for (const hex of won) expect(markAt(lands, hex).path).toBeLessThan(0.66);
    expect(lands.trailsBy(won[0]!)).toHaveLength(2);
    expect(markAt(lands, { q: 0, r: -1 }).path).toBeGreaterThan(1);
  });

  it('works out the new land only when the map moves', () => {
    const asked: string[] = [];
    const lands = new Lands((hex) => {
      asked.push(hexKey(hex));
      return placeOf(hex);
    });
    const marks = lands.marksAround(SANCTUARY, 10);
    const first = asked.length;
    const moved = lands.marksAround({ q: 3, r: 0 }, 10);
    expect(new Set(asked).size).toBe(asked.length);
    expect(asked.length - first).toBeLessThan(first * 0.35);
    const { x, z } = hexToWorld(won[1]!);
    expect(moved.mistAt(x, z)).toBe(marks.mistAt(x, z));
  });

  it('closes the mist at the edge of what is drawn', () => {
    const everywhere = new Lands((hex) => (sameHex(hex, SANCTUARY) ? 'home' : 'won'));
    const marks = everywhere.marksAround(SANCTUARY, 6);
    expect(marks.mistAt(0, 0)).toBe(0);
    expect(marks.mistAt(7.5 * 1.732 - 0.4, 0)).toBe(1);
  });
});
