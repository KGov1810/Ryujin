export const MAX_RANK = 60;

const STARTING_TEAM = 3;
const RANKS_PER_SLOT = 10;
const DAMAGE_PER_RANK = 2;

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

export function teamSize(rank: number): number {
  return STARTING_TEAM + Math.trunc(rank / RANKS_PER_SLOT);
}

export function strengthen(damage: number, rank: number): number {
  return Math.trunc((damage * (100 + DAMAGE_PER_RANK * (rank - 1))) / 100);
}

export function withBonus(amount: number, percent: number): number {
  return Math.trunc((amount * (100 + percent) + 50) / 100);
}
