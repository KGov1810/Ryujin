import type { Battle, PlacedDragon } from './battle.ts';
import type { DragonDefinition, PowerDefinition } from './dragons.ts';
import { dragonOf, seatOf } from './fighters.ts';
import type { Fighter } from './fighters.ts';
import { formOf } from './forms.ts';
import { definitionOf } from './fusions.ts';
import { rarities } from './gacha.ts';
import { hexDistance, squaredDistance, toPlane } from './hex.ts';
import { rangeOf } from './reach.ts';

const PRECISION = 100;
const SHRINKING: ReadonlySet<string> = new Set(['stun', 'push', 'wall', 'bloom', 'raises', 'wisps', 'molt', 'ward', 'executes']);

export interface Casting {
  power: PowerDefinition;
  source: Fighter;
}

const worthOf = ({ id }: PlacedDragon): number => rarities.indexOf(dragonOf(id).rarity) * 100 + dragonOf(id).cost;

export function modelOf(battle: Pick<Battle, 'dragons'>, { id, hex }: Pick<PlacedDragon, 'id' | 'hex'>): PlacedDragon | undefined {
  if (!dragonOf(id).mirrors) return undefined;
  return battle.dragons
    .filter((other) => !dragonOf(other.id).mirrors && hexDistance(other.hex, hex) === 1)
    .reduce<PlacedDragon | undefined>((best, other) => (!best || worthOf(other) > worthOf(best) ? other : best), undefined);
}

function reflect({ id, name, rarity, cost, range, cooldown, mirrors, power, damage: least }: DragonDefinition, model: DragonDefinition): DragonDefinition {
  const pace = (cooldown + 1) / (model.cooldown + 1);
  const everyFew = (attacks: number): number => Math.max(1, Math.round(attacks / pace));
  const lessen = (damage: number, rate = 1): number => Math.round((damage * mirrors! * rate * PRECISION) / 100) / PRECISION;
  const { burn, poison, stun, thorns, rhythm, wisps, cone, bounce, jumps, fade, heads, barrage, beam, around, splash, line, grounded, aloft, slow, push, pierces, executes, rust, mark, binds } = model;
  return {
    id, name, rarity, cost, range, cooldown, power,
    cone, bounce, jumps, fade, heads, barrage, beam, around, splash, line, grounded, aloft, slow, push, pierces, executes, rust, mark, binds,
    damage: lessen(model.damage, pace),
    least,
    ...(burn && { burn: { ...burn, damage: lessen(burn.damage) } }),
    ...(stun && { stun: Math.max(1, Math.round(stun * pace)) }),
    ...(thorns && { thorns: { ...thorns, damage: lessen(thorns.damage, pace) } }),
    ...(rhythm && { rhythm: { ...rhythm, every: everyFew(rhythm.every), ...(rhythm.damage !== undefined && { damage: lessen(rhythm.damage) }) } }),
    ...(poison && { rhythm: { every: everyFew(1), poison: { ...poison, damage: lessen(poison.damage) } } }),
    ...(wisps && { splash: wisps.radius, grounded: true as const }),
  };
}

export function ownAttackOf(battle: Battle, placed: PlacedDragon, dragon = definitionOf(battle, placed.id)): DragonDefinition {
  const form = dragon.molts && formOf(battle, placed);
  return form ? { ...dragon, damage: form.damage } : dragon;
}

export function attackOf(battle: Battle, placed: PlacedDragon): DragonDefinition {
  const dragon = ownAttackOf(battle, placed);
  const model = modelOf(battle, placed);
  return model ? reflect(dragon, ownAttackOf(battle, model)) : dragon;
}

export function attackRangeOf(battle: Battle, placed: PlacedDragon, { around }: Pick<DragonDefinition, 'around'>): number {
  const range = rangeOf(battle, placed.id, placed.hex);
  const model = around && modelOf(battle, placed);
  return model ? Math.min(range, rangeOf(battle, model.id, placed.hex)) : range;
}

function helped(battle: Battle, dragon: Fighter, power: PowerDefinition): PowerDefinition {
  return dragonOf(dragon).aloft ? { ...power, aloft: definitionOf(battle, dragon).aloft! } : power;
}

function weaken<T extends object>(effect: T, share: number): T {
  const isHurting = 'damage' in effect;
  const shrink = ([key, value]: [string, unknown]): [string, unknown] => {
    if (typeof value === 'object' && value !== null) return [key, weaken(value, share)];
    if (typeof value !== 'number') return [key, value];
    if (key === 'damage') return [key, (value * share) / 100];
    return [key, SHRINKING.has(key) || (key === 'ticks' && !isHurting) ? Math.trunc((value * share) / 100) : value];
  };
  return Object.fromEntries(Object.entries(effect).map(shrink)) as T;
}

function prolonged({ dragons, haste, bloom, ward, webs, zones }: Battle, { id: mirror, hex }: PlacedDragon, power: PowerDefinition, source: Fighter): PowerDefinition {
  const { fury = 0, molting = 0 } = dragons.find(({ id }) => id === source) ?? {};
  const at = toPlane(hex);
  const wall = zones.filter((zone) => zone.kind === 'wall' && squaredDistance(zone.at, at) <= zone.radius * zone.radius);
  const longest = (lasting: readonly { left: number }[]): number => Math.max(0, ...lasting.map(({ left }) => left));
  return {
    ...power,
    prolongs: true,
    ...(power.haste && { haste: { ...power.haste, ticks: power.haste.ticks + haste.ticks } }),
    ...(power.fury && { fury: { ...power.fury, ticks: power.fury.ticks + fury } }),
    ...(power.molt && { molt: power.molt + molting }),
    ...(power.bloom && { bloom: power.bloom + bloom[seatOf(mirror)]! }),
    ...(power.ward && { ward: power.ward + ward }),
    ...(power.wall && { wall: power.wall + longest(wall) }),
    ...(power.binds && { binds: { ...power.binds, ticks: power.binds.ticks + longest(webs.filter(({ isWide }) => isWide)) } }),
  };
}

export function castingOf(battle: Battle, dragon: Fighter): Casting | null {
  const { power } = dragonOf(dragon);
  if (!power.echoes) return { power: helped(battle, dragon, power), source: dragon };
  const placed = battle.dragons.find(({ id }) => id === dragon);
  const { lastPower } = battle;
  if (!placed || !lastPower || lastPower.tick <= placed.arrived) return null;
  const { power: last } = dragonOf(lastPower.dragon);
  const isPersonal = Boolean(last.fury || last.molt);
  if (isPersonal && !battle.dragons.some(({ id }) => id === lastPower.dragon)) return null;
  return { power: helped(battle, lastPower.dragon, prolonged(battle, placed, weaken(last, power.echoes), lastPower.dragon)), source: lastPower.dragon };
}
