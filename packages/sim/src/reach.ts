import { giftsTo } from './company.ts';
import type { PowerDefinition } from './dragons.ts';
import { dragonOf } from './fighters.ts';
import type { Fighter, Roster } from './fighters.ts';
import { formOf } from './forms.ts';
import type { Grown } from './forms.ts';
import { sameHex } from './hex.ts';
import type { Hex } from './hex.ts';
import type { Level } from './levels.ts';
import { ruleOf } from './modifiers.ts';
import { soulOf } from './souls.ts';
import type { SoulId } from './souls.ts';

export interface Field {
  level: Level;
  souls: Roster<SoulId>;
  fusions?: Roster<number>;
  dragons?: readonly (Grown & { hex: Hex })[];
  patrons?: readonly Fighter[];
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

export function rangeOf(field: Field, dragon: Fighter, hex: Hex): number {
  const { range, molts } = dragonOf(dragon);
  const placed = molts && field.dragons?.find(({ id }) => id === dragon);
  const form = placed && formOf(field, placed);
  return reachFrom(field.level, hex, (form?.range ?? range) + (soulOf(field, dragon).range ?? 0) + (field.patrons?.length ? Math.max(0, ...giftsTo(field, dragon, hex, 'beacon')) : 0));
}

export function castRangeOf(level: Level, { range }: Pick<PowerDefinition, 'range'>, hex: Hex): number {
  return range === undefined ? Infinity : reachFrom(level, hex, range);
}

export const powerRangeOf = (level: Level, dragon: Fighter, hex: Hex): number => castRangeOf(level, dragonOf(dragon).power, hex);

export function discounted(field: Field, dragon: Fighter, cost: number): number {
  return Math.trunc((cost * ruleOf(field.level.rule).powerCost * (100 - (soulOf(field, dragon).discount ?? 0))) / 10_000);
}

export const powerCostOf = (field: Field, dragon: Fighter): number => discounted(field, dragon, dragonOf(dragon).power.cost);
