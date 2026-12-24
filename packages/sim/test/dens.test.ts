import { describe, expect, it } from 'vitest';
import { describeCard, hexKey, levelOf, neighbors, recordPlan, rewardFor, skilled, spiral, usualCompany } from '../src/index.ts';

const cards = Array.from({ length: 3 * 30 * 31 }, (_, i) => describeCard(spiral(i)));
const dens = cards.filter((card) => card.den);

describe('boss dens', () => {
  it('start at difficulty 6', () => {
    expect(Math.min(...dens.map((card) => card.difficulty))).toBe(6);
  });

  it('take about one place in twenty', () => {
    const share = cards.filter((card) => card.difficulty >= 6).length / dens.length;
    expect(share).toBeGreaterThan(18);
    expect(share).toBeLessThan(22);
  });

  it('never touch each other', () => {
    const places = new Set(dens.map(({ hex }) => hexKey(hex)));
    expect(dens.filter(({ hex }) => neighbors(hex).some((near) => places.has(hexKey(near))))).toEqual([]);
  });

  it('are found on every side of the sanctuary, close to the first ones', () => {
    const early = dens.filter((card) => card.difficulty <= 9).map(({ hex }) => Math.floor((Math.atan2(hex.r * 1.5, (hex.q + hex.r / 2) * 1.732) + Math.PI) / (Math.PI / 3)));
    expect(new Set(early.map((side) => Math.min(side, 5))).size).toBe(6);
  });

  it('end with the huntsman and his hounds, without any special rule', () => {
    for (const card of dens.slice(0, 40)) {
      const level = levelOf(card);
      const bosses = level.waves.map((wave) => wave.groups.filter(({ enemy }) => enemy === 'huntsman').reduce((sum, { count }) => sum + count, 0));
      expect(bosses.at(-1)).toBe(1);
      expect(bosses.slice(0, -1).every((count) => count === 0)).toBe(true);
      expect(card.rule).toBeNull();
      expect(card.challenge).toBe('untangled');
    }
  });

  it('are the only places with a huntsman or with his challenge', () => {
    for (const card of cards.filter(({ den }) => !den).slice(0, 400)) {
      expect(card.challenge).not.toBe('untangled');
      expect(levelOf(card).waves.some((wave) => wave.groups.some(({ enemy }) => enemy === 'huntsman'))).toBe(false);
    }
  });

  it('give sixty shards and twice the experience', () => {
    const den = dens[0]!;
    expect(rewardFor(den, false)).toEqual({ experience: 2 * (30 + 3 * den.difficulty), shards: 60, challenge: false });
  });
});

describe('the balance of a den', () => {
  const games = 180;
  const winRate = (frees: boolean): number => {
    let wins = 0;
    for (let game = 0; game < games; game++) {
      const card = dens[game % 36]!;
      const level = levelOf(card);
      const { team, ranks, fusions } = usualCompany(card.difficulty);
      if (recordPlan(level, game + 1, skilled(level, game + 1, team), { powers: true, frees, ranks, fusions }).battle.status === 'won') wins += 1;
    }
    return wins / games;
  };

  it('asks a good player of the same level to earn his victory', () => {
    const rate = winRate(true);
    expect(rate).toBeGreaterThan(0.4);
    expect(rate).toBeLessThan(0.65);
  }, 30_000);

  it('punishes a player who never frees his dragons', () => {
    expect(winRate(false)).toBeLessThan(winRate(true) - 0.15);
  }, 30_000);
});
