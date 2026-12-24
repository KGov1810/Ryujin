import { dragons, FUSION_DAMAGE, rarities, soulIds, souls } from '@ryujin/sim';
import type { DragonId, Rarity, SoulDefinition, SoulId } from '@ryujin/sim';
import { cellsText, counted, secondsText } from './bestiary.ts';

export interface SoulShelf {
  rarity: Rarity;
  name: string;
  ids: SoulId[];
}

const shelfNames: Readonly<Record<Rarity, string>> = {
  common: 'Communes',
  uncommon: 'Peu communes',
  rare: 'Rares',
  epic: 'Épiques',
  legendary: 'Légendaires',
};

export const soulShelves: readonly SoulShelf[] = rarities.map((rarity) => ({ rarity, name: shelfNames[rarity], ids: soulIds.filter((id) => souls[id].rarity === rarity) }));

const joined = (amount: string): string => amount.replace(' ', '\u00a0');

const effects: Readonly<Record<SoulId, (soul: SoulDefinition) => string>> = {
  force: ({ damage }) => `Ses attaques et son pouvoir font ${damage}\u00a0% de dégâts en plus.`,
  vivacity: ({ pace }) => `Il attaque ${pace}\u00a0% plus vite.`,
  economy: ({ discount }) => `Son pouvoir coûte ${discount}\u00a0% d’énergie en moins.`,
  mist: ({ slow }) => `Ses attaques ralentissent les ennemis de ${slow!.percent}\u00a0% pendant ${joined(secondsText(slow!.ticks))}.`,
  wisdom: ({ learning }) => `Il gagne ${learning}\u00a0% d’expérience en plus.`,
  piercing: ({ damage, piercing }) => `Ses attaques et son pouvoir font ${damage}\u00a0% de dégâts en plus, et ignorent ${piercing}\u00a0% de la protection des porte-boucliers.`,
  huntress: ({ prey }) => `Ses attaques et son pouvoir font ${prey!.damage}\u00a0% de dégâts en plus aux coureurs et aux planeurs.`,
  harvest: ({ gleaning }) => `Chaque ennemi vaincu à sa portée a ${gleaning}\u00a0% de chances de donner 1\u00a0énergie de plus, s’il en donnait déjà.`,
  embers: ({ embers }) => `Ses attaques brûlent les ennemis ${joined(secondsText(embers!.ticks))}, pour ${embers!.share}\u00a0% de dégâts en plus\u00a0; une nouvelle brûlure remplace la précédente.`,
  spyglass: ({ range, damage }) => `Sa portée gagne ${joined(cellsText(range!))}, et il fait ${damage}\u00a0% de dégâts en plus.`,
  fury: ({ doubling }) => `Ses attaques ont ${doubling}\u00a0% de chances de faire 2\u00a0fois plus de dégâts.`,
  slayer: ({ damage, prey }) => `Ses attaques et son pouvoir font ${damage}\u00a0% de dégâts en plus, et encore ${prey!.damage}\u00a0% de plus aux colosses et au boss.`,
  twin: ({ repeating }) => `Ses attaques ont ${repeating}\u00a0% de chances de partir 2\u00a0fois.`,
  pack: ({ pack }) => `Ses attaques et son pouvoir font ${pack!.damage}\u00a0% de dégâts en plus par dragon posé à ${joined(cellsText(pack!.range))} ou moins de lui.`,
  ryujin: ({ fusions, damage }) => `Il gagne ${joined(counted(fusions!, 'fusion'))}, soit ${fusions! * FUSION_DAMAGE}\u00a0% de dégâts en plus et une capacité renforcée, puis fait encore ${damage}\u00a0% de dégâts en plus.`,
};

export const effectOf = (soul: SoulId): string => effects[soul](souls[soul]);

export const unfitText = (soul: SoulId, dragon: DragonId): string => `${dragons[dragon].name} ${souls[soul].range ? 'voit déjà toute la carte' : 'traverse déjà les boucliers'}.`;
