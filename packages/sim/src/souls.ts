import { dragons } from './dragons.ts';
import type { DragonId, Rarity, Slow } from './dragons.ts';
import type { EnemyKind } from './enemies.ts';
import type { Fighter, Roster } from './fighters.ts';

export type SoulId = 'force' | 'vivacity' | 'economy' | 'mist' | 'wisdom' | 'piercing' | 'huntress' | 'harvest' | 'embers' | 'spyglass' | 'fury' | 'slayer' | 'twin' | 'pack' | 'ryujin';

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
  piercing: { id: 'piercing', name: 'Perçante', rarity: 'uncommon', damage: 10, piercing: 50 },
  huntress: { id: 'huntress', name: 'Chasseresse', rarity: 'uncommon', prey: { kinds: ['runner', 'glider'], damage: 50 } },
  harvest: { id: 'harvest', name: 'Moisson', rarity: 'uncommon', gleaning: 25 },
  embers: { id: 'embers', name: 'Braises', rarity: 'uncommon', embers: { share: 50, ticks: 60 } },
  spyglass: { id: 'spyglass', name: 'Longue-vue', rarity: 'rare', range: 1, damage: 12 },
  fury: { id: 'fury', name: 'Fureur', rarity: 'rare', doubling: 32 },
  slayer: { id: 'slayer', name: 'Tueuse de géants', rarity: 'rare', damage: 20, prey: { kinds: ['colossus', 'huntsman', 'apothecary', 'harpooner', 'smith', 'commodore'], damage: 50 } },
  twin: { id: 'twin', name: 'Jumelle', rarity: 'epic', repeating: 35 },
  pack: { id: 'pack', name: 'Meute', rarity: 'epic', pack: { range: 2, damage: 12 } },
  ryujin: { id: 'ryujin', name: 'Ryujin', rarity: 'legendary', fusions: 5, damage: 20 },
};

export const soulIds = Object.keys(souls) as SoulId[];

const BARE: SoulEffects = {};

export function soulOf({ souls: worn }: { souls: Roster<SoulId> }, dragon: Fighter): SoulEffects {
  const id = worn[dragon];
  return id ? souls[id] : BARE;
}

export function suits(soul: SoulId, dragon: DragonId): boolean {
  const { range, piercing } = souls[soul];
  return !(range && dragons[dragon].range === Infinity) && !(piercing && dragons[dragon].pierces);
}
