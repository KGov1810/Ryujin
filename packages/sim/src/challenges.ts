import type { Battle } from './battle.ts';
import { AWAY_FOR_CHALLENGE, CALLS_FOR_CHALLENGE, DRAGONS_FOR_CHALLENGE, FORGED_FOR_CHALLENGE, HOLD_FOR_CHALLENGE, POWERS_FOR_CHALLENGE, SPLASHED_FOR_CHALLENGE, TARGETS_FOR_CHALLENGE } from './modifiers.ts';
import type { ChallengeId } from './modifiers.ts';

export type ChallengeState = 'open' | 'met' | 'failed';

const checks: Record<ChallengeId, { met(battle: Battle): boolean; failed(battle: Battle): boolean }> = {
  untouched: { met: ({ status }) => status === 'won', failed: ({ lives, level, mended }) => lives < level.lives || Object.keys(mended).length > 0 },
  steadfast: { met: ({ status }) => status === 'won', failed: ({ stats }) => stats.retreats > 0 },
  duo: { met: ({ status }) => status === 'won', failed: ({ stats }) => stats.placed.length > DRAGONS_FOR_CHALLENGE },
  grounded: { met: ({ status }) => status === 'won', failed: ({ stats }) => stats.leaks.glider > 0 },
  toppled: { met: ({ status }) => status === 'won', failed: ({ stats }) => stats.leaks.colossus > 0 },
  untangled: { met: ({ status }) => status === 'won', failed: ({ stats }) => stats.longestHold > HOLD_FOR_CHALLENGE },
  apart: { met: ({ status }) => status === 'won', failed: ({ stats }) => stats.widestVial > SPLASHED_FOR_CHALLENGE },
  ashore: { met: ({ status }) => status === 'won', failed: ({ stats }) => stats.longestAway > AWAY_FOR_CHALLENGE },
  unforged: { met: ({ status }) => status === 'won', failed: ({ stats }) => stats.widestForge > FORGED_FOR_CHALLENGE },
  cloudless: { met: ({ status }) => status === 'won', failed: ({ stats }) => stats.leaks.balloon > 0 },
  powerful: { met: ({ stats }) => stats.powers >= POWERS_FOR_CHALLENGE, failed: () => false },
  burst: { met: ({ stats }) => stats.widestPower >= TARGETS_FOR_CHALLENGE, failed: () => false },
  swift: { met: ({ stats }) => stats.calls >= CALLS_FOR_CHALLENGE, failed: () => false },
};

export function challengeState(battle: Battle, challenge: ChallengeId): ChallengeState {
  const { met, failed } = checks[challenge];
  if (failed(battle)) return 'failed';
  return met(battle) ? 'met' : 'open';
}

export function isChallengeWon(battle: Battle, challenge: ChallengeId): boolean {
  return battle.status === 'won' && challengeState(battle, challenge) === 'met';
}
