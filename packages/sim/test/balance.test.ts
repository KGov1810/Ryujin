import { describe, expect, it } from 'vitest';
import { careful, casual, combineFingerprints, describeCard, forestEdge, hexDistance, idle, levelOf, playPlan, REFERENCE_FINGERPRINT, REFERENCE_GAMES, SANCTUARY, scattered, spiral } from '../src/index.ts';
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

describe('world balance', () => {
  const play = (place: number, seed: number): boolean => {
    const card = describeCard(spiral(place));
    const level = levelOf(card);
    return playPlan(level, seed, casual(level, seed), true, { okibi: card.difficulty, shizuku: card.difficulty, hibana: card.difficulty }).status === 'won';
  };

  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])('lets a casual player of level %i win most maps of the same difficulty', (difficulty) => {
    const first = 3 * difficulty * (difficulty - 1);
    const games = Array.from({ length: 120 }, (_, i) => play(first + (i % (6 * difficulty)), i + 1));
    const rate = games.filter(Boolean).length / games.length;
    expect(rate).toBeGreaterThanOrEqual(0.75);
    expect(rate).toBeLessThanOrEqual(0.92);
  }, 30_000);

  it('has no map that cannot be won', () => {
    const impossible = Array.from({ length: 330 }, (_, place) => place).filter((place) => ![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].some((seed) => play(place, seed)));
    expect(impossible.map(spiral)).toEqual([]);
  }, 60_000);

  it('walks every place once, ring after ring', () => {
    const places = Array.from({ length: 330 }, (_, i) => spiral(i));
    expect(new Set(places.map(({ q, r }) => `${q},${r}`)).size).toBe(330);
    expect(places.map((hex) => hexDistance(hex, SANCTUARY))).toEqual(Array.from({ length: 10 }, (_, i) => Array<number>(6 * (i + 1)).fill(i + 1)).flat());
  });
});

describe('reference fingerprint', () => {
  it('matches the thousand reference games', () => {
    expect(combineFingerprints(1, REFERENCE_GAMES)).toBe(REFERENCE_FINGERPRINT);
  }, 60_000);
});
