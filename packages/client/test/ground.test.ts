import { biomeRules, buildableCells, forest, forestEdge, groundOf, isHighland, parseTerrain, TERRAIN_COLUMNS, TERRAIN_ROWS } from '@ryujin/sim';
import type { Hex, Level, TerrainDefinition } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { biomeOf } from '../src/scene/biomes.ts';
import { createGround, HIGHLAND_RISE, PATH_LEVEL } from '../src/scene/ground.ts';
import { hexToWorld } from '../src/scene/units.ts';

const HUNTER_LANE = 0.45;
const levelsOf = (biome: Level['biome'], definitions: readonly TerrainDefinition[]): Level[] => definitions.map(({ rows }, i) => ({ ...forestEdge, id: `${biome}-${i}`, biome, columns: TERRAIN_COLUMNS, rows: TERRAIN_ROWS, ...groundOf(biome, parseTerrain(rows), true) }));
const terrains = levelsOf('forest', forest);
const wetlands = (['marsh', 'reef', 'volcano', 'storm'] as const).flatMap((biome) => levelsOf(biome, biomeRules[biome].terrains)).map((level): [string, Level] => [level.id, level]);
const levels: [string, Level][] = [forestEdge, ...terrains].map((level) => [level.id, level]);

const routes = (level: Level): Hex[][] => [level.path, ...(level.detour ? [level.detour] : [])];

function alongRoutes(level: Level, visit: (x: number, z: number, sideX: number, sideZ: number) => void): void {
  for (const route of routes(level)) {
    route.slice(1).forEach((hex, i) => {
      const from = hexToWorld(route[i]!);
      const to = hexToWorld(hex);
      const { x, z } = to.clone().sub(from).normalize();
      for (let step = 0; step <= 8; step++) {
        const at = from.clone().lerp(to, step / 8);
        visit(at.x, at.z, -z, x);
      }
    });
  }
}

it('covers the first level and the 40 generated terrains', () => {
  expect(levels).toHaveLength(41);
  expect(terrains.every(({ detour }) => detour!.length > 0)).toBe(true);
});

describe.each([...levels, ...wetlands])('the ground of %s', (_, level) => {
  const land = createGround(level, biomeOf(level).soil?.relief);

  it('is level at the centre of every cell where a dragon can stand', () => {
    for (const hex of buildableCells(level)) {
      const { x, z } = hexToWorld(hex);
      expect(land.height(x, z)).toBeCloseTo(isHighland(level, hex) ? HIGHLAND_RISE : 0, 5);
    }
  });

  it('stays under the hexagons drawn on it', () => {
    for (const hex of buildableCells(level)) {
      const { x, z } = hexToWorld(hex);
      const rise = isHighland(level, hex) ? HIGHLAND_RISE : 0;
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2;
        for (const radius of [0.3, 0.6]) expect(land.height(x + Math.sin(angle) * radius, z + Math.cos(angle) * radius)).toBeLessThan(rise + 0.025);
      }
    }
  });

  it('sinks to the path at every path cell', () => {
    for (const hex of routes(level).flat()) {
      const { x, z } = hexToWorld(hex);
      expect(land.height(x, z)).toBeCloseTo(PATH_LEVEL, 5);
      expect(land.pathDistance(x, z)).toBeCloseTo(0, 5);
    }
  });

  it('keeps the path flat and unbroken across the width the hunters use', () => {
    alongRoutes(level, (x, z, sideX, sideZ) => {
      for (const side of [-HUNTER_LANE, 0, HUNTER_LANE]) expect(land.height(x + sideX * side, z + sideZ * side)).toBeCloseTo(PATH_LEVEL, 5);
    });
  });

  it('never draws the path on a cell where a dragon can stand', () => {
    for (const hex of buildableCells(level)) {
      const { x, z } = hexToWorld(hex);
      expect(land.pathDistance(x, z)).toBeGreaterThan(1.2);
    }
  });
});

it('knows what lies outside the board', () => {
  const land = createGround(forestEdge);
  expect(land.isInside(-6, 4)).toBe(false);
  expect(land.isInside(6, -4)).toBe(false);
  expect(land.isInside(6, 19)).toBe(false);
  for (const hex of [...buildableCells(forestEdge), ...forestEdge.path, ...forestEdge.obstacles]) {
    const { x, z } = hexToWorld(hex);
    expect(land.isInside(x, z)).toBe(true);
  }
});

it('leads the path through the gate and out of the board', () => {
  const land = createGround(forestEdge);
  const { x, z } = hexToWorld(forestEdge.path[0]!);
  expect(land.pathDistance(x, z - 3)).toBeLessThan(0.5);
  expect(land.height(x, z - 0.8)).toBeCloseTo(PATH_LEVEL, 5);
});
