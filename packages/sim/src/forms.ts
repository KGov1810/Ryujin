import type { Battle, BattleEvent, PlacedDragon } from './battle.ts';
import type { Form, Molts } from './dragons.ts';
import { breedOf } from './fighters.ts';
import type { Fighter, Roster } from './fighters.ts';
import { definitionOf, fusedDragon, fusionsOf } from './fusions.ts';
import { squaredDistance, squaredReach, toPlane } from './hex.ts';
import type { Point } from './hex.ts';
import { rangeOf } from './reach.ts';
import { soulOf } from './souls.ts';
import type { SoulId } from './souls.ts';

export type Grown = Pick<PlacedDragon, 'id' | 'felled' | 'molting'>;

export interface Nursery {
  fusions?: Roster<number>;
  souls: Roster<SoulId>;
}

const moltsOf = ({ fusions = {}, souls }: Nursery, dragon: Fighter): Molts | undefined => fusedDragon(breedOf(dragon), fusionsOf({ fusions, souls }, dragon)).molts;

export function stageOf(nursery: Nursery, { id, felled, molting }: Grown): number {
  const molts = moltsOf(nursery, id);
  if (!molts) return 0;
  if (molting > 0 || felled >= molts.last.kills) return 2;
  return felled >= molts.middle.kills ? 1 : 0;
}

export function formOf(nursery: Nursery, placed: Grown): Form | undefined {
  const molts = moltsOf(nursery, placed.id);
  return molts && [undefined, molts.middle, molts.last][stageOf(nursery, placed)];
}

export function mend(battle: Battle, dragon: Fighter, most: number, events: BattleEvent[]): void {
  const given = battle.mended[dragon] ?? 0;
  if (battle.lives === 0 || battle.lives >= battle.level.lives || given >= most) return;
  battle.lives += 1;
  battle.mended[dragon] = given + 1;
  events.push({ type: 'mend', dragon });
}

export function countFelled(battle: Battle, at: Point, events: BattleEvent[]): void {
  for (const placed of battle.dragons) {
    const { molts, mends } = definitionOf(battle, placed.id);
    const { thriving, rewinding } = soulOf(battle, placed.id);
    if ((!molts && !mends && !thriving && !rewinding) || placed.held > 0 || squaredDistance(toPlane(placed.hex), at) > squaredReach(rangeOf(battle, placed.id, placed.hex))) continue;
    placed.felled += 1;
    if (rewinding) battle.recharge[placed.id] = Math.max(0, (battle.recharge[placed.id] ?? 0) - rewinding);
    if (mends && placed.felled % mends.kills === 0) mend(battle, placed.id, mends.most, events);
  }
}
