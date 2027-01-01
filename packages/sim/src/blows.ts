import type { Battle, PlacedDragon } from './battle.ts';
import type { Breath, Breaths, Burn, DragonDefinition, Touch } from './dragons.ts';
import type { Fighter } from './fighters.ts';
import { mix } from './fingerprint.ts';
import { createRandom } from './random.ts';
import { soulOf } from './souls.ts';
import type { SoulEffects } from './souls.ts';

export type Blow = Touch & Pick<DragonDefinition, 'thorns'>;

export function isLucky(battle: Battle, percent = 0): boolean {
  if (percent === 0) return false;
  const roll = createRandom(battle.fingerprint).below(100);
  battle.fingerprint = mix(battle.fingerprint, percent);
  return roll < percent;
}

function smoulder({ damage, burn = { damage: 0, ticks: 0 } }: Touch, { share, ticks }: NonNullable<SoulEffects['embers']>): Burn {
  return { damage: burn.damage + (damage * share) / (100 * ticks), ticks: Math.max(burn.ticks, ticks) };
}

function kindle(strike: Blow, embers: NonNullable<SoulEffects['embers']>): Pick<DragonDefinition, 'burn' | 'thorns'> {
  const { thorns } = strike;
  return thorns ? { thorns: { ...thorns, damage: (thorns.damage * (100 + embers.share)) / 100 } } : { burn: smoulder(strike, embers) };
}

export function doubled<T extends Blow>(strike: T): T {
  const { damage, burn, poison, thorns } = strike;
  return {
    ...strike,
    damage: 2 * damage,
    ...(burn ? { burn: { ...burn, damage: 2 * burn.damage } } : {}),
    ...(poison ? { poison: { ...poison, stacks: 2 * poison.stacks } } : {}),
    ...(thorns ? { thorns: { ...thorns, damage: 2 * thorns.damage } } : {}),
  };
}

export function ensouled<T extends Blow>(battle: Battle, id: Fighter, strike: T): T {
  const { slow, embers, pace = 0 } = soulOf(battle, id);
  const { poison } = strike;
  if (!slow && !embers && pace >= 0) return strike;
  return {
    ...strike,
    ...(slow ? { slow: strike.slow ? { ...strike.slow, percent: strike.slow.percent + slow.percent } : slow } : {}),
    ...(embers ? kindle(strike, embers) : {}),
    ...(poison && pace < 0 ? { poison: { ...poison, ticks: Math.trunc((poison.ticks * 100) / (100 + pace)) } } : {}),
  };
}

export function breathOf({ mixed, cycle }: Breaths, attacks: number): Breath {
  return Object.assign({}, ...Array.from({ length: mixed }, (_, i) => cycle[(attacks + i) % cycle.length]!)) as Breath;
}

export function strikeOf(battle: Battle, placed: PlacedDragon, dragon: DragonDefinition): DragonDefinition {
  const { rhythm, breaths } = dragon;
  const breathed = breaths ? { ...dragon, ...breathOf(breaths, placed.attacks) } : dragon;
  return ensouled(battle, placed.id, rhythm && (placed.attacks + 1) % rhythm.every === 0 ? { ...breathed, ...rhythm } : breathed);
}

export function frontOf(battle: Battle, placed: PlacedDragon, dragon: DragonDefinition): DragonDefinition | undefined {
  const { least, damage, rhythm } = dragon;
  if (least === undefined) return undefined;
  return strikeOf(battle, placed, { ...dragon, damage: Math.max(least, damage), ...(rhythm && { rhythm: { ...rhythm, damage: Math.max(least, rhythm.damage ?? damage) } }) });
}
