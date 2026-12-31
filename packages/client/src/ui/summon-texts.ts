import { dragons, rarities, SUMMON_PRICE } from '@ryujin/sim';
import type { DragonId, Rarity } from '@ryujin/sim';
import type { Chronicle, Draw } from '@ryujin/server/protocol';

export interface Climb {
  light: number;
  burst: number;
  end: number;
}

export interface Day {
  name: string;
  draws: Draw[];
}

export const climbs: Readonly<Record<Rarity, Climb>> = {
  common: { light: 2000, burst: 4000, end: 5350 },
  uncommon: { light: 3000, burst: 5000, end: 6350 },
  rare: { light: 4000, burst: 6000, end: 7600 },
  epic: { light: 5500, burst: 7500, end: 9400 },
  legendary: { light: 7000, burst: 9000, end: 11_250 },
};

const MAX_DAYS = 5;

const plural = (count: number, one: string, many: string): string => `${formatCount(count)} ${count > 1 ? many : one}`;

export const lightsOf = (rarity: Rarity): Rarity[] => rarities.slice(0, rarities.indexOf(rarity) + 1);

export const formatCount = (count: number): string => count.toLocaleString('fr-FR');

export const formatShare = (share: number, digits = 2): string => share.toLocaleString('fr-FR', { style: 'percent', maximumFractionDigits: digits });

export const describeShards = (shards: number): string => plural(shards, 'éclat', 'éclats');

export const priceOf = (count: number): number => count * SUMMON_PRICE;

export const missingShards = (shards: number, count: number): number => Math.max(0, priceOf(count) - shards);

export function describePurse(shards: number): string {
  const [one, ten] = [missingShards(shards, 1), missingShards(shards, 10)];
  if (one > 0) return `Encore ${describeShards(one)} et tu pourras invoquer un dragon. Chaque carte gagnée t’en rapporte.`;
  if (ten > 0) return `Encore ${describeShards(ten)} pour en invoquer 10 d’un coup.`;
  return 'Invoquer 10 dragons d’un coup ne change ni le prix ni tes chances.';
}

export function describeFate({ fate, shards }: Draw): string {
  if (fate === 'new') return 'Nouveau dragon\u00a0!';
  if (fate === 'spare') return 'Doublon\u00a0: gardé pour ses fusions';
  return `Doublon en trop\u00a0: +${describeShards(shards)}`;
}

export function labelFate({ fate, shards }: Draw): string {
  if (fate === 'new') return 'Nouveau';
  return fate === 'spare' ? 'Doublon' : `+${describeShards(shards)}`;
}

export function describeHaul(draws: Draw[]): string {
  const count = (fate: Draw['fate']): number => draws.filter((draw) => draw.fate === fate).length;
  const returned = draws.reduce((sum, { shards }) => sum + shards, 0);
  const parts = [
    count('new') > 0 ? plural(count('new'), 'nouveau', 'nouveaux') : '',
    count('spare') > 0 ? plural(count('spare'), 'doublon', 'doublons') : '',
    returned > 0 ? `+${describeShards(returned)}` : '',
  ];
  return parts.filter(Boolean).join(', ');
}

export const shareOf = ({ total, byRarity }: Chronicle, rarity: Rarity): number => (total > 0 ? byRarity[rarity] / total : 0);

export const describeTotal = (total: number): string => plural(total, 'dragon invoqué', 'dragons invoqués');

export const describeDay = ({ draws }: Day): string => plural(draws.length, 'dragon', 'dragons');

function nameDay(at: number, now: number): string {
  const day = new Date(at);
  const today = new Date(now);
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (day.toDateString() === today.toDateString()) return 'Aujourd’hui';
  if (day.toDateString() === yesterday.toDateString()) return 'Hier';
  return day.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', ...(day.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' }) });
}

export function foldDays(days: readonly Day[]): Day[] {
  if (days.length <= MAX_DAYS) return [...days];
  const recent = days.slice(0, MAX_DAYS - 1);
  return [...recent, { name: 'Avant', draws: days.slice(MAX_DAYS - 1).flatMap(({ draws }) => draws) }];
}

export function groupByDragon(draws: readonly Draw[]): Draw[][] {
  const groups = new Map<DragonId, Draw[]>();
  for (const draw of draws) {
    const group = groups.get(draw.dragon);
    if (group) group.push(draw);
    else groups.set(draw.dragon, [draw]);
  }
  const worth = (group: Draw[]): number => rarities.indexOf(dragons[group[0]!.dragon].rarity);
  return [...groups.values()].sort((a, b) => worth(b) - worth(a));
}

export function groupByDay(draws: Draw[], now: number): Day[] {
  const days: Day[] = [];
  for (const draw of [...draws].sort((a, b) => b.at - a.at)) {
    const name = nameDay(draw.at, now);
    if (days.at(-1)?.name !== name) days.push({ name, draws: [] });
    days.at(-1)!.draws.push(draw);
  }
  return days;
}
