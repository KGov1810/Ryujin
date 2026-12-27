import { dragons } from './dragons.ts';
import type { DragonId } from './dragons.ts';
import { drawDragon } from './gacha.ts';
import type { Below } from './gacha.ts';
import { hexDistance } from './hex.ts';
import type { Hex } from './hex.ts';
import { buildableCells, forestEdge } from './levels.ts';
import type { Level } from './levels.ts';

export const LESSON_DRAWS = [1, 0, 2] as const;
export const tipIds = ['play', 'squad', 'fusions', 'souls', 'quests'] as const;

export type LessonStep = 0 | 1 | 2;
export type TipId = (typeof tipIds)[number];

export const isLessonStep = (value: unknown): value is LessonStep => typeof value === 'number' && value in LESSON_DRAWS;
export const isTipId = (value: unknown): value is TipId => tipIds.some((tip) => tip === value);

const VICTORIES_BEFORE_POWER = 3;
const PATH_IN_SIGHT = 6;

const pathWithin = (hex: Hex, range: number): number => forestEdge.path.filter((cell) => hexDistance(cell, hex) <= range).length;

const closed = buildableCells(forestEdge).filter((hex) => pathWithin(hex, 1) === 0 || pathWithin(hex, 2) < PATH_IN_SIGHT);

export function lessonLevel(dragon: DragonId): Level {
  const { cost, power } = dragons[dragon];
  return {
    ...forestEdge,
    id: `lesson-${dragon}`,
    name: 'Le premier combat',
    startEnergy: cost + power.cost - VICTORIES_BEFORE_POWER,
    obstacles: [...forestEdge.obstacles, ...closed],
    waves: [
      { delay: 80, health: 40, groups: [{ enemy: 'soldier', count: 6, every: 36 }] },
      { delay: 140, health: 60, groups: [{ enemy: 'soldier', count: 8, every: 30 }, { enemy: 'colossus', count: 1, every: 30 }] },
    ],
  };
}

export function drawCompanion(known: readonly DragonId[], below: Below): DragonId {
  const drawn = drawDragon(below);
  return known.includes(drawn) ? drawCompanion(known, below) : drawn;
}
