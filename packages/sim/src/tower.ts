import type { Biome, Level } from './levels.ts';
import type { ThreatId } from './threats.ts';
import { levelOf } from './world.ts';

export const FLOORS = 20;
export const OPEN_FLOORS = 1;

const LAND_HEIGHT = 4;
const DIFFICULTY_PER_FLOOR = 3;
const FAR_AWAY = 1_000_000;
const lands: readonly Biome[] = ['forest', 'marsh', 'reef', 'volcano', 'storm'];
const threats: readonly ThreatId[] = ['horde', 'stampede', 'raid', 'siege'];

export interface Floor {
  floor: number;
  biome: Biome;
  difficulty: number;
  boss: boolean;
}

export function describeFloor(floor: number): Floor {
  const step = floor - 1;
  return { floor, biome: lands[Math.trunc(step / LAND_HEIGHT)]!, difficulty: floor * DIFFICULTY_PER_FLOOR, boss: floor % LAND_HEIGHT === 0 };
}

export function isFloor(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 1 && (value as number) <= FLOORS;
}

export function floorLevel(floor: number): Level {
  const { biome, difficulty, boss } = describeFloor(floor);
  const step = (floor - 1) % LAND_HEIGHT;
  const level = levelOf({ hex: { q: FAR_AWAY + floor, r: 0 }, difficulty, biome, terrain: step, threat: threats[step]!, rule: null, challenge: 'untouched', den: boss, event: null });
  return { ...level, id: `tower:${floor}`, name: `Tenkaku, étage ${floor}` };
}
