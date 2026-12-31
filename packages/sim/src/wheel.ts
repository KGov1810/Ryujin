import { ODDS_UNIT } from './gacha.ts';
import type { Below } from './gacha.ts';

export const prizeIds = ['shards-10', 'shards-15', 'shards-25', 'experience', 'shards-50', 'soul', 'summon', 'shards-200'] as const;

export type PrizeId = (typeof prizeIds)[number];

export interface Prize {
  odds: number;
  shards: number;
}

export const SPINS_PER_SOUL = 7;
export const CONSOLATION_SHARDS = 25;

export const prizes: Readonly<Record<PrizeId, Prize>> = {
  'shards-10': { odds: 3400, shards: 10 },
  'shards-15': { odds: 2300, shards: 15 },
  'shards-25': { odds: 1600, shards: 25 },
  experience: { odds: 1200, shards: 0 },
  'shards-50': { odds: 600, shards: 50 },
  soul: { odds: 500, shards: 0 },
  summon: { odds: 300, shards: 0 },
  'shards-200': { odds: 100, shards: 200 },
};

export function drawPrize(below: Below): PrizeId {
  let left = below(ODDS_UNIT);
  return prizeIds.find((id) => (left -= prizes[id].odds) < 0)!;
}

export const isSoulGifted = (spins: number): boolean => spins > 0 && spins % SPINS_PER_SOUL === 0;

export const spinsBeforeSoul = (spins: number): number => SPINS_PER_SOUL - (spins % SPINS_PER_SOUL);
