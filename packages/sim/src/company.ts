import type { Battle, PlacedDragon } from './battle.ts';
import type { Fighter, Roster } from './fighters.ts';
import { definitionOf } from './fusions.ts';
import { squaredDistance, squaredReach, toPlane } from './hex.ts';
import type { Hex } from './hex.ts';
import { soulOf } from './souls.ts';
import type { SoulEffects, SoulId } from './souls.ts';

type Gift = 'kinship' | 'banner' | 'beacon';

export interface Company {
  souls: Roster<SoulId>;
  patrons?: readonly Fighter[];
  dragons?: readonly Pick<PlacedDragon, 'id' | 'hex'>[];
}

export const isNear = (a: Hex, b: Hex, range: number): boolean => squaredDistance(toPlane(a), toPlane(b)) <= squaredReach(range);

export const isPatron = ({ kinship, banner, beacon }: SoulEffects): boolean => Boolean(kinship || banner || beacon);

export function companyOf(battle: Battle, { id, hex }: Pick<PlacedDragon, 'id' | 'hex'>, range: number): number {
  return battle.dragons.filter((other) => other.id !== id && isNear(other.hex, hex, range)).length;
}

const NOTHING: readonly number[] = [];

export function giftsTo({ souls, patrons = [], dragons = [] }: Company, id: Fighter, hex: Hex, gift: Gift): readonly number[] {
  if (patrons.length === 0) return NOTHING;
  return patrons.flatMap((patron) => {
    const aid = soulOf({ souls }, patron)[gift];
    const giver = aid && patron !== id && dragons.find((placed) => placed.id === patron);
    return giver && isNear(giver.hex, hex, aid.range) ? [aid.gift] : [];
  });
}

export const sumOf = (gifts: readonly number[]): number => gifts.reduce((sum, gift) => sum + gift, 0);

export const workersOf = ({ dragons }: Pick<Battle, 'dragons'>, trade: readonly Fighter[]): PlacedDragon[] => dragons.filter(({ id, held }) => held === 0 && trade.includes(id));

export function refreshOf(battle: Battle, id: Fighter): number {
  const own = soulOf(battle, id).refresh ?? 0;
  const placed = battle.nurses.length > 0 ? battle.dragons.find((dragon) => dragon.id === id) : undefined;
  if (!placed) return own;
  const helped = workersOf(battle, battle.nurses).map((nurse) => {
    const { range, percent } = definitionOf(battle, nurse.id).refreshes!;
    return nurse.id !== id && isNear(nurse.hex, placed.hex, range) ? percent : 0;
  });
  return own + Math.max(0, ...helped);
}

export function isSheltered(battle: Battle, { id, hex }: Pick<PlacedDragon, 'id' | 'hex'>): boolean {
  if (battle.shelter > 0) return true;
  if (battle.guardians.length === 0) return false;
  return workersOf(battle, battle.guardians).some((guardian) => guardian.id !== id && isNear(guardian.hex, hex, definitionOf(battle, guardian.id).shelters!));
}
