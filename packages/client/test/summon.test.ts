import { dragonIds, oddsOf, rarities, rarityOdds, recycledShards, SUMMON_PRICE } from '@ryujin/sim';
import type { Chronicle, Draw } from '@ryujin/server/protocol';
import { expect, it } from 'vitest';
import { climbs, describeFate, describeHaul, describePurse, describeTotal, formatCount, formatShare, groupByDay, labelFate, lightsOf, missingShards, shareOf } from '../src/ui/summon-texts.ts';

const plain = (text: string): string => text.replace(/\s/g, ' ');
const draw = (part: Partial<Draw> = {}): Draw => ({ dragon: 'okibi', fate: 'new', shards: 0, at: 0, ...part });

it('lasts from three seconds for a common to seven for a legendary, longer with each rarity', () => {
  const ends = rarities.map((rarity) => climbs[rarity].end);
  expect(ends[0]).toBe(3000);
  expect(ends.at(-1)).toBe(7000);
  for (const key of ['light', 'burst', 'end'] as const) {
    const moments = rarities.map((rarity) => climbs[rarity][key]);
    expect(moments).toEqual([...moments].sort((a, b) => a - b));
    expect(new Set(moments).size).toBe(rarities.length);
  }
});

it('leaves the player hoping until the next colour could have come', () => {
  rarities.forEach((rarity, i) => {
    const { light, burst, end } = climbs[rarity];
    const next = rarities[i + 1];
    expect(burst).toBeGreaterThan(next ? climbs[next].light : light);
    expect(end).toBeGreaterThan(burst);
  });
});

it('climbs through every colour up to the rarity obtained', () => {
  expect(lightsOf('common')).toEqual(['common']);
  expect(lightsOf('epic')).toEqual(['common', 'uncommon', 'rare', 'epic']);
  expect(lightsOf('legendary')).toEqual(rarities);
});

it('writes the rates the French way', () => {
  expect(rarities.map((rarity) => plain(formatShare(rarityOdds[rarity] / 10_000)))).toEqual(['50 %', '28 %', '15 %', '5,5 %', '1,5 %']);
  expect(plain(formatShare(oddsOf('okibi')))).toBe('8,33 %');
  expect(plain(formatShare(oddsOf('kurayami')))).toBe('0,75 %');
  expect(dragonIds.reduce((sum, id) => sum + oddsOf(id), 0)).toBeCloseTo(1);
});

it('separates the thousands', () => {
  expect([0, 999, 1240, 12_345].map(formatCount).map(plain)).toEqual(['0', '999', '1 240', '12 345']);
});

it('counts the missing shards', () => {
  expect(missingShards(0, 1)).toBe(SUMMON_PRICE);
  expect(missingShards(SUMMON_PRICE, 1)).toBe(0);
  expect(missingShards(340, 10)).toBe(10 * SUMMON_PRICE - 340);
  expect(missingShards(5000, 10)).toBe(0);
});

it('tells how far the next summon is', () => {
  expect(plain(describePurse(60))).toContain('Encore 40 éclats et');
  expect(plain(describePurse(99))).toContain('Encore 1 éclat et');
  expect(plain(describePurse(340))).toBe('Encore 660 éclats pour en invoquer 10 d’un coup.');
  expect(describePurse(1000)).not.toContain('Encore');
});

it('tells what each dragon becomes', () => {
  expect(plain(describeFate(draw()))).toBe('Nouveau dragon !');
  expect(plain(describeFate(draw({ fate: 'spare' })))).toBe('Doublon : à fusionner dans ta collection');
  expect(plain(describeFate(draw({ fate: 'shards', shards: recycledShards.common })))).toBe('Doublon en trop : +10 éclats');
  expect([draw(), draw({ fate: 'spare' }), draw({ fate: 'shards', shards: recycledShards.legendary })].map(labelFate).map(plain)).toEqual(['Nouveau', 'Doublon', '+100 éclats']);
});

it('sums up ten summons', () => {
  const spares = Array.from({ length: 6 }, () => draw({ fate: 'spare' }));
  expect(plain(describeHaul([draw(), ...spares, draw({ fate: 'shards', shards: 10 }), draw({ fate: 'shards', shards: 25 })]))).toBe('1 nouveau, 6 doublons, +35 éclats');
  expect(describeHaul([draw({ fate: 'spare' })])).toBe('1 doublon');
});

it('measures the real share of each rarity, even before the first summon', () => {
  const chronicle: Chronicle = { total: 40, byRarity: { common: 22, uncommon: 11, rare: 5, epic: 2, legendary: 0 }, last: [] };
  expect(rarities.map((rarity) => shareOf(chronicle, rarity))).toEqual([0.55, 0.275, 0.125, 0.05, 0]);
  expect(shareOf({ ...chronicle, total: 0 }, 'common')).toBe(0);
  expect([1, 40].map(describeTotal)).toEqual(['1 dragon invoqué', '40 dragons invoqués']);
});

it('sorts the last draws by day, the newest first', () => {
  const now = new Date(2027, 0, 2, 9).getTime();
  const times = [new Date(2027, 0, 1, 23, 59), new Date(2027, 0, 2, 0, 1), new Date(2026, 11, 24, 12), new Date(2027, 0, 2, 8)];
  const days = groupByDay(times.map((at) => draw({ at: at.getTime() })), now);
  expect(days.map(({ name }) => name)).toEqual(['Aujourd’hui', 'Hier', '24 décembre 2026']);
  expect(days[0]!.draws.map(({ at }) => at)).toEqual([times[3]!.getTime(), times[1]!.getTime()]);
  expect(groupByDay([], now)).toEqual([]);
});
