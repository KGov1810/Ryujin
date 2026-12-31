import { dragons, FUSION_DAMAGE, rarities, souls, soulsOfRarity } from '@ryujin/sim';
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

export const soulShelves: readonly SoulShelf[] = rarities.map((rarity) => ({ rarity, name: shelfNames[rarity], ids: soulsOfRarity(rarity) }));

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
  glutton: ({ damage, toll }) => `Ses attaques et son pouvoir font ${damage}\u00a0% de dégâts en plus, mais il coûte ${toll}\u00a0% d’énergie de plus à poser.`,
  kinship: ({ kinship }) => `Les dragons posés à ${joined(cellsText(kinship!.range))} ou moins de lui font ${kinship!.gift}\u00a0% de dégâts en plus.`,
  cadence: ({ refresh }) => `Son pouvoir se recharge ${refresh}\u00a0% plus vite.`,
  growth: ({ thriving }) => `Il fait ${thriving!.damage}\u00a0% de dégâts en plus par ennemi vaincu à sa portée, jusqu’à ${thriving!.limit}\u00a0%\u00a0; tout repart de zéro si tu le retires.`,
  reckless: ({ damage, range }) => `Ses attaques et son pouvoir font ${damage}\u00a0% de dégâts en plus, mais sa portée perd ${joined(cellsText(-range!))}.`,
  ponderous: ({ damage, pace }) => `Ses attaques et son pouvoir font ${damage}\u00a0% de dégâts en plus, mais il attaque ${-pace!}\u00a0% moins vite.`,
  banner: ({ banner }) => `Les dragons posés à ${joined(cellsText(banner!.range))} ou moins de lui attaquent ${banner!.gift}\u00a0% plus vite.`,
  resonance: ({ resonance }) => `Son pouvoir est ${resonance}\u00a0% plus fort, ou dure plus longtemps s’il ne blesse pas.`,
  hermit: ({ solitude }) => `Ses attaques et son pouvoir font ${solitude!.damage}\u00a0% de dégâts en plus si aucun dragon n’est posé à ${joined(cellsText(solitude!.range))} ou moins de lui.`,
  grudge: ({ grudge }) => `Il fait ${grudge!.damage}\u00a0% de dégâts en plus par vie perdue par le sanctuaire, jusqu’à ${grudge!.limit}\u00a0%.`,
  hourglass: ({ discount, rewinding }) => `Son pouvoir coûte ${discount}\u00a0% d’énergie en moins, et chaque ennemi vaincu à sa portée avance sa recharge de ${joined(secondsText(rewinding!))}.`,
  demon: ({ damage }) => `Ses attaques font ${damage}\u00a0% de dégâts en plus, mais son pouvoir est scellé.`,
  beacon: ({ beacon, kinship }) => `Les dragons posés à ${joined(cellsText(beacon!.range))} ou moins de lui gagnent ${joined(cellsText(beacon!.gift))} de portée et font ${kinship!.gift}\u00a0% de dégâts en plus.`,
  devourer: ({ thriving }) => `Il fait ${String(thriving!.damage).replace('.', ',')}\u00a0% de dégâts en plus par ennemi vaincu à sa portée, sans limite\u00a0; tout repart de zéro si tu le retires.`,
  encore: ({ damage, encore }) => `Ses attaques et son pouvoir font ${damage}\u00a0% de dégâts en plus, et son pouvoir se répète gratuitement ${joined(secondsText(encore!))} plus tard, ou dure 2\u00a0fois plus longtemps s’il ne blesse pas.`,
};

export const effectOf = (soul: SoulId): string => effects[soul](souls[soul]);

function unfitReason(soul: SoulId, dragon: DragonId): string {
  if (!souls[soul].range) return 'traverse déjà les boucliers';
  return dragons[dragon].range === Infinity ? 'voit déjà toute la carte' : 'n’a qu’une case de portée';
}

export const unfitText = (soul: SoulId, dragon: DragonId): string => `${dragons[dragon].name} ${unfitReason(soul, dragon)}.`;
