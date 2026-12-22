import { describe, expect, it } from 'vitest';
import { careful, combineFingerprints, forestEdge, idle, playPlan, REFERENCE_FINGERPRINT, REFERENCE_GAMES, scattered } from '../src/index.ts';
import type { Strategy } from '../src/index.ts';

function winRate(strategy: Strategy, games: number): number {
  const wins = Array.from({ length: games }, (_, i) => playPlan(forestEdge, i + 1, strategy(forestEdge, i + 1))).filter((b) => b.status === 'won');
  return wins.length / games;
}

describe('forest edge balance', () => {
  it('is always lost without any dragon', () => {
    expect(winRate(idle, 50)).toBe(0);
  });

  it('rewards careful placement', () => {
    expect(winRate(careful, 50)).toBeGreaterThanOrEqual(0.9);
  });

  it('makes random placement a coin toss', () => {
    const rate = winRate(scattered, 200);
    expect(rate).toBeGreaterThanOrEqual(0.3);
    expect(rate).toBeLessThanOrEqual(0.6);
  });
});

describe('reference fingerprint', () => {
  it('matches the thousand reference games', () => {
    expect(combineFingerprints(forestEdge, 1, REFERENCE_GAMES)).toBe(REFERENCE_FINGERPRINT);
  }, 60_000);
});
