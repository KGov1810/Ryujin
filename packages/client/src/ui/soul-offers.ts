import { dragons, ODDS_UNIT, soulChanceOf, soulIds, souls, suits } from '@ryujin/sim';
import type { DragonId, EventId, SoulId, Souls } from '@ryujin/sim';
import { counted, listed } from './bestiary.ts';
import type { Stock } from './soul-stock.ts';
import { unfitText } from './soul-texts.ts';
import { formatShare } from './summon-texts.ts';

export interface SoulLine {
  count: string;
  note: string;
  isFit: boolean;
  isWorn: boolean;
}

const IDLE = 'Sans effet à l’entraînement.';

export const formatChance = (event: EventId | null = null): string => formatShare(soulChanceOf(event) / ODDS_UNIT);
export const chanceText = (event: EventId | null = null): string => `${formatChance(event)} de chances ${event === 'spirits' ? 'pendant la Nuit des âmes' : 'par victoire'}`;

export const ofDragon = (dragon: DragonId): string => `${/^[AEIOU]/.test(dragons[dragon].name) ? 'd’' : 'de\u00a0'}${dragons[dragon].name}`;

export function trialLines(team: readonly DragonId[], worn: Souls): Map<SoulId, SoulLine> {
  return new Map(soulIds.map((soul) => {
    const suited = team.filter((id) => suits(soul, id));
    const unfit = team.filter((id) => !suits(soul, id)).map((id) => unfitText(soul, id));
    return [soul, {
      count: '',
      note: [...unfit, ...(souls[soul].learning ? [IDLE] : [])].join(' '),
      isFit: suited.length > 0,
      isWorn: suited.length > 0 && suited.every((id) => worn[id] === soul),
    }];
  }));
}

export const wearersText = ({ worn }: Stock): string => `Portée par ${listed(worn.map(({ dragon }) => dragons[dragon].name))}`;

function moveText(stock: Stock, dragon: DragonId): string {
  const { free, worn } = stock;
  const [giver] = worn;
  if (free.length > 0 || !giver) return '';
  return `${wearersText(stock)}\u00a0: ${worn.length > 1 ? `celle ${ofDragon(giver.dragon)}` : 'elle'} passera à ${dragons[dragon].name}.`;
}

export function stockLines(stocks: ReadonlyMap<SoulId, Stock>, dragon: DragonId): Map<SoulId, SoulLine> {
  return new Map([...stocks].map(([soul, stock]) => {
    const { free, worn } = stock;
    const isFit = suits(soul, dragon);
    const isWorn = worn.some((wearer) => wearer.dragon === dragon);
    return [soul, {
      count: free.length > 0 ? counted(free.length, 'libre') : '',
      note: isWorn ? '' : isFit ? moveText(stock, dragon) : unfitText(soul, dragon),
      isFit,
      isWorn,
    }];
  }));
}

export function lackText(sealed: number): string {
  if (sealed === 0) return `Tu n’as pas encore d’âme. Gagne des cartes pour en trouver\u00a0: ${chanceText()}.`;
  return `Tu as ${sealed > 1 ? `${sealed}\u00a0âmes scellées` : '1\u00a0âme scellée'} à ouvrir dans «\u00a0Mes âmes\u00a0».`;
}

export const wornText = (soul: SoulId | undefined): string => (soul ? `, âme ${souls[soul].name}` : '');

export const slotText = (soul: SoulId | undefined): string => (soul ? `Âme\u00a0: ${souls[soul].name}` : 'Aucune âme');

export const soulOfText = (dragon: DragonId, soul: SoulId | undefined): string => `Âme\u00a0${ofDragon(dragon)}\u00a0: ${soul ? souls[soul].name : 'aucune'}`;
