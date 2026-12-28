import type { Battle } from './battle.ts';
import { dragonIds, dragons } from './dragons.ts';
import type { DragonDefinition, DragonId } from './dragons.ts';
import { breedOf } from './fighters.ts';
import type { Fighter } from './fighters.ts';
import { FUSION_DAMAGE, MAX_FUSIONS } from './gacha.ts';
import { soulIds, soulOf, souls } from './souls.ts';

const MOST_FUSIONS = MAX_FUSIONS + Math.max(...soulIds.map((id) => souls[id].fusions ?? 0));

function approach<T extends object>(base: T, full: object, fusions: number): T {
  const values = base as Readonly<Record<string, unknown>>;
  const reached = Object.entries(full).map(([key, goal]) => {
    const start = values[key];
    return [key, typeof start === 'number' ? start + Math.trunc(((goal - start) * fusions) / MAX_FUSIONS) : approach(start as object, goal, fusions)];
  });
  return { ...base, ...Object.fromEntries(reached) };
}

const stagesOf = (id: DragonId): DragonDefinition[] => Array.from({ length: MOST_FUSIONS + 1 }, (_, fusions) => approach(dragons[id], dragons[id].fullyFused ?? {}, fusions));

const stages = Object.fromEntries(dragonIds.map((id) => [id, stagesOf(id)])) as Record<DragonId, DragonDefinition[]>;

export function fusedDragon(dragon: DragonId, fusions: number): DragonDefinition {
  return stages[dragon][fusions]!;
}

export function fusionsOf(battle: Pick<Battle, 'fusions' | 'souls'>, dragon: Fighter): number {
  return (battle.fusions[dragon] ?? 0) + (soulOf(battle, dragon).fusions ?? 0);
}

export function definitionOf(battle: Battle, dragon: Fighter): DragonDefinition {
  return fusedDragon(breedOf(dragon), fusionsOf(battle, dragon));
}

export function fusedDamage(damage: number, fusions: number): number {
  return Math.trunc((damage * (100 + FUSION_DAMAGE * fusions)) / 100);
}
