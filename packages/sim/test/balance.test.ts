import { describe, expect, it } from 'vitest';
import { careful, casual, combineFingerprints, describeCard, forestEdge, hexDistance, idle, levelOf, playPlan, REFERENCE_FINGERPRINT, REFERENCE_GAMES, SANCTUARY, scattered, skilled, spiral, usualCompany } from '../src/index.ts';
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
  }, 30_000);

  it('leaves random placement a fair chance', () => {
    const rate = winRate(scattered, 200);
    expect(rate).toBeGreaterThanOrEqual(0.4);
    expect(rate).toBeLessThanOrEqual(0.6);
  }, 30_000);
});

describe('world balance', () => {
  const play = (place: number, seed: number, strategy: Strategy, ahead = 0): boolean => {
    const card = describeCard(spiral(place));
    const level = levelOf(card);
    const { team, ranks, fusions } = usualCompany(card.difficulty + ahead);
    return playPlan(level, seed, strategy(level, seed, team), true, ranks, fusions).status === 'won';
  };
  const rateAt = (difficulty: number, games: number, ahead = 0): number => {
    const first = 3 * difficulty * (difficulty - 1);
    const places = Array.from({ length: 6 * difficulty }, (_, i) => first + i).filter((place) => !describeCard(spiral(place)).den);
    return Array.from({ length: games }, (_, i) => play(places[i % places.length]!, i + 1, skilled, ahead)).filter(Boolean).length / games;
  };

  it.each([
    [1, 0.85, 1],
    [2, 0.62, 0.85],
    [3, 0.58, 0.82],
    [4, 0.5, 0.75],
    [5, 0.4, 0.65],
    [6, 0.4, 0.65],
    [7, 0.4, 0.65],
    [8, 0.4, 0.65],
    [9, 0.4, 0.65],
    [10, 0.7, 0.95],
    [15, 0.4, 0.65],
    [20, 0.4, 0.7],
    [25, 0.35, 0.65],
  ])('asks a good player of level %i to work for a map of the same difficulty, less so when a dragon has just joined', (difficulty, least, most) => {
    const rate = rateAt(difficulty, 120);
    expect(rate).toBeGreaterThanOrEqual(least);
    expect(rate).toBeLessThanOrEqual(most);
  }, 30_000);

  it('rewards the best places on a map of the same difficulty', () => {
    const games = Array.from({ length: 150 }, (_, i) => 60 + i).filter((place) => !describeCard(spiral(place)).den);
    const rate = games.filter((place) => play(place, place, careful)).length / games.length;
    expect(rate).toBeGreaterThan(0.6);
    expect(rate).toBeLessThan(0.85);
  }, 30_000);

  it('makes the levels of the dragons decide', () => {
    expect(rateAt(12, 80, -6)).toBeLessThan(0.4);
    expect(rateAt(12, 80, 4)).toBeGreaterThan(0.85);
  }, 30_000);

  it('has no map that cannot be won', () => {
    const tries = Array.from({ length: 40 }, (_, i) => i + 1);
    const impossible = Array.from({ length: 330 }, (_, place) => place).filter((place) => !tries.some((seed) => play(place, seed, seed % 4 === 0 ? careful : skilled)));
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
