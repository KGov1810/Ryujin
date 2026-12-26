import { biomeAt, hexDistance, hexKey, isReachable, neighbors, SANCTUARY, sameHex, spiral } from '@ryujin/sim';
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

describe('the marsh on the map', () => {
  const lands = new Lands((hex) => (hexDistance(hex, SANCTUARY) > 9 ? 'hidden' : 'won'));
  const cells = Array.from({ length: 217 }, (_, place) => spiral(place));
  const isMarsh = (hex: Hex): boolean => biomeAt(hex) === 'marsh';
  const shareAt = (hex: Hex): number => {
    const { x, z } = hexToWorld(hex);
    return lands.marshAt(x, z);
  };

  it('fills the heart of its regions', () => {
    const inside = cells.filter((hex) => isMarsh(hex) && neighbors(hex).every(isMarsh));
    expect(inside.length).toBeGreaterThan(5);
    for (const hex of inside) expect(shareAt(hex)).toBe(1);
  });

  it('melts into the forest at its border, without following the edges of the cells', () => {
    const edges = cells.filter(isMarsh).flatMap((hex) => neighbors(hex).filter((near) => !isMarsh(near)).map((near) => [hexToWorld(hex), hexToWorld(near)] as const));
    const shares = edges.map(([from, to]) => lands.marshAt((from.x + to.x) / 2, (from.z + to.z) / 2));
    expect(shares.length).toBeGreaterThan(20);
    expect(shares.reduce((sum, share) => sum + share, 0) / shares.length).toBeCloseTo(0.5, 1);
    expect(shares.filter((share) => share > 0.02 && share < 0.98).length / shares.length).toBeGreaterThan(0.75);
    expect(Math.min(...shares)).toBeLessThan(0.2);
    expect(Math.max(...shares)).toBeGreaterThan(0.8);
  });

  it('leaves the home forest exactly as it was', () => {
    const home = cells.filter((hex) => hexDistance(hex, SANCTUARY) <= 4);
    for (const hex of home) expect(shareAt(hex)).toBe(0);
    const { data } = lands.airOver(lands.marksAround(SANCTUARY, 1)).image;
    expect(data!.length).toBeGreaterThan(1000);
    expect(data!.every((value: number, i: number) => i % 2 === 0 || value === 0)).toBe(true);
  });

  it('travels to the screen with the very mist of the marks', () => {
    const marks = lands.marksAround({ q: 6, r: 1 }, 4);
    const { image } = lands.airOver(marks);
    const { data, width } = image as { data: Uint8Array; width: number };
    const mist = (marks.texture.image.data as Uint8Array).filter((_, i) => i % 4 === 3);
    expect(data.filter((_, i) => i % 2 === 0)).toEqual(mist);
    const { x, z } = hexToWorld({ q: 6, r: 1 });
    const at = Math.floor((z - marks.area.z) * 3) * width + Math.floor((x - marks.area.x) * 3);
    expect(data[at * 2 + 1]).toBe(Math.round(lands.marshAt(x, z) * 255));
  });

  it('says nothing of the places that nobody has seen', () => {
    const early = new Lands((hex) => (hexDistance(hex, SANCTUARY) > 5 ? 'hidden' : 'won'));
    const { data } = early.airOver(early.marksAround(SANCTUARY, 10)).image;
    expect(data!.every((value: number, i: number) => i % 2 === 0 || value === 0)).toBe(true);
  });
});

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
