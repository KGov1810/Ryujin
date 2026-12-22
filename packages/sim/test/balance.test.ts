import { describe, expect, it } from 'vitest';
import { careful, casual, combineFingerprints, forestEdge, idle, playPlan, REFERENCE_FINGERPRINT, REFERENCE_GAMES, scattered } from '../src/index.ts';
import type { Strategy } from '../src/index.ts';

function winRate(strategy: Strategy, games: number, usePowers = true): number {
  const wins = Array.from({ length: games }, (_, i) => playPlan(forestEdge, i + 1, strategy(forestEdge, i + 1), usePowers)).filter((b) => b.status === 'won');
  return wins.length / games;
}

describe('forest edge balance', () => {
  it('is always lost without any dragon', () => {
    expect(winRate(idle, 50)).toBe(0);
  });

  it('rewards careful placement', () => {
    expect(winRate(careful, 50)).toBeGreaterThanOrEqual(0.9);
  });

  it('makes powers matter', () => {
    expect(winRate(careful, 50, true) - winRate(careful, 50, false)).toBeGreaterThanOrEqual(0.4);
  });

  it('spends most of the energy on powers', () => {
    const left = Array.from({ length: 50 }, (_, i) => playPlan(forestEdge, i + 1, careful(forestEdge, i + 1), true).energy);
    expect(left.sort((a, b) => a - b)[25]).toBeLessThan(30);
  });

  it('challenges a casual player without blocking them', () => {
    const rate = winRate(casual, 200);
    expect(rate).toBeGreaterThanOrEqual(0.75);
    expect(rate).toBeLessThanOrEqual(0.9);
  });

  it('leaves random placement a fair chance', () => {
    const rate = winRate(scattered, 200);
    expect(rate).toBeGreaterThanOrEqual(0.4);
    expect(rate).toBeLessThanOrEqual(0.6);
  });
});

describe('reference fingerprint', () => {
  it('matches the thousand reference games', () => {
    expect(combineFingerprints(forestEdge, 1, REFERENCE_GAMES)).toBe(REFERENCE_FINGERPRINT);
  }, 60_000);
});
