import { dragonIds, dragons } from './dragons.ts';
import type { DragonId, Rarity } from './dragons.ts';
import type { EventId } from './events.ts';
import { soulIds, souls } from './souls.ts';
import type { SoulId } from './souls.ts';

export const SUMMON_PRICE = 100;
export const SUMMON_COUNTS = [1, 10] as const;
export const MAX_FUSIONS = 5;
export const FUSION_DAMAGE = 10;
export const ODDS_UNIT = 10_000;
export const HISTORY_LENGTH = 100;
export const SOUL_CHANCE = 1200;
export const SPIRITS_SOUL_CHANCE = 2000;
export const MAX_OPENINGS = 10;

export const rarities: readonly Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
export const rarityOdds: Readonly<Record<Rarity, number>> = { common: 5000, uncommon: 2800, rare: 1500, epic: 550, legendary: 150 };
export const soulOdds: Readonly<Record<Rarity, number>> = { common: 4800, uncommon: 2700, rare: 1500, epic: 700, legendary: 300 };
export const recycledShards: Readonly<Record<Rarity, number>> = { common: 10, uncommon: 15, rare: 25, epic: 50, legendary: 100 };

export type Fusions = Partial<Record<DragonId, number>>;

export type Fate = 'new' | 'spare' | 'shards';

export type Below = (bound: number) => number;

export const soulsOfRarity = (rarity: Rarity): SoulId[] => soulIds.filter((id) => souls[id].rarity === rarity);

const inTraining: ReadonlySet<DragonId> = new Set(['tsubame', 'sabi', 'hotaru', 'kitsunebi', 'tatsuko', 'ibuki', 'kagami', 'enishi']);

export const isSummonable = (dragon: DragonId): boolean => !inTraining.has(dragon);

export const summonableIds: readonly DragonId[] = dragonIds.filter(isSummonable);

export const dragonsOfRarity = (rarity: Rarity): DragonId[] => summonableIds.filter((id) => dragons[id].rarity === rarity);

export function oddsOf(dragon: DragonId): number {
  const { rarity } = dragons[dragon];
  if (!isSummonable(dragon)) return 0;
  return rarityOdds[rarity] / dragonsOfRarity(rarity).length / ODDS_UNIT;
}

export function soulOddsOf(soul: SoulId): number {
  const { rarity } = souls[soul];
  return soulOdds[rarity] / soulsOfRarity(rarity).length / ODDS_UNIT;
}

function drawRarity(odds: Readonly<Record<Rarity, number>>, below: Below): Rarity {
  let left = below(ODDS_UNIT);
  return rarities.find((candidate) => (left -= odds[candidate]) < 0)!;
}

export function drawDragon(below: Below): DragonId {
  const pool = dragonsOfRarity(drawRarity(rarityOdds, below));
  return pool[below(pool.length)]!;
}

export function drawSoul(below: Below): SoulId {
  const pool = soulsOfRarity(drawRarity(soulOdds, below));
  return pool[below(pool.length)]!;
}

export const soulChanceOf = (event: EventId | null): number => (event === 'spirits' ? SPIRITS_SOUL_CHANCE : SOUL_CHANCE);

export const isSoulFound = (below: Below, event: EventId | null = null): boolean => below(ODDS_UNIT) < soulChanceOf(event);

export interface Copies {
  fusions: number;
  spares: number;
}

export const fusionPrice = (fusions: number): number => 2 ** fusions;

const sparesWanted = (fusions: number): number => fusionPrice(MAX_FUSIONS) - fusionPrice(fusions);

export const canFuse = ({ fusions, spares }: Copies): boolean => fusions < MAX_FUSIONS && spares >= fusionPrice(fusions);

export function fateOf(owned: Copies | undefined): Fate {
  if (!owned) return 'new';
  return owned.spares < sparesWanted(owned.fusions) ? 'spare' : 'shards';
}
