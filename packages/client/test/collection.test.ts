import { dragonIds, dragons, rarities } from '@ryujin/sim';
import { beforeEach, expect, it, vi } from 'vitest';
import { abilityOf } from '../src/ui/bestiary.ts';
import { canFuse, fusionsText, labelOf, marksOf, nextFusion, oddsText, shelves, sparesText } from '../src/ui/collection-texts.ts';

vi.mock('../src/ui/bestiary.ts', async (load) => ({ ...(await load<typeof import('../src/ui/bestiary.ts')>()), abilityOf: vi.fn() }));

const owned = (fusions: number, spares: number) => ({ id: 'okibi' as const, rank: 12, experience: 0, fusions, spares });

beforeEach(() => {
  vi.mocked(abilityOf).mockReset().mockReturnValue('Souffle un cône de feu.');
});

it('puts every dragon once on its shelf, from common to legendary', () => {
  expect(shelves.map(({ rarity }) => rarity)).toEqual(rarities);
  expect(shelves.flatMap(({ ids }) => ids).toSorted()).toEqual(dragonIds.toSorted());
  for (const { rarity, ids } of shelves) expect(ids.every((id) => dragons[id].rarity === rarity)).toBe(true);
});

it('fills one mark per fusion, then outlines the waiting duplicates', () => {
  expect(marksOf({ fusions: 0, spares: 0 })).toEqual(['empty', 'empty', 'empty', 'empty', 'empty']);
  expect(marksOf({ fusions: 2, spares: 1 })).toEqual(['done', 'done', 'waiting', 'empty', 'empty']);
  expect(marksOf({ fusions: 5, spares: 3 })).toEqual(['done', 'done', 'done', 'done', 'done']);
});

it('fuses only with a duplicate and below five fusions', () => {
  expect(canFuse({ fusions: 0, spares: 0 })).toBe(false);
  expect(canFuse({ fusions: 4, spares: 1 })).toBe(true);
  expect(canFuse({ fusions: 5, spares: 1 })).toBe(false);
});

it('describes a tile to a screen reader', () => {
  expect(labelOf('kurayami', undefined)).toBe('Kurayami, légendaire, pas encore obtenu');
  expect(labelOf('okibi', owned(1, 0))).toBe('Okibi, commun, niveau 12, 1 sur 5 fusions');
  expect(labelOf('okibi', owned(3, 2))).toBe('Okibi, commun, niveau 12, 3 sur 5 fusions, 2 doublons à fusionner');
  expect(labelOf('okibi', owned(5, 1))).toBe('Okibi, commun, niveau 12, 5 sur 5 fusions');
});

it('adds up the damage of the fusions', () => {
  expect(fusionsText(0)).toBe('0 sur 5');
  expect(fusionsText(1)).toBe('1 sur 5\u00a0: +10\u00a0% de dégâts');
  expect(fusionsText(5)).toBe('5 sur 5\u00a0: +50\u00a0% de dégâts');
});

it('tells what happens to the duplicates', () => {
  expect(sparesText('okibi', owned(0, 0))).toBe('Aucun doublon en attente.');
  expect(sparesText('okibi', owned(0, 1))).toBe('1 doublon attend d’être fusionné.');
  expect(sparesText('okibi', owned(0, 2))).toBe('2 doublons attendent d’être fusionnés.');
  expect(sparesText('okibi', owned(5, 0))).toBe('Okibi est au maximum. Chaque nouveau doublon devient tout de suite 10 éclats.');
  expect(sparesText('kurayami', owned(5, 0))).toContain('100 éclats');
});

it('announces the ability of the next fusion only when it changes', () => {
  expect(nextFusion('okibi', 2)).toEqual({ damage: '+10\u00a0% de dégâts', ability: null });
  vi.mocked(abilityOf).mockImplementation((_dragon, fusions) => `Arrête ${2 + Math.trunc(fusions! / 2)} ennemis.`);
  expect(nextFusion('ishigaki', 2)).toEqual({ damage: '+10\u00a0% de dégâts', ability: null });
  expect(nextFusion('ishigaki', 3)).toEqual({ damage: '+10\u00a0% de dégâts', ability: 'Arrête 4 ennemis.' });
  expect(nextFusion('ishigaki', 5)).toBeNull();
});

it('writes the odds of one dragon the French way', () => {
  expect(oddsText('okibi')).toBe('8,33\u00a0% de chances à chaque invocation.');
  expect(oddsText('tsurara')).toBe('5,6\u00a0% de chances à chaque invocation.');
  expect(oddsText('kurayami')).toBe('0,75\u00a0% de chances à chaque invocation.');
});
