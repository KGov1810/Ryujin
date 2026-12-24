import { dragons } from './dragons.ts';
import type { DragonId } from './dragons.ts';
import { sameHex } from './hex.ts';
import type { Hex } from './hex.ts';
import type { Level } from './levels.ts';
import { ruleOf } from './modifiers.ts';
import { soulOf } from './souls.ts';
import type { Souls } from './souls.ts';

export interface Field {
  level: Level;
  souls: Souls;
}

export function isHighland(level: Level, hex: Hex): boolean {
  return level.highlands?.some((cell) => sameHex(cell, hex)) ?? false;
}

export function isCircle(level: Level, hex: Hex): boolean {
  return level.circles?.some((cell) => sameHex(cell, hex)) ?? false;
}

function reachFrom(level: Level, hex: Hex, range: number): number {
  return Math.max(1, range + (isHighland(level, hex) ? 1 : 0) + ruleOf(level.rule).range);
}

export function rangeOf(field: Field, dragon: DragonId, hex: Hex): number {
  return reachFrom(field.level, hex, dragons[dragon].range + (soulOf(field, dragon).range ?? 0));
}

export function powerRangeOf(level: Level, dragon: DragonId, hex: Hex): number {
  const { range } = dragons[dragon].power;
  return range === undefined ? Infinity : reachFrom(level, hex, range);
}

export function powerCostOf(field: Field, dragon: DragonId): number {
  return Math.trunc((dragons[dragon].power.cost * ruleOf(field.level.rule).powerCost * (100 - (soulOf(field, dragon).discount ?? 0))) / 10_000);
}
