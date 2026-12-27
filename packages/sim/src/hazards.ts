import { hexDistance, sameHex } from './hex.ts';
import type { Hex } from './hex.ts';
import type { Level } from './levels.ts';

export interface Cycle {
  first: number;
  every: number;
  ticks: number;
}

export const TIDE: Cycle = { first: 360, every: 260, ticks: 100 };
export const LAVA: Cycle & { pace: number; burn: number } = { first: 300, every: 300, ticks: 80, pace: 8, burn: 30 };
export const LIGHTNING: Cycle = { first: 200, every: 60, ticks: 160 };

function age(tick: number, first: number, every: number): number {
  return tick < first ? Infinity : (tick - first) % every;
}

export function isTideHigh(tick: number): boolean {
  return age(tick, TIDE.first, TIDE.every) < TIDE.ticks;
}

export function isFlooded({ shoals }: Level, hex: Hex, tick: number): boolean {
  return shoals !== undefined && isTideHigh(tick) && shoals.some((cell) => sameHex(cell, hex));
}

export function isMolten({ lava }: Level, step: number, tick: number): boolean {
  return lava === true && step >= 0 && age(tick, LAVA.first + step * LAVA.pace, LAVA.every) < LAVA.ticks;
}

export function isShoreOfLava({ lava, path }: Level, hex: Hex): boolean {
  return lava === true && path.some((cell) => hexDistance(cell, hex) <= 1);
}

export function isScorched(level: Level, hex: Hex, tick: number): boolean {
  return level.lava === true && level.path.some((cell, step) => isMolten(level, step, tick) && hexDistance(cell, hex) <= 1);
}

export function uptimeOf({ shoals = [], lava, path, rods = [] }: Level, hex: Hex): number {
  if (shoals.some((cell) => sameHex(cell, hex))) return 100 - Math.trunc((100 * TIDE.ticks) / TIDE.every);
  if (rods.some((cell) => sameHex(cell, hex))) return 100 + Math.trunc((100 * LIGHTNING.ticks) / (rods.length * LIGHTNING.every));
  const near = lava ? path.flatMap((cell, step) => (hexDistance(cell, hex) <= 1 ? [step] : [])) : [];
  return near.length === 0 ? 100 : 100 - Math.trunc((100 * (LAVA.ticks + LAVA.pace * (near.at(-1)! - near[0]!))) / LAVA.every);
}

export function isHalted(level: Level, hex: Hex, tick: number): boolean {
  return isFlooded(level, hex, tick) || isScorched(level, hex, tick);
}

export function isStruck({ rods = [] }: Level, hex: Hex, tick: number): boolean {
  const turn = rods.findIndex((cell) => sameHex(cell, hex));
  return turn >= 0 && age(tick, LIGHTNING.first + turn * LIGHTNING.every, rods.length * LIGHTNING.every) < LIGHTNING.ticks;
}
