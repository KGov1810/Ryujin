import { describe, expect, it } from 'vitest';
import { biomeRules, describeCard, hexKey, levelOf, neighbors, recordPlan, rewardFor, skilled, spiral, spread, usualCompany } from '../src/index.ts';
import type { Battle, Biome, EnemyKind, Strategy } from '../src/index.ts';

const cards = Array.from({ length: 3 * 30 * 31 }, (_, i) => describeCard(spiral(i)));
const dens = cards.filter((card) => card.den);
const bossOf: Record<Biome, EnemyKind> = { forest: 'huntsman', marsh: 'apothecary', reef: 'harpooner', volcano: 'smith', storm: 'commodore' };
const bosses = new Set(Object.values(bossOf));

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

  it('end with the boss of their biome and his hounds, without any special rule', () => {
    for (const card of dens) {
      const level = levelOf(card);
      const met = level.waves.map((wave) => wave.groups.filter(({ enemy }) => bosses.has(enemy)));
      expect(met.at(-1)).toEqual([{ enemy: bossOf[card.biome], count: 1, every: 1 }]);
      expect(met.slice(0, -1).flat()).toEqual([]);
      expect(level.waves.at(-1)!.groups.some(({ enemy }) => enemy === 'swarm')).toBe(true);
      expect(card.rule).toBeNull();
      expect(card.challenge).toBe(biomeRules[card.biome].dare);
    }
  });

  it('are found in every biome', () => {
    expect(new Set(dens.map(({ biome }) => biome))).toEqual(new Set(Object.keys(biomeRules)));
  });

  it('are the only places with a boss or with his challenge', () => {
    for (const card of cards.filter(({ den }) => !den).slice(0, 600)) {
      expect(Object.values(biomeRules).map(({ dare }) => dare)).not.toContain(card.challenge);
      expect(levelOf(card).waves.some((wave) => wave.groups.some(({ enemy }) => bosses.has(enemy)))).toBe(false);
    }
  });

  it('give sixty shards and twice the experience', () => {
    const den = dens[0]!;
    expect(rewardFor(den, false)).toEqual({ experience: 2 * (30 + 3 * den.difficulty), shards: 60, challenge: false });
  });
});

describe('the balance of a den', () => {
  const hunts = new Map<string, Battle[]>();
  const hunt = (biome: Biome, strategy: Strategy, frees = true, games = 180): Battle[] => {
    const lairs = dens.filter((card) => card.biome === biome);
    const key = [biome, strategy === spread, frees].join();
    const known = hunts.get(key) ?? [];
    const missing = Array.from({ length: Math.max(0, games - known.length) }, (_, i) => {
      const game = known.length + i;
      const card = lairs[game % Math.min(36, lairs.length)]!;
      const level = levelOf(card);
      const { team, ranks, fusions } = usualCompany(card.difficulty);
      return recordPlan(level, game + 1, strategy(level, game + 1, team), { powers: true, frees, ranks, fusions }).battle;
    });
    hunts.set(key, [...known, ...missing]);
    return hunts.get(key)!.slice(0, games);
  };
  const shareOf = (battles: readonly Battle[], isCounted: (battle: Battle) => boolean): number => battles.filter(isCounted).length / battles.length;
  const isWon = ({ status }: Battle): boolean => status === 'won';

  it.each([['forest', skilled], ['marsh', spread], ['reef', skilled], ['volcano', skilled], ['storm', skilled]] as const)('asks a good player of the same level to earn his victory in the %s', (biome, strategy) => {
    const rate = shareOf(hunt(biome, strategy, true, 120), isWon);
    expect(rate).toBeGreaterThan(0.26);
    expect(rate).toBeLessThan(0.58);
  }, 120_000);

  it('punishes a player who never frees his dragons from the nets', () => {
    expect(shareOf(hunt('forest', skilled, false), isWon)).toBeLessThan(shareOf(hunt('forest', skilled), isWon) - 0.15);
  }, 120_000);

  it('slows fewer dragons at a time when the player keeps them apart', () => {
    const [apart, together] = [hunt('marsh', spread), hunt('marsh', skilled)].map((battles) => shareOf(battles, ({ stats }) => stats.widestVial > 1));
    expect(apart).toBeLessThan(0.1);
    expect(together).toBeGreaterThan(0.6);
  }, 120_000);
});
