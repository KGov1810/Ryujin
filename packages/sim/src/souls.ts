import { dragons } from './dragons.ts';
import type { DragonId, Rarity, Slow } from './dragons.ts';
import type { EnemyKind } from './enemies.ts';
import type { Fighter, Roster } from './fighters.ts';

export type SoulId = 'force' | 'vivacity' | 'economy' | 'mist' | 'wisdom' | 'piercing' | 'huntress' | 'harvest' | 'embers' | 'spyglass' | 'fury' | 'slayer' | 'twin' | 'pack' | 'ryujin' | 'glutton' | 'kinship' | 'cadence' | 'growth' | 'reckless' | 'ponderous' | 'banner' | 'resonance' | 'hermit' | 'grudge' | 'hourglass' | 'demon' | 'beacon' | 'devourer' | 'encore';

export interface Aid {
  range: number;
  gift: number;
}

export interface SoulEffects {
  damage?: number;
  pack?: { range: number; damage: number };
  prey?: { kinds: readonly EnemyKind[]; damage: number };
  piercing?: number;
  pace?: number;
  range?: number;
  discount?: number;
  slow?: Slow;
  embers?: { share: number; ticks: number };
  doubling?: number;
  repeating?: number;
  gleaning?: number;
  learning?: number;
  fusions?: number;
  toll?: number;
  kinship?: Aid;
  banner?: Aid;
  beacon?: Aid;
  refresh?: number;
  thriving?: { damage: number; limit: number };
  resonance?: number;
  solitude?: { range: number; damage: number };
  grudge?: { damage: number; limit: number };
  rewinding?: number;
  sealed?: true;
  encore?: number;
}

export interface SoulDefinition extends SoulEffects {
  id: SoulId;
  name: string;
  rarity: Rarity;
}

export type Souls = Partial<Record<DragonId, SoulId>>;

export const souls: Readonly<Record<SoulId, SoulDefinition>> = {
  force: { id: 'force', name: 'Force', rarity: 'common', damage: 8 },
  vivacity: { id: 'vivacity', name: 'Vivacité', rarity: 'common', pace: 8 },
  economy: { id: 'economy', name: 'Économie', rarity: 'common', discount: 15 },
  mist: { id: 'mist', name: 'Brume', rarity: 'common', slow: { percent: 20, ticks: 40 } },
  wisdom: { id: 'wisdom', name: 'Sagesse', rarity: 'common', learning: 50 },
  glutton: { id: 'glutton', name: 'Gourmande', rarity: 'common', damage: 12, toll: 20 },
  kinship: { id: 'kinship', name: 'Entraide', rarity: 'common', kinship: { range: 1, gift: 6 } },
  cadence: { id: 'cadence', name: 'Cadence', rarity: 'common', refresh: 30 },
  growth: { id: 'growth', name: 'Croissance', rarity: 'common', thriving: { damage: 1, limit: 10 } },
  piercing: { id: 'piercing', name: 'Perçante', rarity: 'uncommon', damage: 10, piercing: 50 },
  huntress: { id: 'huntress', name: 'Chasseresse', rarity: 'uncommon', prey: { kinds: ['runner', 'glider'], damage: 50 } },
  harvest: { id: 'harvest', name: 'Moisson', rarity: 'uncommon', gleaning: 25 },
  embers: { id: 'embers', name: 'Braises', rarity: 'uncommon', embers: { share: 50, ticks: 60 } },
  reckless: { id: 'reckless', name: 'Téméraire', rarity: 'uncommon', damage: 35, range: -1 },
  ponderous: { id: 'ponderous', name: 'Pesante', rarity: 'uncommon', damage: 45, pace: -20 },
  banner: { id: 'banner', name: 'Étendard', rarity: 'uncommon', banner: { range: 1, gift: 12 } },
  resonance: { id: 'resonance', name: 'Résonance', rarity: 'uncommon', resonance: 40 },
  spyglass: { id: 'spyglass', name: 'Longue-vue', rarity: 'rare', range: 1, damage: 12 },
  fury: { id: 'fury', name: 'Fureur', rarity: 'rare', doubling: 32 },
  slayer: { id: 'slayer', name: 'Tueuse de géants', rarity: 'rare', damage: 20, prey: { kinds: ['colossus', 'huntsman', 'apothecary', 'harpooner', 'smith', 'commodore'], damage: 50 } },
  hermit: { id: 'hermit', name: 'Solitaire', rarity: 'rare', solitude: { range: 2, damage: 40 } },
  grudge: { id: 'grudge', name: 'Rancune', rarity: 'rare', grudge: { damage: 5, limit: 60 } },
  hourglass: { id: 'hourglass', name: 'Sablier', rarity: 'rare', discount: 25, rewinding: 20 },
  twin: { id: 'twin', name: 'Jumelle', rarity: 'epic', repeating: 35 },
  pack: { id: 'pack', name: 'Meute', rarity: 'epic', pack: { range: 2, damage: 12 } },
  demon: { id: 'demon', name: 'Démon', rarity: 'epic', damage: 80, sealed: true },
  beacon: { id: 'beacon', name: 'Phare', rarity: 'epic', beacon: { range: 2, gift: 1 }, kinship: { range: 2, gift: 10 } },
  ryujin: { id: 'ryujin', name: 'Ryujin', rarity: 'legendary', fusions: 5, damage: 20 },
  devourer: { id: 'devourer', name: 'Dévoreuse', rarity: 'legendary', thriving: { damage: 0.75, limit: Infinity } },
  encore: { id: 'encore', name: 'Double souffle', rarity: 'legendary', damage: 30, encore: 40 },
};

export const soulIds = Object.keys(souls) as SoulId[];

const BARE: SoulEffects = {};

export function soulOf({ souls: worn }: { souls: Roster<SoulId> }, dragon: Fighter): SoulEffects {
  const id = worn[dragon];
  return id ? souls[id] : BARE;
}

export function suits(soul: SoulId, dragon: DragonId): boolean {
  const { range = 0, piercing } = souls[soul];
  const { range: reach, pierces } = dragons[dragon];
  return !(range !== 0 && reach === Infinity) && !(range < 0 && reach === 1) && !(piercing && pierces);
}
