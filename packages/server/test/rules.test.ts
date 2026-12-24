import { careful, describeCard, dragonIds, dragons, dragonsOfRarity, drawDragon, levelOf, MAX_FUSIONS, oddsOf, ODDS_UNIT, rarities, rarityOdds, recordPlan, recycledShards, sameRank, starterIds, starterRanks } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { drawDragons } from '../src/drawing.ts';
import { growDragon, replayExpedition } from '../src/expedition.ts';

const secrets = '../src/secrets.ts';
const { randomBelow } = (await import(secrets)) as { randomBelow(bound: number): number };

const always = (dragon: DragonId) => (bound: number): number => {
  const { rarity } = dragons[dragon];
  if (bound !== ODDS_UNIT) return dragonsOfRarity(rarity).indexOf(dragon);
  return rarities.slice(0, rarities.indexOf(rarity)).reduce((sum, other) => sum + rarityOdds[other], 0);
};

describe('odds', () => {
  it('keeps every rate over a million real draws', () => {
    const DRAWS = 1_000_000;
    const counts = new Map<DragonId, number>(dragonIds.map((id) => [id, 0]));
    for (let i = 0; i < DRAWS; i++) {
      const dragon = drawDragon(randomBelow);
      counts.set(dragon, counts.get(dragon)! + 1);
    }
    for (const rarity of rarities) {
      const share = dragonsOfRarity(rarity).reduce((sum, id) => sum + counts.get(id)!, 0) / DRAWS;
      expect(Math.abs(share - rarityOdds[rarity] / ODDS_UNIT), rarity).toBeLessThan(0.002);
    }
    for (const id of dragonIds) {
      const odds = oddsOf(id);
      expect(Math.abs(counts.get(id)! / DRAWS - odds), id).toBeLessThan(6 * Math.sqrt((odds * (1 - odds)) / DRAWS));
    }
  }, 60_000);

  it('draws whole numbers below the bound, all of them', () => {
    for (const bound of [1, 2, 3, 6]) {
      const seen = new Set(Array.from({ length: 2000 }, () => randomBelow(bound)));
      expect([...seen].sort()).toEqual(Array.from({ length: bound }, (_, value) => value));
    }
  });
});

describe('drawing', () => {
  it('keeps the promised refunds', () => {
    expect(recycledShards).toEqual({ common: 10, uncommon: 15, rare: 25, epic: 50, legendary: 100 });
  });

  it.each(['shizuku', 'sango', 'kazan', 'suigin', 'kurayami'] as const)('gives %s, then its duplicates, then shards', (dragon) => {
    const draws = drawDragons(10, [], always(dragon));
    const gain = recycledShards[dragons[dragon].rarity];
    expect(draws).toEqual([
      { dragon, fate: 'new', shards: 0 },
      ...Array.from({ length: MAX_FUSIONS }, () => ({ dragon, fate: 'spare', shards: 0 })),
      ...Array.from({ length: 9 - MAX_FUSIONS }, () => ({ dragon, fate: 'shards', shards: gain })),
    ]);
  });

  it('counts the fusions and the waiting duplicates together', () => {
    const fates = drawDragons(3, [{ id: 'okibi', fusions: 3, spares: 1 }], always('okibi')).map(({ fate }) => fate);
    expect(fates).toEqual(['spare', 'shards', 'shards']);
  });

  it('leaves the collection it was given untouched', () => {
    const owned = [{ id: 'okibi' as const, fusions: 0, spares: 0 }];
    drawDragons(10, owned, always('okibi'));
    expect(owned).toEqual([{ id: 'okibi', fusions: 0, spares: 0 }]);
  });
});

describe('expeditions', () => {
  it('replays a battle with the ranks and the fusions it was started with', () => {
    const hex = { q: 1, r: 0 };
    const [ranks, fusions] = [sameRank(starterIds, 4), { okibi: 5, shizuku: 2, hibana: 0 }];
    const level = levelOf(describeCard(hex));
    const { battle, recording } = recordPlan(level, 77, careful(level, 77), { powers: true, ranks, fusions });
    const replayed = replayExpedition({ hex, seed: 77, ranks, fusions }, recording);
    expect(replayed).toEqual(battle);
    expect(replayed).toMatchObject({ ranks, fusions });
    expect(replayExpedition({ hex, seed: 77, ranks: starterRanks, fusions: {} }, []).status).toBe('lost');
  });
});

describe('growth', () => {
  it.each([
    ['grows with the experience of a battle', { rank: 3, experience: 100 }, 60, 5, { rank: 4, experience: 20 }],
    ['stops at the rank of the player', { rank: 5, experience: 170 }, 60, 5, { rank: 5, experience: 179 }],
    ['keeps a resting dragon as it is', { rank: 2, experience: 90 }, 0, 5, { rank: 2, experience: 90 }],
    ['raises a resting dragon left too far behind', { rank: 1, experience: 90 }, 0, 5, { rank: 2, experience: 0 }],
    ['raises a fighting dragon still too far behind', { rank: 1, experience: 90 }, 60, 12, { rank: 9, experience: 0 }],
    ['never goes under the first rank', { rank: 1, experience: 90 }, 0, 2, { rank: 1, experience: 90 }],
  ])('%s', (_name, dragon, experience, playerRank, expected) => {
    expect(growDragon(dragon, experience, playerRank)).toEqual(expected);
  });
});
