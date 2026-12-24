import { dragons, dragonsOfRarity, FUSION_DAMAGE, MAX_FUSIONS, oddsOf, rarities, recycledShards } from '@ryujin/sim';
import type { DragonId, Rarity, SoulId } from '@ryujin/sim';
import type { DragonProgress } from '@ryujin/server/protocol';
import { abilityOf, counted, rarityTexts } from './bestiary.ts';
import { wornText } from './soul-offers.ts';

export interface Shelf {
  rarity: Rarity;
  name: string;
  ids: DragonId[];
}

export type Mark = 'done' | 'waiting' | 'empty';

type Copies = Pick<DragonProgress, 'fusions' | 'spares'>;

const shelfNames: Readonly<Record<Rarity, string>> = {
  common: 'Communs',
  uncommon: 'Peu communs',
  rare: 'Rares',
  epic: 'Épiques',
  legendary: 'Légendaires',
};

const damageText = (fusions: number): string => `+${fusions * FUSION_DAMAGE}\u00a0% de dégâts`;

export const shelves: readonly Shelf[] = rarities.map((rarity) => ({ rarity, name: shelfNames[rarity], ids: dragonsOfRarity(rarity) }));

export const canFuse = ({ fusions, spares }: Copies): boolean => spares > 0 && fusions < MAX_FUSIONS;

export function marksOf({ fusions, spares }: Copies): Mark[] {
  return Array.from({ length: MAX_FUSIONS }, (_, index) => (index < fusions ? 'done' : index < fusions + spares ? 'waiting' : 'empty'));
}

export function labelOf(id: DragonId, owned: DragonProgress | undefined, soul?: SoulId): string {
  const { name, rarity } = dragons[id];
  if (!owned) return `${name}, ${rarityTexts[rarity]}, pas encore obtenu`;
  const { rank, fusions, spares } = owned;
  const waiting = canFuse(owned) ? `, ${counted(spares, 'doublon')} à fusionner` : '';
  return `${name}, ${rarityTexts[rarity]}, niveau ${rank}, ${fusions} sur ${MAX_FUSIONS} fusions${waiting}${wornText(soul)}`;
}

export function fusionsText(fusions: number): string {
  const count = `${fusions} sur ${MAX_FUSIONS}`;
  return fusions === 0 ? count : `${count}\u00a0: ${damageText(fusions)}`;
}

export function sparesText(id: DragonId, { fusions, spares }: Copies): string {
  if (fusions >= MAX_FUSIONS) return `${dragons[id].name} est au maximum. Chaque nouveau doublon devient tout de suite ${recycledShards[dragons[id].rarity]} éclats.`;
  if (spares === 0) return 'Aucun doublon en attente.';
  return spares === 1 ? '1 doublon attend d’être fusionné.' : `${spares} doublons attendent d’être fusionnés.`;
}

export function nextFusion(id: DragonId, fusions: number): { damage: string; ability: string | null } | null {
  if (fusions >= MAX_FUSIONS) return null;
  const ability = abilityOf(id, fusions + 1);
  return { damage: damageText(1), ability: ability === abilityOf(id, fusions) ? null : ability };
}

export function oddsText(id: DragonId): string {
  const percent = (oddsOf(id) * 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
  return `${percent}\u00a0% de chances à chaque invocation.`;
}
