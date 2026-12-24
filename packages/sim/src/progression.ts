export const MAX_RANK = 60;

const RANK_GAP = 3;

export const STARTING_TEAM = 3;
const RANKS_PER_SLOT = 10;
const STRENGTH_UNIT = 10_000;

export const GROWTH_PER_RANK = 4;

export interface Progress {
  rank: number;
  experience: number;
}

export function experienceToNext(rank: number): number {
  return 100 + 20 * (rank - 1);
}

export function experienceFor(difficulty: number, boss = false): number {
  return (30 + 3 * difficulty) * (boss ? 2 : 1);
}

export function shardsFor(boss = false): number {
  return boss ? 60 : 12;
}

export function gainExperience(progress: Progress, amount: number, cap = MAX_RANK): Progress {
  let { rank } = progress;
  let experience = progress.experience + amount;
  while (rank < cap && experience >= experienceToNext(rank)) {
    experience -= experienceToNext(rank);
    rank += 1;
  }
  if (rank === MAX_RANK) return { rank, experience: 0 };
  return { rank, experience: Math.min(experience, experienceToNext(rank) - 1) };
}

export function lowestRank(rank: number): number {
  return Math.max(1, rank - RANK_GAP);
}

export function teamSize(rank: number): number {
  return STARTING_TEAM + Math.trunc(rank / RANKS_PER_SLOT);
}

const LAST_GROWTH = 400;
const growth = [STRENGTH_UNIT];

export function growthOf(level: number): number {
  const step = Math.min(level, LAST_GROWTH);
  while (growth.length < step) growth.push(Math.trunc((growth[growth.length - 1]! * (100 + GROWTH_PER_RANK)) / 100));
  return growth[step - 1]!;
}

export function strengthen(damage: number, rank: number): number {
  return Math.trunc((damage * growthOf(rank)) / STRENGTH_UNIT);
}

export function withBonus(amount: number, percent: number): number {
  return Math.trunc((amount * (100 + percent) + 50) / 100);
}
