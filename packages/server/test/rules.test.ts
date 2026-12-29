import { careful, describeCard, dragons, dragonsOfRarity, drawDragon, drawSoul, isSoulFound, levelOf, oddsOf, ODDS_UNIT, rarities, rarityOdds, recordPlan, recycledShards, sameRank, SOUL_CHANCE, soulIds, soulOdds, soulOddsOf, souls as kinds, soulsOfRarity, starterIds, starterRanks, summonableIds } from '@ryujin/sim';
import type { DragonId, SoulId } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { drawDragons } from '../src/drawing.ts';
import { gainsOf, growDragon, replayExpedition } from '../src/expedition.ts';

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
    const counts = new Map<DragonId, number>(summonableIds.map((id) => [id, 0]));
    for (let i = 0; i < DRAWS; i++) {
      const dragon = drawDragon(randomBelow);
      counts.set(dragon, counts.get(dragon)! + 1);
    }
    for (const rarity of rarities) {
      const share = dragonsOfRarity(rarity).reduce((sum, id) => sum + counts.get(id)!, 0) / DRAWS;
      expect(Math.abs(share - rarityOdds[rarity] / ODDS_UNIT), rarity).toBeLessThan(0.002);
    }
    for (const id of summonableIds) {
      const odds = oddsOf(id);
      expect(Math.abs(counts.get(id)! / DRAWS - odds), id).toBeLessThan(6 * Math.sqrt((odds * (1 - odds)) / DRAWS));
    }
  }, 60_000);

  it('keeps every rate of the souls over a million real openings', () => {
    const OPENINGS = 1_000_000;
    const counts = new Map<SoulId, number>(soulIds.map((id) => [id, 0]));
    for (let i = 0; i < OPENINGS; i++) {
      const soul = drawSoul(randomBelow);
      counts.set(soul, counts.get(soul)! + 1);
    }
    for (const rarity of rarities) {
      const share = soulsOfRarity(rarity).reduce((sum, id) => sum + counts.get(id)!, 0) / OPENINGS;
      expect(Math.abs(share - soulOdds[rarity] / ODDS_UNIT), rarity).toBeLessThan(0.002);
    }
    for (const id of soulIds) {
      const odds = soulOddsOf(id);
      expect(Math.abs(counts.get(id)! / OPENINGS - odds), id).toBeLessThan(6 * Math.sqrt((odds * (1 - odds)) / OPENINGS));
    }
  }, 60_000);

  it('finds a soul in twelve victories out of a hundred, twenty in the night of the souls, over a million real victories', () => {
    const VICTORIES = 1_000_000;
    let found = 0;
    let foundAtNight = 0;
    for (let i = 0; i < VICTORIES; i++) {
      found += isSoulFound(randomBelow) ? 1 : 0;
      foundAtNight += isSoulFound(randomBelow, 'spirits') ? 1 : 0;
    }
    expect(Math.abs(found / VICTORIES - 0.12)).toBeLessThan(0.002);
    expect(Math.abs(foundAtNight / VICTORIES - 0.2)).toBeLessThan(0.002);
  }, 60_000);

  it('keeps the promised rates of the souls', () => {
    expect([SOUL_CHANCE, soulOdds]).toEqual([1200, { common: 4800, uncommon: 2700, rare: 1500, epic: 700, legendary: 300 }]);
    for (const odds of [soulOdds, rarityOdds]) expect(rarities.reduce((sum, rarity) => sum + odds[rarity], 0)).toBe(ODDS_UNIT);
    for (const rarity of rarities) expect(soulsOfRarity(rarity)).toEqual(soulIds.filter((id) => kinds[id].rarity === rarity));
    expect(soulIds.reduce((sum, id) => sum + soulOddsOf(id), 0)).toBeCloseTo(1, 10);
  });

  it('draws whole numbers below the bound, all of them', () => {
    for (const bound of [1, 2, 3, 6]) {
      const seen = new Set(Array.from({ length: 2000 }, () => randomBelow(bound)));
      expect([...seen].sort()).toEqual(Array.from({ length: bound }, (_, value) => value));
    }
  });
});

const SPARES_FOR_EVERY_FUSION = 1 + 2 + 4 + 8 + 16;

describe('drawing', () => {
  it('keeps the promised refunds', () => {
    expect(recycledShards).toEqual({ common: 10, uncommon: 15, rare: 25, epic: 50, legendary: 100 });
  });

  it.each(['shizuku', 'sango', 'kazan', 'suigin', 'kurayami'] as const)('gives %s, then its duplicates, then shards', (dragon) => {
    const draws = drawDragons(40, [], always(dragon));
    const gain = recycledShards[dragons[dragon].rarity];
    expect(draws).toEqual([
      { dragon, fate: 'new', shards: 0 },
      ...Array.from({ length: SPARES_FOR_EVERY_FUSION }, () => ({ dragon, fate: 'spare', shards: 0 })),
      ...Array.from({ length: 39 - SPARES_FOR_EVERY_FUSION }, () => ({ dragon, fate: 'shards', shards: gain })),
    ]);
  });

  it('keeps only the duplicates that the next fusions need', () => {
    const fates = drawDragons(3, [{ id: 'okibi', fusions: 3, spares: 8 + 16 - 1 }], always('okibi')).map(({ fate }) => fate);
    expect(fates).toEqual(['spare', 'shards', 'shards']);
  });

  it('leaves the collection it was given untouched', () => {
    const owned = [{ id: 'okibi' as const, fusions: 0, spares: 0 }];
    drawDragons(10, owned, always('okibi'));
    expect(owned).toEqual([{ id: 'okibi', fusions: 0, spares: 0 }]);
  });
});

describe('expeditions', () => {
  it.each([null, 'wanderer', 'rain'] as const)('replays a battle with the ranks, the fusions, the souls and the event it was started with (%s)', (event) => {
    const hex = { q: 1, r: 0 };
    const [ranks, fusions, souls] = [sameRank(starterIds, 4), { okibi: 5, shizuku: 2, hibana: 0 }, { okibi: 'force', hibana: 'fury' } as const];
    const level = levelOf(describeCard(hex, event));
    const { battle, recording } = recordPlan(level, 77, careful(level, 77), { powers: true, ranks, fusions, souls });
    const replayed = replayExpedition({ hex, seed: 77, ranks, fusions, souls, event }, recording);
    expect(replayed).toEqual(battle);
    expect(replayed).toMatchObject({ ranks, fusions, souls });
    expect(replayExpedition({ hex, seed: 77, ranks: starterRanks, fusions: {}, souls: {}, event }, []).status).toBe('lost');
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

describe('the gains of a victory', () => {
  const hex = { q: 3, r: 0 };
  const level = levelOf(describeCard(hex));
  const ranks = sameRank(starterIds, 12);
  const { battle } = recordPlan(level, 7, careful(level, 7), { powers: true, ranks });
  const gains = (event: 'spirits' | 'rain' | null) => gainsOf({ hex, seed: 7, ranks, fusions: {}, souls: {}, event }, battle, () => 1500);

  it('follow the event of the battle, soul included', () => {
    expect(battle.status).toBe('won');
    expect([gains(null).soul, gains('rain').soul, gains('spirits').soul]).toEqual([false, false, true]);
    expect(gains('rain')).toMatchObject({ event: 'rain', shards: 2 * gains(null).shards, experience: gains(null).experience });
  });
});
