import { rarities, SUMMON_PRICE } from '@ryujin/sim';
import type { Rarity } from '@ryujin/sim';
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
  common: { light: 800, burst: 1900, end: 3000 },
  uncommon: { light: 1600, burst: 2750, end: 4000 },
  rare: { light: 2450, burst: 3650, end: 5000 },
  epic: { light: 3350, burst: 4550, end: 6000 },
  legendary: { light: 4250, burst: 5400, end: 7000 },
};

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
  if (fate === 'spare') return 'Doublon\u00a0: à fusionner dans ta collection';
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

function nameDay(at: number, now: number): string {
  const day = new Date(at);
  const today = new Date(now);
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (day.toDateString() === today.toDateString()) return 'Aujourd’hui';
  if (day.toDateString() === yesterday.toDateString()) return 'Hier';
  return day.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', ...(day.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' }) });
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
