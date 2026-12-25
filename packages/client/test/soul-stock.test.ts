import { souls, starterIds } from '@ryujin/sim';
import type { DragonId, SoulId } from '@ryujin/sim';
import type { OwnedSoul } from '@ryujin/server/protocol';
import { describe, expect, it } from 'vitest';
import { chanceText, lackText, slotText, soulOfText, stockLines, trialLines } from '../src/ui/soul-offers.ts';
import { soulToGive, soulWornBy, stockOf } from '../src/ui/soul-stock.ts';

const plain = (text: string): string => text.replace(/\s/g, ' ');
const own = (id: number, soul: SoulId, dragon: DragonId | null = null): OwnedSoul => ({ id, soul, dragon });

const owned = [own(1, 'fury', 'shizuku'), own(2, 'force'), own(3, 'fury'), own(4, 'force', 'okibi'), own(5, 'fury'), own(6, 'spyglass', 'hibana'), own(7, 'piercing')];
const stocks = stockOf(owned);
const giveTo = (soul: SoulId, dragon: DragonId, from = stocks): number | null => soulToGive(from.get(soul)!, dragon);

describe('the stock of souls', () => {
  it('groups the souls by kind, the free ones apart from the worn ones', () => {
    expect([...stocks.keys()]).toEqual(['fury', 'force', 'spyglass', 'piercing']);
    expect(stocks.get('fury')).toEqual({ soul: 'fury', free: [3, 5], worn: [{ id: 1, dragon: 'shizuku' }] });
    expect(stocks.get('piercing')).toEqual({ soul: 'piercing', free: [7], worn: [] });
    expect(stockOf([]).size).toBe(0);
  });

  it('knows the soul of each dragon', () => {
    expect(soulWornBy(owned, 'shizuku')).toBe('fury');
    expect(soulWornBy(owned, 'kurayami')).toBeUndefined();
  });

  it('gives a free soul first, then the one of another dragon', () => {
    expect(giveTo('fury', 'okibi')).toBe(3);
    expect(giveTo('spyglass', 'okibi')).toBe(6);
  });

  it('gives nothing to a dragon that wears this soul already or that it does not suit', () => {
    expect(giveTo('fury', 'shizuku')).toBeNull();
    expect(giveTo('spyglass', 'kurayami')).toBeNull();
    expect(giveTo('piercing', 'kurogane')).toBeNull();
  });
});

describe('the souls offered to a dragon', () => {
  it('shows the owned kinds only, and how many are free', () => {
    const lines = stockLines(stocks, 'okibi');
    expect([...lines.keys()].toSorted()).toEqual(['force', 'fury', 'piercing', 'spyglass']);
    expect(lines.get('fury')).toEqual({ count: '2 libres', note: '', isFit: true, isWorn: false });
    expect(lines.get('piercing')!.count).toBe('1 libre');
    expect(lines.get('spyglass')!.count).toBe('');
  });

  it('marks the soul worn now', () => {
    expect([...stockLines(stocks, 'okibi')].filter(([, { isWorn }]) => isWorn).map(([soul]) => soul)).toEqual(['force']);
    expect(stockLines(stocks, 'hibana').get('spyglass')).toEqual({ count: '', note: '', isFit: true, isWorn: true });
  });

  it('tells which dragon gives its soul when none is free', () => {
    expect(plain(stockLines(stocks, 'okibi').get('spyglass')!.note)).toBe('Portée par Hibana : elle passera à Okibi.');
    const shared = stockOf([own(1, 'twin', 'okibi'), own(2, 'twin', 'sango'), own(3, 'twin', 'tsukikage')]);
    expect(plain(stockLines(shared, 'hibana').get('twin')!.note)).toBe('Portée par Okibi, Sango et Tsukikage : celle d’Okibi passera à Hibana.');
    expect(giveTo('twin', 'hibana', shared)).toBe(1);
  });

  it('explains the soul that does not suit the dragon, even worn by another one', () => {
    expect(stockLines(stocks, 'kurayami').get('spyglass')).toEqual({ count: '', note: 'Kurayami voit déjà toute la carte.', isFit: false, isWorn: false });
    expect(stockLines(stocks, 'kurogane').get('piercing')).toEqual({ count: '1 libre', note: 'Kurogane traverse déjà les boucliers.', isFit: false, isWorn: false });
  });

  it('never speaks of the training', () => {
    expect(stockLines(stockOf([own(1, 'wisdom')]), 'okibi').get('wisdom')!.note).toBe('');
  });
});

describe('the souls of the training', () => {
  it('offers every soul without counting them, and warns about the wisdom', () => {
    const lines = trialLines(starterIds, {});
    expect(lines.size).toBe(Object.keys(souls).length);
    expect(lines.get('force')).toEqual({ count: '', note: '', isFit: true, isWorn: false });
    expect(lines.get('wisdom')!.note).toBe('Sans effet à l’entraînement.');
  });

  it('marks a soul worn by every dragon it suits', () => {
    const worn = { okibi: 'spyglass', hibana: 'force' } as const;
    expect(trialLines(['okibi', 'kurayami'], worn).get('spyglass')).toEqual({ count: '', note: 'Kurayami voit déjà toute la carte.', isFit: true, isWorn: true });
    expect(trialLines(['okibi', 'hibana'], worn).get('spyglass')!.isWorn).toBe(false);
    expect(trialLines(['kurayami'], worn).get('spyglass')).toMatchObject({ isFit: false, isWorn: false });
  });
});

describe('the words about souls', () => {
  it('tells how to win the first soul, and where the sealed ones wait', () => {
    expect(plain(chanceText())).toBe('12 % de chances par victoire');
    expect(plain(chanceText('rain'))).toBe('12 % de chances par victoire');
    expect(plain(chanceText('spirits'))).toBe('20 % de chances pendant la Nuit des âmes');
    expect(plain(lackText(0))).toBe('Tu n’as pas encore d’âme. Gagne des cartes pour en trouver : 12 % de chances par victoire.');
    expect(plain(lackText(1))).toBe('Tu as 1 âme scellée à ouvrir dans « Mes âmes ».');
    expect(plain(lackText(12))).toBe('Tu as 12 âmes scellées à ouvrir dans « Mes âmes ».');
  });

  it('names the place of the soul of a dragon', () => {
    expect(plain(slotText('fury'))).toBe('Âme : Fureur');
    expect(slotText(undefined)).toBe('Aucune âme');
    expect(plain(soulOfText('sango', 'fury'))).toBe('Âme de Sango : Fureur');
    expect(plain(soulOfText('okibi', undefined))).toBe('Âme d’Okibi : aucune');
    expect(plain(soulOfText('hibana', 'spyglass'))).toBe('Âme de Hibana : Longue-vue');
  });
});
