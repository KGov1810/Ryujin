import { describe, expect, it } from 'vitest';
import { biomeRules, describeCard, drawEvents, effortOf, eventIds, hasBoss, hexDistance, hexKey, isEventId, isSoulFound, levelOf, ODDS_UNIT, recordPlan, rewardFor, SANCTUARY, skilled, soulChanceOf, spiral, teamSize, trainingLevel, usualCompany } from '../src/index.ts';
import type { Biome, Card, DailyEvent, EnemyKind, Hex } from '../src/index.ts';
import { createRandom } from '../src/random.ts';

const bosses: Record<Biome, EnemyKind> = { forest: 'huntsman', marsh: 'apothecary', reef: 'harpooner', volcano: 'smith', storm: 'commodore' };
const places = Array.from({ length: 3 * 40 * 41 }, (_, i) => spiral(i));
const plains = places.map((hex) => describeCard(hex)).filter(({ den }) => !den);
const wanderers = plains.filter(({ difficulty }) => difficulty >= 6).map(({ hex }) => describeCard(hex, 'wanderer'));
const ringOf = (ring: number): Hex[] => places.filter((hex) => hexDistance(hex, SANCTUARY) === ring);

function drawMany(count: number, from: readonly Hex[], rank: number, team = teamSize(rank)): DailyEvent[][] {
  const { below } = createRandom(7);
  return Array.from({ length: count }, () => drawEvents(from, rank, team, below));
}

describe('the events of a day', () => {
  it('come by two, of two kinds, on two places', () => {
    for (const events of drawMany(500, ringOf(8), 8)) {
      expect(events).toHaveLength(2);
      const [one, two] = events as [DailyEvent, DailyEvent];
      expect(one.event).not.toBe(two.event);
      expect(hexKey(one.hex)).not.toBe(hexKey(two.hex));
    }
  });

  it('never fall on a den nor on a place far too hard', () => {
    const from = [...ringOf(6), ...ringOf(9), ...ringOf(14)];
    for (const { hex } of drawMany(500, from, 9).flat()) {
      const { den, difficulty } = describeCard(hex);
      expect(den).toBe(false);
      expect(effortOf(difficulty, 9)).not.toBe('brutal');
    }
    expect(drawMany(1, ringOf(12), 12, 3)[0]).toHaveLength(2);
    expect(effortOf(30, 30, 4)).toBe('brutal');
    expect(drawMany(1, ringOf(30), 30, 4)).toEqual([[]]);
  });

  it('bring the wandering boss from difficulty 6 only', () => {
    const kinds = (ring: number) => new Set(drawMany(300, ringOf(ring), ring).flat().map(({ event }) => event));
    expect([...kinds(5)].sort()).toEqual(['rain', 'spirits', 'training']);
    expect([...kinds(6)].sort()).toEqual([...eventIds].sort());
  });

  it('give every place the same chance', () => {
    const from = ringOf(5);
    const DAYS = 30_000;
    const counts = new Map<string, number>();
    for (const { hex } of drawMany(DAYS, from, 5).flat()) counts.set(hexKey(hex), (counts.get(hexKey(hex)) ?? 0) + 1);
    expect(counts.size).toBe(from.length);
    for (const count of counts.values()) expect(Math.abs(count / DAYS - 2 / from.length)).toBeLessThan(0.01);
  });

  it('are fewer when there are not enough places', () => {
    const [first] = ringOf(1);
    expect(drawMany(1, [], 1)).toEqual([[]]);
    expect(drawMany(1, [first!], 1)).toEqual([[{ hex: first, event: expect.any(String) }]]);
  });

  it('leave the places they were given untouched', () => {
    const from = ringOf(3);
    drawEvents(from, 3, 3, createRandom(1).below);
    expect(from).toEqual(ringOf(3));
  });

  it('are known by their names', () => {
    expect(eventIds.every(isEventId)).toBe(true);
    for (const value of ['boss', '', null, undefined, 0, ['rain'], 'toString']) expect(isEventId(value)).toBe(false);
  });
});

describe('the wandering boss', () => {
  it('changes the rule and the challenge of the card, nothing else', () => {
    for (const card of wanderers.slice(0, 400)) expect(card).toEqual({ ...describeCard(card.hex), rule: null, challenge: biomeRules[card.biome].dare, event: 'wanderer' });
    expect(wanderers.some(({ den }) => den)).toBe(false);
  });

  it('ends the battle like a den, on another level than the plain card', () => {
    for (const card of wanderers.slice(0, 200)) {
      const [level, plain] = [levelOf(card), levelOf(describeCard(card.hex))];
      const arrivals = level.waves.map(({ groups }) => groups.some(({ enemy }) => enemy === bosses[card.biome]));
      expect(arrivals).toEqual(level.waves.map((_, i) => i === level.waves.length - 1));
      expect(level.waves).toHaveLength(plain.waves.length);
      expect(level.rule).toBeUndefined();
      expect(level.id).toBe(`${plain.id}:wanderer`);
      expect(level.path).toEqual(plain.path);
    }
  });

  it('is a boss, as in a den', () => {
    const den = places.map((hex) => describeCard(hex)).find((card) => card.den)!;
    expect([hasBoss(den), hasBoss(wanderers[0]!), hasBoss(plains[0]!), hasBoss(describeCard(plains[0]!.hex, 'rain'))]).toEqual([true, true, false, false]);
  });
});

describe('the other events', () => {
  it('leave the battle exactly as it is', () => {
    for (const { hex } of plains.slice(0, 200)) {
      const plain = describeCard(hex);
      for (const event of ['rain', 'spirits', 'training'] as const) {
        const card = describeCard(hex, event);
        expect(card).toEqual({ ...plain, event });
        expect(levelOf(card)).toEqual(levelOf(plain));
      }
    }
  });

  it('are absent from a plain card and from the training', () => {
    expect(describeCard({ q: 1, r: 0 }).event).toBeNull();
    expect(trainingLevel('siege', 9, 3).waves.flatMap(({ groups }) => groups).some(({ enemy }) => enemy === 'huntsman')).toBe(false);
  });
});

describe('the rewards of an event', () => {
  const card = (changes: Partial<Card>): Card => ({ ...describeCard({ q: 10, r: 0 }), rule: null, ...changes });

  it('are sixty shards and the usual experience for the wandering boss', () => {
    expect(rewardFor(card({ event: 'wanderer' }), false)).toEqual({ experience: 60, shards: 60, challenge: false });
    expect(rewardFor(card({ event: 'wanderer' }), true)).toEqual({ experience: 75, shards: 60, challenge: true });
  });

  it('are twice the shards under the rain, bonus included', () => {
    expect(rewardFor(card({ event: 'rain' }), false)).toEqual({ experience: 60, shards: 24, challenge: false });
    expect(rewardFor(card({ event: 'rain', rule: 'march' }), true)).toEqual({ experience: 75, shards: 32, challenge: true });
  });

  it('are twice the experience for the training, bonus included', () => {
    expect(rewardFor(card({ event: 'training' }), false)).toEqual({ experience: 120, shards: 12, challenge: false });
    expect(rewardFor(card({ event: 'training', rule: 'fog' }), true)).toEqual({ experience: 186, shards: 12, challenge: true });
  });

  it('are the usual ones in the night of the souls, with more chances of a soul', () => {
    expect(rewardFor(card({ event: 'spirits' }), true)).toEqual(rewardFor(card({}), true));
    for (const event of [null, 'wanderer', 'rain', 'training'] as const) expect(soulChanceOf(event)).toBe(0.12 * ODDS_UNIT);
    expect(soulChanceOf('spirits')).toBe(0.2 * ODDS_UNIT);
    const rolls = [1199, 1200, 1999, 2000];
    expect(rolls.map((roll) => isSoulFound(() => roll))).toEqual([true, false, false, false]);
    expect(rolls.map((roll) => isSoulFound(() => roll, 'spirits'))).toEqual([true, true, true, false]);
  });
});

describe('the balance of the wandering boss', () => {
  const rings = Array.from({ length: 35 }, (_, i) => wanderers.filter(({ biome, difficulty }) => biome === 'forest' && difficulty === 6 + i)).filter((ring) => ring.length > 0);
  const games = 10 * rings.length;
  const winRate = (frees: boolean): number => {
    let wins = 0;
    for (let game = 0; game < games; game++) {
      const cards = rings[game % rings.length]!;
      const card = cards[(game * 7) % cards.length]!;
      const level = levelOf(card);
      const { team, ranks, fusions } = usualCompany(card.difficulty);
      if (recordPlan(level, game + 1, skilled(level, game + 1, team), { powers: true, frees, ranks, fusions }).battle.status === 'won') wins += 1;
    }
    return wins / games;
  };

  it('lets a good player of the same level win about six times out of ten in the forest, and far less when he never frees his dragons', () => {
    const rate = winRate(true);
    expect(rate).toBeGreaterThan(0.5);
    expect(rate).toBeLessThan(0.72);
    expect(winRate(false)).toBeLessThan(rate - 0.1);
  }, 120_000);
});
