import { dragons, ODDS_UNIT, prizeIds, prizes, SPINS_PER_SOUL, spinsBeforeSoul } from '@ryujin/sim';
import type { PrizeId } from '@ryujin/sim';
import type { Spin, Wheel } from '@ryujin/server/protocol';
import { describeFate, describeShards, formatCount, formatShare } from './summon-texts.ts';

export interface News {
  title: string;
  detail: string;
}

export const READY: News = { title: 'Ton tour du jour t’attend', detail: 'Un tour gratuit par jour, jusqu’à minuit.' };
export const TURNING: News = { title: 'La roue tourne…', detail: '' };
export const COME_BACK = 'Prochain tour à minuit.';

export function prizeName(prize: PrizeId): string {
  if (prize === 'soul') return 'Âme scellée';
  if (prize === 'summon') return 'Invocation gratuite';
  if (prize === 'experience') return 'Expérience pour toi et ton équipe';
  return describeShards(prizes[prize].shards);
}

function titleOf({ prize, shards, experience }: Spin): string {
  if (experience > 0) return `${formatCount(experience)} d’expérience`;
  return shards > 0 ? describeShards(shards) : prizeName(prize);
}

function detailOf({ prize, shards, draws }: Spin, isFresh: boolean): string {
  const [draw] = draws;
  if (prize === 'experience') return shards > 0 ? 'Ton équipe est au niveau maximum : des éclats remplacent l’expérience.' : 'Elle va à toi et à chaque dragon de ton équipe.';
  if (prize === 'soul') return 'Elle t’attend dans « Mes âmes ».';
  if (draw) return isFresh ? 'Un dragon répond à ton appel.' : `${dragons[draw.dragon].name}. ${describeFate(draw)}${draw.fate === 'new' ? '' : '.'}`;
  return 'Ils sont déjà dans ta réserve.';
}

export function describeSpin(spin: Spin, spins: number, isFresh: boolean): News {
  const gift = spin.isSoulGifted ? `Cadeau du ${formatCount(spins)}e tour : une âme scellée en plus.` : '';
  return {
    title: isFresh ? `${titleOf(spin)} !` : `Aujourd’hui : ${titleOf(spin)}`,
    detail: [detailOf(spin, isFresh), gift, isFresh ? '' : COME_BACK].filter(Boolean).join(' '),
  };
}

export const giftsShown = ({ spins, spin }: Wheel): number => (spin?.isSoulGifted ? SPINS_PER_SOUL : spins % SPINS_PER_SOUL);

export function describeGift(wheel: Wheel): string {
  const left = spinsBeforeSoul(wheel.spins);
  if (wheel.spin?.isSoulGifted) return 'Âme offerte aujourd’hui !';
  return left === 1 ? 'Âme offerte au prochain tour.' : `Âme offerte dans ${left} tours.`;
}

export type Next = 'home' | 'soul' | 'dragon';

export function nextAfter({ prize, isSoulGifted, draws }: Spin): Next {
  if (draws.length > 0) return 'dragon';
  return prize === 'soul' || isSoulGifted ? 'soul' : 'home';
}

export const nextTexts: Readonly<Record<Next, string>> = { home: 'Continuer', soul: 'Ouvrir l’âme', dragon: 'Voir le dragon' };

export const chances = prizeIds.map((prize) => ({ prize, name: prizeName(prize), share: formatShare(prizes[prize].odds / ODDS_UNIT) }));

export const labelWheel = ({ spin }: Wheel): string => (spin ? 'Roue du jour, déjà tournée' : 'Roue du jour, un tour t’attend');
