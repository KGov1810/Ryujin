import { describe, expect, it } from 'vitest';
import { findTerrainProblems, forest, hexDistance, parseTerrain } from '../src/index.ts';

const sample = [
  '.S.o.s.',
  '.#..+o.',
  '*#o+...',
  '..#^+..',
  '...#*++',
  '...#^.+',
  '..##..+',
  '.#...+.',
  '.o####.',
  '..o..#.',
  '.o...oG',
];

describe('reading a terrain', () => {
  it('follows both paths from their entrance to the sanctuary', () => {
    const rows = ['S..s...', '#.o+...', '.#.+...', '.#+....', '..#....', '..#....', '..#....', '.#.....', '.#.....', '.#.....', '.G.....'];
    const { path, detour } = parseTerrain(rows);
    expect(path[0]).toEqual({ q: 0, r: 0 });
    expect(path.at(-1)!.r).toBe(10);
    expect(detour[0]!.r).toBe(0);
    expect(detour.at(-1)).toEqual(path.at(-1));
  });

  it.each([
    ['a missing row', sample.slice(1)],
    ['an unknown mark', sample.map((row, i) => (i === 1 ? '.#..+x.' : row))],
    ['no second entrance', sample.map((row) => row.replace('s', '.'))],
    ['a cut path', sample.map((row, i) => (i === 3 ? '...^+..' : row))],
  ])('explains %s', (_, rows) => {
    expect(findTerrainProblems(rows)).not.toEqual([]);
  });
});

describe('the forest', () => {
  it('has forty valid terrains', () => {
    expect(forest).toHaveLength(40);
    forest.forEach(({ rows }, i) => expect([i, findTerrainProblems(rows)]).toEqual([i, []]));
  });

  it('never repeats a path', () => {
    const paths = forest.map(({ rows }) => rows.join('').replace(/[^S#G]/g, '.'));
    expect(new Set(paths).size).toBe(40);
  });

  it('offers short and long paths, special cells and enough room', () => {
    const terrains = forest.map(({ rows }) => parseTerrain(rows));
    const lengths = terrains.map(({ path }) => path.length);
    expect(Math.min(...lengths)).toBeLessThanOrEqual(18);
    expect(Math.max(...lengths)).toBeGreaterThanOrEqual(24);
    for (const { path, highlands, circles, detour } of terrains) {
      expect(highlands).toHaveLength(2);
      expect(circles).toHaveLength(2);
      expect(detour.length).toBeGreaterThan(8);
      for (const hex of [...highlands, ...circles]) expect(path.some((cell) => hexDistance(cell, hex) === 1)).toBe(true);
    }
  });
});
