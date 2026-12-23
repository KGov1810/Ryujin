import { dragons } from './dragons.ts';
import type { DragonId } from './dragons.ts';
import { sameHex } from './hex.ts';
import type { Hex } from './hex.ts';
import type { Level } from './levels.ts';
import { ruleOf } from './modifiers.ts';

export function isHighland(level: Level, hex: Hex): boolean {
  return level.highlands?.some((cell) => sameHex(cell, hex)) ?? false;
}

export function isCircle(level: Level, hex: Hex): boolean {
  return level.circles?.some((cell) => sameHex(cell, hex)) ?? false;
}

function reachFrom(level: Level, hex: Hex, range: number): number {
  return Math.max(1, range + (isHighland(level, hex) ? 1 : 0) + ruleOf(level.rule).range);
}

export function rangeOf(level: Level, dragon: DragonId, hex: Hex): number {
  return reachFrom(level, hex, dragons[dragon].range);
}

export function powerRangeOf(level: Level, dragon: DragonId, hex: Hex): number {
  const { range } = dragons[dragon].power;
  return range === undefined ? Infinity : reachFrom(level, hex, range);
}

export function powerCostOf(level: Level, dragon: DragonId): number {
  return Math.trunc((dragons[dragon].power.cost * ruleOf(level.rule).powerCost) / 100);
}
