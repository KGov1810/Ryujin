import { describe, expect, it } from 'vitest';
import { biomeAt, biomeRules, buildableCells, describeCard, effortOf, healthOf, hexDistance, isReachable, levelOf, neighbors, reachablePlaces, rewardFor, ruleIds, SANCTUARY, spiral, trainingLevel } from '../src/index.ts';
import type { Biome, Card, EnemyKind, Hex, ThreatId } from '../src/index.ts';

const around = (radius: number): Hex[] => {
  const cells: Hex[] = [];
  for (let q = -radius; q <= radius; q++) for (let r = -radius; r <= radius; r++) if (hexDistance({ q, r }, SANCTUARY) <= radius && (q || r)) cells.push({ q, r });
  return cells;
};
const world = around(25).map((hex) => describeCard(hex));

function sizesOf(card: Card): Partial<Record<EnemyKind, number>> {
  const sizes: Partial<Record<EnemyKind, number>> = {};
  for (const { enemy, count } of levelOf(card).waves.flatMap((wave) => wave.groups)) sizes[enemy] = (sizes[enemy] ?? 0) + count;
  return sizes;
}

describe('the world', () => {
  it('is the same for everyone and depends only on the place', () => {
    expect(around(6).map((hex) => describeCard(hex))).toEqual(world.filter(({ hex }) => hexDistance(hex, SANCTUARY) <= 6));
    expect(describeCard({ q: 5000, r: -9000 }).difficulty).toBe(9000);
  });

  it('gets harder with the distance to the sanctuary', () => {
    for (const { hex, difficulty } of world) expect(difficulty).toBe(hexDistance(hex, SANCTUARY));
  });

  it('never puts the same terrain on two neighbors', () => {
    for (const { hex, biome, terrain } of world) for (const near of neighbors(hex)) if (near.q || near.r) expect(describeCard(near)).not.toMatchObject({ biome, terrain });
  });

  it('uses every terrain, every rule and every challenge', () => {
    for (const [biome, { terrains }] of Object.entries(biomeRules)) expect(new Set(world.filter((c) => c.biome === biome).map((c) => c.terrain)).size).toBe(terrains.length);
    expect(new Set(world.flatMap((c) => c.rule ?? [])).size).toBe(ruleIds.length);
    expect(new Set(world.map((c) => c.challenge)).size).toBe(13);
    expect(new Set(world.map((c) => c.threat)).size).toBe(4);
  });

  it('brings special rules from the third step only, on about half of the maps', () => {
    expect(world.some((c) => c.difficulty < 3 && c.rule)).toBe(false);
    const far = world.filter((c) => c.difficulty >= 3);
    const share = far.filter((c) => c.rule).length / far.length;
    expect(share).toBeGreaterThan(0.45);
    expect(share).toBeLessThan(0.55);
  });

  it('brings new enemies one after the other', () => {
    const first = (enemy: EnemyKind) => Math.min(...world.filter((c) => sizesOf(c)[enemy]).map((c) => c.difficulty));
    expect(['soldier', 'swarm', 'runner'].map((enemy) => first(enemy as EnemyKind))).toEqual([1, 1, 1]);
    expect({ glider: first('glider'), bearer: first('bearer'), healer: first('healer'), colossus: first('colossus') }).toEqual({ glider: 3, bearer: 3, healer: 5, colossus: 7 });
  });

  it('gives every map the enemies of its main threat', () => {
    const leaders: Record<ThreatId, EnemyKind> = { horde: 'swarm', stampede: 'runner', raid: 'glider', siege: 'soldier' };
    for (const card of world) {
      const sizes = sizesOf(card);
      const leader = sizes[leaders[card.threat]]! / (card.threat === 'horde' ? 3 : 1);
      for (const enemy of Object.values(leaders)) if (enemy !== leaders[card.threat]) expect(leader).toBeGreaterThan((sizes[enemy] ?? 0) / (enemy === 'swarm' ? 6 : 1));
    }
  });

  it('never doubles the swarms of a horde', () => {
    expect(world.some((c) => c.threat === 'horde' && c.rule === 'pack')).toBe(false);
  });

  it('asks to stop gliders or colossi only where there are some', () => {
    for (const card of world.filter((c) => c.challenge === 'grounded')) expect(sizesOf(card).glider).toBeGreaterThan(0);
    for (const card of world.filter((c) => c.challenge === 'toppled')) expect(sizesOf(card).colossus).toBeGreaterThan(0);
  });

  it('builds playable levels', () => {
    for (const card of world.slice(0, 400)) {
      const level = levelOf(card);
      expect(level.waves).toHaveLength(Math.min(8, 4 + card.difficulty));
      expect(level.startEnergy).toBe(card.rule === 'famine' ? 3 : 5);
      expect(Boolean(level.detour)).toBe(card.rule === 'twin');
      expect((level.highlands?.length ?? 0) + (level.circles?.length ?? 0) > 0).toBe(card.difficulty >= 2);
      expect(buildableCells(level).length).toBeGreaterThanOrEqual(card.biome === 'marsh' ? 12 : 26);
      expect(level.biome).toBe(biomeAt(card.hex));
    }
  });
});

describe('effort', () => {
  it('starts gently, then follows the level of the player', () => {
    expect([1, 2, 3].map((difficulty) => effortOf(difficulty, 1))).toEqual(['easy', 'fair', 'fair']);
    for (const rank of [5, 15, 25, 35, 60]) expect(effortOf(rank, rank)).toBe('fair');
  });

  it('makes levels count on both sides', () => {
    for (const rank of [15, 25, 30, 60]) {
      expect(effortOf(rank - 4, rank)).toBe('easy');
      expect(effortOf(rank + 3, rank)).toBe('hard');
      expect(effortOf(rank + 8, rank)).toBe('brutal');
    }
  });

  it('lets a new place in the team open maps further away', () => {
    const order = ['easy', 'fair', 'hard', 'brutal'];
    for (const rank of [10, 20, 30, 40, 50, 60]) expect(order.indexOf(effortOf(rank, rank))).toBeLessThan(order.indexOf(effortOf(rank, rank - 1)));
    expect(effortOf(10, 10)).toBe('easy');
  });

  it('counts the dragons the player really owns', () => {
    expect(effortOf(12, 12)).toBe('easy');
    expect(effortOf(12, 12, 3)).toBe('hard');
    expect(effortOf(30, 30, 4)).toBe('brutal');
  });

  it('never stops growing', () => {
    const order = ['easy', 'fair', 'hard', 'brutal'];
    const efforts = Array.from({ length: 80 }, (_, i) => order.indexOf(effortOf(i + 1, 20)));
    expect(efforts).toEqual([...efforts].sort((a, b) => a - b));
    for (let difficulty = 6; difficulty <= 80; difficulty++) expect(healthOf(difficulty)).toBeGreaterThan(healthOf(difficulty - 1));
  });
});

describe('exploring', () => {
  const won = (...cells: Hex[]) => (hex: Hex) => cells.some((c) => c.q === hex.q && c.r === hex.r);

  it('starts around the sanctuary', () => {
    expect(around(2).filter((hex) => isReachable(hex, won()))).toHaveLength(6);
    expect(isReachable(SANCTUARY, won())).toBe(false);
  });

  it('opens the neighbors of a map that was won, which cannot be played again', () => {
    const first = { q: 1, r: 0 };
    expect(isReachable(first, won(first))).toBe(false);
    expect(isReachable({ q: 2, r: 0 }, won(first))).toBe(true);
    expect(isReachable({ q: 3, r: 0 }, won(first))).toBe(false);
  });

  it.each([0, 1, 5, 6, 40, 126])('lists each place next to the sanctuary or to one of %i won maps once', (count) => {
    const cells = Array.from({ length: count }, (_, i) => spiral(i * 3));
    const places = reachablePlaces(cells);
    const inOrder = (a: Hex, b: Hex) => a.q - b.q || a.r - b.r;
    expect(places.toSorted(inOrder)).toEqual(around(20).filter((hex) => isReachable(hex, won(...cells))).toSorted(inOrder));
  });
});

describe('rewards', () => {
  const card = (changes: Partial<Card>): Card => ({ ...describeCard({ q: 1, r: 0 }), rule: null, ...changes });

  it('follows the agreed amounts', () => {
    expect(rewardFor(card({ difficulty: 1 }), false)).toEqual({ experience: 33, shards: 12, challenge: false });
    expect(rewardFor(card({ difficulty: 10 }), false).experience).toBe(60);
  });

  it('adds the bonus of the rule and of the challenge', () => {
    expect(rewardFor(card({ difficulty: 10, rule: 'fog' }), false)).toMatchObject({ experience: 78, shards: 12 });
    expect(rewardFor(card({ difficulty: 10, rule: 'famine' }), false)).toMatchObject({ experience: 60, shards: 16 });
    expect(rewardFor(card({ difficulty: 10 }), true)).toMatchObject({ experience: 75, shards: 12, challenge: true });
    expect(rewardFor(card({ difficulty: 10, rule: 'fog' }), true).experience).toBe(93);
  });
});

describe('training', () => {
  it('gives the same battle for the same choices, on every terrain', () => {
    expect(trainingLevel('raid', 12, 7)).toEqual(trainingLevel('raid', 12, 7));
    for (const biome of Object.keys(biomeRules) as Biome[]) {
      const { length } = biomeRules[biome].terrains;
      const paths = Array.from({ length }, (_, place) => JSON.stringify(trainingLevel('horde', 3, place, biome).path));
      expect(new Set(paths).size).toBe(length);
    }
  });

  it('offers every threat at every difficulty, without a special rule', () => {
    for (const threat of ['horde', 'stampede', 'raid', 'siege'] as const) {
      for (let difficulty = 1; difficulty <= 20; difficulty++) {
        const { id, rule, waves } = trainingLevel(threat, difficulty, 3);
        expect(id).toBe(`training:forest:${threat}:${difficulty}:3`);
        expect(rule).toBeUndefined();
        expect(waves.every(({ groups }) => groups.length > 0)).toBe(true);
      }
    }
  });
});
