import type { EnemyKind } from './enemies.ts';
import { fromOffset, hexKey } from './hex.ts';
import type { Hex } from './hex.ts';
import type { RuleId } from './modifiers.ts';

export interface WaveGroup {
  enemy: EnemyKind;
  count: number;
  every: number;
  ambush?: true;
}

export interface Wave {
  delay: number;
  health?: number;
  groups: WaveGroup[];
}

export type Biome = 'forest' | 'marsh' | 'reef' | 'volcano' | 'storm';

export interface Level {
  id: string;
  name: string;
  biome: Biome;
  lives: number;
  startEnergy: number;
  columns: number;
  rows: number;
  path: Hex[];
  detour?: Hex[];
  mud?: Hex[];
  water?: Hex[];
  spring?: Hex;
  shoals?: Hex[];
  lava?: true;
  rods?: Hex[];
  obstacles: Hex[];
  highlands?: Hex[];
  circles?: Hex[];
  rule?: RuleId;
  waves: Wave[];
}

const cells = (list: [number, number][]): Hex[] => list.map(([column, row]) => fromOffset(column, row));

export function buildableCells(level: Level): Hex[] {
  const taken = new Set([...level.path, ...(level.detour ?? []), ...level.obstacles, ...(level.water ?? [])].map(hexKey));
  const free: Hex[] = [];
  for (let row = 0; row < level.rows; row++) {
    for (let column = 0; column < level.columns; column++) {
      const hex = fromOffset(column, row);
      if (!taken.has(hexKey(hex))) free.push(hex);
    }
  }
  return free;
}

export const forestEdge: Level = {
  id: 'forest-edge',
  name: 'La lisière',
  biome: 'forest',
  lives: 20,
  startEnergy: 5,
  columns: 7,
  rows: 11,
  path: cells([
    [1, 0], [1, 1], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [5, 3], [5, 4], [4, 4], [3, 4], [2, 4], [1, 4],
    [1, 5], [1, 6], [2, 6], [3, 6], [4, 6], [5, 6], [5, 7], [5, 8], [4, 8], [3, 8], [3, 9], [3, 10],
  ]),
  obstacles: cells([[4, 0], [6, 1], [0, 3], [3, 5], [6, 5], [0, 7], [0, 9], [1, 10], [6, 10]]),
  waves: [
    { delay: 100, groups: [{ enemy: 'soldier', count: 6, every: 36 }] },
    { delay: 200, health: 122, groups: [{ enemy: 'soldier', count: 10, every: 26 }] },
    { delay: 200, health: 145, groups: [{ enemy: 'swarm', count: 24, every: 8 }] },
    { delay: 200, health: 171, groups: [{ enemy: 'soldier', count: 10, every: 24 }, { enemy: 'runner', count: 6, every: 34 }] },
    { delay: 200, health: 200, groups: [{ enemy: 'runner', count: 16, every: 16 }] },
    { delay: 220, health: 248, groups: [{ enemy: 'soldier', count: 14, every: 20 }, { enemy: 'swarm', count: 24, every: 8 }] },
    { delay: 220, health: 302, groups: [{ enemy: 'soldier', count: 14, every: 18 }, { enemy: 'runner', count: 12, every: 18 }] },
    { delay: 240, health: 364, groups: [{ enemy: 'swarm', count: 36, every: 5 }, { enemy: 'soldier', count: 16, every: 16 }, { enemy: 'runner', count: 12, every: 18 }] },
  ],
};
