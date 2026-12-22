import { describe, expect, it } from 'vitest';
import { experienceFor, experienceToNext, gainExperience, MAX_RANK, shardsFor, strengthen, teamSize } from '../src/index.ts';

const start = { rank: 1, experience: 0 };

describe('experience', () => {
  it('grows with the difficulty and doubles in a boss lair', () => {
    expect(experienceFor(1)).toBe(33);
    expect(experienceFor(10)).toBe(60);
    expect(experienceFor(10, true)).toBe(120);
  });

  it('keeps the remainder after a rank up', () => {
    expect(gainExperience(start, 99)).toEqual({ rank: 1, experience: 99 });
    expect(gainExperience(start, 130)).toEqual({ rank: 2, experience: 30 });
  });

  it('can climb several ranks at once', () => {
    const needed = experienceToNext(1) + experienceToNext(2) + experienceToNext(3);
    expect(gainExperience(start, needed + 5)).toEqual({ rank: 4, experience: 5 });
  });

  it('stops at the highest rank', () => {
    expect(gainExperience(start, 1_000_000)).toEqual({ rank: MAX_RANK, experience: 0 });
    expect(gainExperience({ rank: MAX_RANK, experience: 0 }, 500)).toEqual({ rank: MAX_RANK, experience: 0 });
  });

  it('never lifts a dragon above its owner', () => {
    const dragon = gainExperience(start, 5000, 3);
    expect(dragon).toEqual({ rank: 3, experience: experienceToNext(3) - 1 });
    expect(gainExperience(dragon, 1, 4)).toEqual({ rank: 4, experience: 0 });
  });

  it('reaches the highest rank in about 300 maps played at the matching difficulty', () => {
    let progress = start;
    let maps = 0;
    while (progress.rank < MAX_RANK) {
      progress = gainExperience(progress, experienceFor(progress.rank));
      maps += 1;
    }
    expect(maps).toBeGreaterThan(280);
    expect(maps).toBeLessThan(330);
  });
});

describe('rewards', () => {
  it('gives the agreed shards', () => {
    expect(shardsFor()).toBe(12);
    expect(shardsFor(true)).toBe(60);
  });
});

describe('ranks', () => {
  it('opens one team slot every ten ranks, up to nine', () => {
    expect([1, 9, 10, 29, 59, 60].map(teamSize)).toEqual([3, 3, 4, 5, 8, 9]);
  });

  it('adds four percent of damage per rank, on top of the previous ones', () => {
    expect([1, 2, 3].map((rank) => strengthen(3000, rank))).toEqual([3000, 3120, 3244]);
    for (const rank of [10, 30, 60]) expect(strengthen(3000, rank) / (3000 * 1.04 ** (rank - 1))).toBeCloseTo(1, 2);
  });
});
