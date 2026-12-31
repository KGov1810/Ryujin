import { MAX_OPENINGS, rarities, recycledShards, soulOddsOf, souls } from '@ryujin/sim';
import type { Rarity, SoulId } from '@ryujin/sim';
import type { OwnedSoul } from '@ryujin/server/protocol';
import { counted, listed } from './bestiary.ts';
import { formatChance, wearersText } from './soul-offers.ts';
import type { Stock } from './soul-stock.ts';
import type { SoulShelf } from './soul-texts.ts';
import { describeShards, formatCount, formatShare } from './summon-texts.ts';

export const soulRarities: Readonly<Record<Rarity, string>> = {
  common: 'commune',
  uncommon: 'peu commune',
  rare: 'rare',
  epic: 'épique',
  legendary: 'légendaire',
};

export const openableOf = (sealed: number): number => Math.min(sealed, MAX_OPENINGS);

export const openText = (count: number): string => (count > 1 ? `Ouvrir ${count}` : 'Ouvrir');

export const sealedText = (sealed: number): string => (sealed > 1 ? 'âmes scellées' : 'âme scellée');

export function labelHoard(sealed: number, isKept: boolean): string {
  if (isKept) return 'Mes âmes, une ouverture en attente';
  return sealed > 0 ? `Mes âmes, ${sealed} à ouvrir` : 'Mes âmes';
}

export function describeSealed(sealed: number): string {
  if (sealed === 0) return `Chaque victoire a ${formatChance()} de chances de t’en donner une.`;
  return sealed === 1 ? 'Ouvre-la pour découvrir son pouvoir.' : 'En ouvrir plusieurs d’un coup ne change pas tes chances.';
}

export const labelLot = (soul: SoulId, count: number): string => `Âme ${souls[soul].name}, ${soulRarities[souls[soul].rarity]}, ${count}`;

export function describeWearers(stock: Stock): string {
  if (stock.worn.length === 0) return '';
  const wearers = `${wearersText(stock)}.`;
  return stock.free.length > 0 ? wearers : `${wearers} Retire-la d’abord pour la recycler.`;
}

const gainOf = (soul: SoulId): string => `+${describeShards(recycledShards[souls[soul].rarity])}`;

export const recycleText = (soul: SoulId, isArmed: boolean): string => `${isArmed ? 'Confirmer' : 'Recycler'}\u00a0: ${gainOf(soul)}`;

export const labelRecycling = (soul: SoulId, isArmed: boolean): string => `${recycleText(soul, isArmed)}, âme ${souls[soul].name}`;

export const describeRecycling = (soul: SoulId, shards: number): string => `${gainOf(soul)}. Tu en as ${formatCount(shards)}.`;

export function describeOdds({ ids }: SoulShelf): string {
  return `${listed(ids.map((id) => souls[id].name))}\u00a0: ${formatShare(soulOddsOf(ids[0]!))}${ids.length > 1 ? ' chacune' : ''}`;
}

export function describeOpening(opened: readonly OwnedSoul[]): string {
  const counts = rarities.map((rarity) => ({ rarity, count: opened.filter(({ soul }) => souls[soul].rarity === rarity).length }));
  return counts.filter(({ count }) => count > 0).map(({ rarity, count }) => counted(count, soulRarities[rarity])).join(', ');
}
