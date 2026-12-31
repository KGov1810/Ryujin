import { describe, expect, it } from 'vitest';
import { careful, casual, describeCard, forestEdge, idle, playPlan, scattered, skilled, spiral } from '../src/index.ts';
import type { Battle, Strategy } from '../src/index.ts';
import { isWonAt } from './field.ts';

const play = (strategy: Strategy, games: number, usePowers = true): Battle[] => Array.from({ length: games }, (_, i) => playPlan(forestEdge, i + 1, strategy(forestEdge, i + 1), usePowers));
const shareWon = (battles: readonly Battle[]): number => battles.filter(({ status }) => status === 'won').length / battles.length;

describe('forest edge balance', () => {
  const cautious = play(careful, 50);

  it('is always lost without any dragon', () => {
    expect(shareWon(play(idle, 50))).toBe(0);
  });

  it('rewards careful placement', () => {
    expect(shareWon(cautious)).toBeGreaterThanOrEqual(0.9);
  });

  it('makes powers matter', () => {
    expect(shareWon(cautious) - shareWon(play(careful, 50, false))).toBeGreaterThanOrEqual(0.4);
  });

  it('spends most of the energy on powers', () => {
    const left = cautious.map(({ energy }) => energy[0]!);
    expect(left.sort((a, b) => a - b)[25]).toBeLessThan(30);
  });

  it('challenges a casual player without blocking them', () => {
    const rate = shareWon(play(casual, 200));
    expect(rate).toBeGreaterThanOrEqual(0.75);
    expect(rate).toBeLessThanOrEqual(0.9);
  }, 30_000);

  it('leaves random placement a fair chance', () => {
    const rate = shareWon(play(scattered, 200));
    expect(rate).toBeGreaterThanOrEqual(0.4);
    expect(rate).toBeLessThanOrEqual(0.6);
  }, 30_000);
});

describe('world balance', () => {
  const rateAt = (difficulty: number, games: number, ahead = 0): number => {
    const first = 3 * difficulty * (difficulty - 1);
    const places = Array.from({ length: 6 * difficulty }, (_, i) => first + i).filter((place) => !describeCard(spiral(place)).den);
    return Array.from({ length: games }, (_, i) => isWonAt(places[i % places.length]!, i + 1, skilled, ahead)).filter(Boolean).length / games;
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
    const rate = games.filter((place) => isWonAt(place, place, careful)).length / games.length;
    expect(rate).toBeGreaterThan(0.6);
    expect(rate).toBeLessThan(0.85);
  }, 30_000);

  it('makes the levels of the dragons decide', () => {
    expect(rateAt(12, 80, -6)).toBeLessThan(0.4);
    expect(rateAt(12, 80, 4)).toBeGreaterThan(0.85);
  }, 30_000);
});
