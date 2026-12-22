import { describe, expect, it } from 'vitest';
import { buildableCells, describeCard, forest, hexDistance, isReachable, levelOf, neighbors, rewardFor, ruleIds, SANCTUARY } from '../src/index.ts';
import type { Card, Hex } from '../src/index.ts';

const around = (radius: number): Hex[] => {
  const cells: Hex[] = [];
  for (let q = -radius; q <= radius; q++) for (let r = -radius; r <= radius; r++) if (hexDistance({ q, r }, SANCTUARY) <= radius && (q || r)) cells.push({ q, r });
  return cells;
};
const world = around(25).map(describeCard);

describe('the world', () => {
  it('is the same for everyone and depends only on the place', () => {
    expect(around(6).map(describeCard)).toEqual(world.filter(({ hex }) => hexDistance(hex, SANCTUARY) <= 6));
    expect(describeCard({ q: 5000, r: -9000 }).difficulty).toBe(9000);
  });

  it('gets harder with the distance to the sanctuary', () => {
    for (const { hex, difficulty } of world) expect(difficulty).toBe(hexDistance(hex, SANCTUARY));
  });

  it('never puts the same terrain on two neighbors', () => {
    for (const { hex, terrain } of world) for (const near of neighbors(hex)) if (near.q || near.r) expect(describeCard(near).terrain).not.toBe(terrain);
  });

  it('uses every terrain, every rule and every challenge', () => {
    expect(new Set(world.map((c) => c.terrain)).size).toBe(forest.length);
    expect(new Set(world.flatMap((c) => c.rule ?? [])).size).toBe(ruleIds.length);
    expect(new Set(world.map((c) => c.challenge)).size).toBe(7);
  });

  it('brings special rules and gliders from the third step only, on about half of the maps', () => {
    const near = world.filter((c) => c.difficulty < 3);
    const far = world.filter((c) => c.difficulty >= 3);
    const flies = (card: Card) => levelOf(card).waves.some((w) => w.groups.some((g) => g.enemy === 'glider'));
    expect(near.some((c) => c.rule || flies(c))).toBe(false);
    const share = far.filter((c) => c.rule).length / far.length;
    expect(share).toBeGreaterThan(0.45);
    expect(share).toBeLessThan(0.55);
    expect(far.filter(flies).length / far.length).toBeGreaterThan(0.4);
  });

  it('asks to stop gliders only where there are some', () => {
    for (const card of world.filter((c) => c.challenge === 'grounded')) expect(levelOf(card).waves.some((w) => w.groups.some((g) => g.enemy === 'glider'))).toBe(true);
  });

  it('builds playable levels', () => {
    for (const card of world.slice(0, 400)) {
      const level = levelOf(card);
      expect(level.waves).toHaveLength(Math.min(8, 4 + card.difficulty));
      expect(level.startEnergy).toBe(card.rule === 'famine' ? 3 : 5);
      expect(Boolean(level.detour)).toBe(card.rule === 'twin');
      expect((level.highlands?.length ?? 0) + (level.circles?.length ?? 0) > 0).toBe(card.difficulty >= 2);
      expect(buildableCells(level).length).toBeGreaterThan(25);
      expect(level.biome).toBe('forest');
    }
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
