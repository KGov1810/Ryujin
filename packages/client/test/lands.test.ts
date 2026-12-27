import { biomeAt, hexDistance, hexKey, isReachable, neighbors, SANCTUARY, sameHex, spiral } from '@ryujin/sim';
import type { Biome, Hex } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { strangers } from '../src/scene/evenings.ts';
import { FAR } from '../src/scene/ground.ts';
import { Lands } from '../src/scene/lands.ts';
import type { Place } from '../src/scene/map-sight.ts';
import { hexToWorld } from '../src/scene/units.ts';

const biomes: readonly Biome[] = ['forest', ...strangers];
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

describe('the biomes on the map', () => {
  const lands = new Lands((hex) => (hexDistance(hex, SANCTUARY) > 24 ? 'hidden' : 'won'));
  const cells = Array.from({ length: 1261 }, (_, place) => spiral(place));
  const isOf = (biome: Biome) => (hex: Hex): boolean => biomeAt(hex) === biome;
  const blendOf = (among: Lands, radius: number): { data: Uint8Array; sharesAt(x: number, z: number): Record<Biome, number>; sharesOn(hex: Hex): Record<Biome, number> } => {
    const marks = among.marksAround(SANCTUARY, radius);
    const { data, width } = among.blendOver(marks).image as { data: Uint8Array; width: number };
    const sharesAt = (x: number, z: number): Record<Biome, number> => {
      const at = (Math.floor((z - marks.area.z) * 3) * width + Math.floor((x - marks.area.x) * 3)) * 4;
      const [marsh, reef, volcano, storm] = [...data.subarray(at, at + 4)].map((value) => value / 255) as [number, number, number, number];
      return { forest: 1 - marsh - reef - volcano - storm, marsh, reef, volcano, storm };
    };
    return { data, sharesAt, sharesOn: (hex) => sharesAt(hexToWorld(hex).x, hexToWorld(hex).z) };
  };
  const { sharesAt, sharesOn } = blendOf(lands, 24);

  it.each(biomes)('%s fills the heart of its regions, alone', (biome) => {
    const inside = cells.filter((hex) => isOf(biome)(hex) && neighbors(hex).every(isOf(biome)));
    expect(inside.length).toBeGreaterThan(20);
    const alone = Object.fromEntries(biomes.map((other) => [other, other === biome ? 1 : 0]));
    for (const hex of inside) expect(sharesOn(hex)).toEqual(alone);
  });

  it.each([['marsh', 'forest'], ['marsh', 'reef'], ['reef', 'forest'], ['volcano', 'forest'], ['volcano', 'reef'], ['storm', 'forest'], ['storm', 'marsh'], ['storm', 'volcano']] as const)('%s melts into %s, without following the edges of the cells', (biome, other) => {
    const edges = cells.filter(isOf(biome)).flatMap((hex) => neighbors(hex).filter(isOf(other)).map((near) => [hexToWorld(hex), hexToWorld(near)] as const));
    const middles = edges.map(([from, to]) => sharesAt((from.x + to.x) / 2, (from.z + to.z) / 2));
    const shares = middles.map((middle) => middle[biome] / (middle[biome] + middle[other]));
    expect(shares.length).toBeGreaterThan(10);
    expect(Math.abs(shares.reduce((sum, share) => sum + share, 0) / shares.length - 0.5)).toBeLessThan(0.1);
    expect(shares.filter((share) => share > 0.02 && share < 0.98).length / shares.length).toBeGreaterThan(0.75);
    expect(Math.max(...shares) - Math.min(...shares)).toBeGreaterThan(0.4);
  });

  it('lets three of them meet, and never gives more than the whole', () => {
    const crossings = cells.filter((hex) => new Set([hex, ...neighbors(hex)].map(biomeAt)).size === 3);
    expect(crossings.length).toBeGreaterThan(20);
    let most = 0;
    for (const hex of crossings) {
      const { x, z } = hexToWorld(hex);
      for (const [dx, dz] of [[0, 0], [0.8, 0], [-0.8, 0], [0.4, 0.7], [-0.4, -0.7]] as const) {
        const shares = Object.values(sharesAt(x + dx, z + dz));
        expect(Math.min(...shares)).toBeGreaterThan(-0.01);
        most = Math.max(most, shares.filter((share) => share > 0.05).length);
      }
    }
    expect(most).toBe(3);
  });

  it('leaves the home forest exactly as it was', () => {
    const { data } = blendOf(lands, 1);
    expect(data.length).toBeGreaterThan(1000);
    expect(data.every((value) => value === 0)).toBe(true);
  });

  it('says nothing of the places that nobody has seen', () => {
    const early = (seen: number): Lands => new Lands((hex) => (hexDistance(hex, SANCTUARY) > seen ? 'hidden' : 'won'));
    expect(blendOf(early(5), 12).data.every((value) => value === 0)).toBe(true);
    const later = blendOf(early(10), 24);
    expect(cells.filter((hex) => hexDistance(hex, SANCTUARY) === 10).some((hex) => later.sharesOn(hex).forest === 0)).toBe(true);
    for (const hex of cells.filter((cell) => hexDistance(cell, SANCTUARY) > 11 && hexDistance(cell, SANCTUARY) < 21)) expect(later.sharesOn(hex).forest).toBe(1);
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
