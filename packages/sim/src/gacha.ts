import { dragonIds, dragons } from './dragons.ts';
import type { DragonId, Rarity } from './dragons.ts';

export const SUMMON_PRICE = 100;
export const SUMMON_COUNTS = [1, 10] as const;
export const MAX_FUSIONS = 5;
export const FUSION_DAMAGE = 10;
export const ODDS_UNIT = 10_000;
export const HISTORY_LENGTH = 100;

export const rarities: readonly Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
export const rarityOdds: Readonly<Record<Rarity, number>> = { common: 5000, uncommon: 2800, rare: 1500, epic: 550, legendary: 150 };
export const recycledShards: Readonly<Record<Rarity, number>> = { common: 10, uncommon: 15, rare: 25, epic: 50, legendary: 100 };

export type Fusions = Partial<Record<DragonId, number>>;

export type Fate = 'new' | 'spare' | 'shards';

export const dragonsOfRarity = (rarity: Rarity): DragonId[] => dragonIds.filter((id) => dragons[id].rarity === rarity);

export function oddsOf(dragon: DragonId): number {
  const { rarity } = dragons[dragon];
  return rarityOdds[rarity] / dragonsOfRarity(rarity).length / ODDS_UNIT;
}

export function drawDragon(below: (bound: number) => number): DragonId {
  let left = below(ODDS_UNIT);
  const rarity = rarities.find((candidate) => (left -= rarityOdds[candidate]) < 0)!;
  const pool = dragonsOfRarity(rarity);
  return pool[below(pool.length)]!;
}

export function fateOf(owned: { fusions: number; spares: number } | undefined): Fate {
  if (!owned) return 'new';
  return owned.fusions + owned.spares < MAX_FUSIONS ? 'spare' : 'shards';
}
