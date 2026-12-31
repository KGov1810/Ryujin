import type { OwnedSoul } from '@ryujin/server/protocol';
import { recycledShards, soulIds, souls } from '@ryujin/sim';
import type { DragonId, SoulId } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { describeOdds, describeOpening, describeRecycling, describeSealed, describeWearers, labelHoard, labelRecycling, openableOf, openText, recycleText, sealedText } from '../src/ui/hoard-texts.ts';
import { stockOf } from '../src/ui/soul-stock.ts';
import { soulShelves } from '../src/ui/soul-texts.ts';

const owned = (soul: SoulId, ...wearers: (DragonId | null)[]): OwnedSoul[] => wearers.map((dragon, id) => ({ id, soul, dragon }));
const wearersOf = (...wearers: (DragonId | null)[]): string => describeWearers(stockOf(owned('fury', ...wearers)).get('fury')!);

describe('the sealed souls', () => {
  it('are counted on Home, unless an opening is waiting', () => {
    expect(labelHoard(0, false)).toBe('Mes âmes');
    expect(labelHoard(3, false)).toBe('Mes âmes, 3 à ouvrir');
    expect(labelHoard(3, true)).toBe('Mes âmes, une ouverture en attente');
  });

  it('are opened 10 at a time at most', () => {
    expect([1, 7, 10, 12].map(openableOf)).toEqual([1, 7, 10, 10]);
    expect([1, 7].map(openText)).toEqual(['Ouvrir', 'Ouvrir 7']);
    expect([0, 1, 2].map(sealedText)).toEqual(['âme scellée', 'âme scellée', 'âmes scellées']);
  });

  it('come from victories, and the text gives the real chance', () => {
    expect(describeSealed(0)).toBe('Chaque victoire a 12\u00a0% de chances de t’en donner une.');
    expect(describeSealed(1)).toContain('Ouvre-la');
    expect(describeSealed(2)).toContain('ne change pas tes chances');
  });
});

describe('the opened souls', () => {
  it('tell who wears them, and why the last ones cannot be recycled', () => {
    expect(wearersOf(null, null)).toBe('');
    expect(wearersOf('okibi', null)).toBe('Portée par Okibi.');
    expect(wearersOf('okibi', 'sango', null)).toBe('Portée par Okibi et Sango.');
    expect(wearersOf('okibi', 'sango', 'kazan')).toBe('Portée par Okibi, Sango et Kazan. Retire-la d’abord pour la recycler.');
  });

  it.each(soulIds)('tell what recycling %s gives', (id) => {
    const gain = `+${recycledShards[souls[id].rarity]} éclats`;
    expect(recycleText(id, false)).toBe(`Recycler\u00a0: ${gain}`);
    expect(recycleText(id, true)).toBe(`Confirmer\u00a0: ${gain}`);
    expect(labelRecycling(id, true)).toBe(`Confirmer\u00a0: ${gain}, âme ${souls[id].name}`);
    expect(describeRecycling(id, 365)).toBe(`${gain}. Tu en as 365.`);
  });

  it('are counted by rarity after an opening', () => {
    expect(describeOpening(owned('ryujin', null))).toBe('1 légendaire');
    expect(describeOpening([...owned('ryujin', null), ...owned('embers', null, null), ...owned('force', null), ...owned('mist', null)])).toBe('2 communes, 2 peu communes, 1 légendaire');
  });
});

it('gives the chance of every soul', () => {
  const [common, , , , legendary] = soulShelves.map((shelf) => describeOdds(shelf).replaceAll(/\s/g, ' '));
  expect(common).toBe('Force, Vivacité, Économie, Brume, Sagesse, Gourmande, Entraide, Cadence et Croissance : 5,33 % chacune');
  expect(legendary).toBe('Ryujin, Dévoreuse et Double souffle : 1 % chacune');
});
