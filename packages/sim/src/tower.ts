import { biomeRules } from './biomes.ts';
import { floors } from './floors.ts';
import { LEAST_PLAYERS } from './fighters.ts';
import type { Biome, Level } from './levels.ts';
import { experienceFor } from './progression.ts';
import { randomOf } from './regions.ts';
import type { Reward } from './rewards.ts';
import { parseTerrain, TERRAIN_COLUMNS, TERRAIN_ROWS } from './terrains.ts';
import type { ThreatId } from './threats.ts';
import { groundOf, healthOf, lastStand, LIVES, START_ENERGY, wavesOf } from './world.ts';

export const FLOORS = 20;
export const FLOOR_SHARDS = 60;

const LAND_HEIGHT = 4;
const DIFFICULTY_PER_FLOOR = 3;
const FAR_AWAY = 1_000_000;
const WAVES = 3;
const PERCENT = 100;
export const lands: readonly Biome[] = ['forest', 'marsh', 'reef', 'volcano', 'storm'];
const threats: readonly ThreatId[] = ['horde', 'stampede', 'raid', 'siege'];
const terrains = floors.map(({ rows }) => parseTerrain(rows));

export interface Floor {
  floor: number;
  biome: Biome;
  difficulty: number;
  threat: ThreatId;
  boss: boolean;
}

export function describeFloor(floor: number): Floor {
  const step = floor - 1;
  return { floor, biome: lands[Math.trunc(step / LAND_HEIGHT)]!, difficulty: floor * DIFFICULTY_PER_FLOOR, threat: threats[step % LAND_HEIGHT]!, boss: floor % LAND_HEIGHT === 0 };
}

export function isFloor(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 1 && (value as number) <= FLOORS;
}

export function floorsOf(biome: Biome): number[] {
  const first = lands.indexOf(biome) * LAND_HEIGHT + 1;
  return Array.from({ length: LAND_HEIGHT }, (_, step) => first + step);
}

export const bestFloor = (climbed: readonly number[]): number => Math.max(0, ...climbed);

export const canOpen = (floor: number, best: number): boolean => floor <= best + 1;

export function floorReward(floor: number, rank: number, isFirst: boolean): Pick<Reward, 'experience' | 'shards'> {
  const experience = experienceFor(Math.min(describeFloor(floor).difficulty, rank));
  return isFirst ? { experience, shards: FLOOR_SHARDS } : { experience: Math.trunc(experience / 2), shards: 0 };
}

export function floorLevel(floor: number, players: number, toughness = floors[floor - 1]!.toughness[players - LEAST_PLAYERS]!): Level {
  const { biome, difficulty, threat, boss } = describeFloor(floor);
  const strength = healthOf(difficulty) * toughness;
  const waves = wavesOf(threat, difficulty, Math.trunc(strength / PERCENT), 1, randomOf({ q: FAR_AWAY + floor, r: 0 }, WAVES), biomeRules[biome].locals);
  return {
    id: `tower:${floor}:${players}`,
    name: `Tenkaku, étage ${floor}`,
    biome,
    lives: LIVES,
    startEnergy: START_ENERGY,
    columns: TERRAIN_COLUMNS,
    rows: TERRAIN_ROWS,
    ...groundOf(biome, terrains[floor - 1]!, false),
    waves: boss ? [...waves.slice(0, -1), lastStand(biome, strength * PERCENT)] : waves,
  };
}
