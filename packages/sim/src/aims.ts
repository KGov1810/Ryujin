import type { Battle, PlacedDragon } from './battle.ts';
import { frontOf, strikeOf } from './blows.ts';
import type { DragonDefinition } from './dragons.ts';
import type { Fighter } from './fighters.ts';
import { definitionOf } from './fusions.ts';
import { toPlane } from './hex.ts';
import { attackOf, attackRangeOf, modelOf, ownAttackOf } from './mirrors.ts';
import { selectTargets } from './targets.ts';
import type { Candidate } from './targets.ts';

export interface Aim {
  dragon: DragonDefinition;
  strike: DragonDefinition;
  front: DragonDefinition | undefined;
  range: number;
  targets: Candidate[];
  model: Fighter | undefined;
}

function aimWith(battle: Battle, placed: PlacedDragon, dragon: DragonDefinition, candidates: Candidate[], model?: Fighter): Aim | null {
  const strike = strikeOf(battle, placed, dragon);
  const range = attackRangeOf(battle, placed, strike);
  const targets = selectTargets(strike, range, toPlane(placed.hex), candidates);
  return targets.length > 0 ? { dragon, strike, front: frontOf(battle, placed, dragon), range, targets, model } : null;
}

export function aimOf(battle: Battle, placed: PlacedDragon, candidates: Candidate[], dragon = definitionOf(battle, placed.id)): Aim | null {
  const model = dragon.mirrors && modelOf(battle, placed)?.id;
  const copied = model && aimWith(battle, placed, attackOf(battle, placed), candidates, model);
  return copied || aimWith(battle, placed, ownAttackOf(battle, placed, dragon), candidates);
}
