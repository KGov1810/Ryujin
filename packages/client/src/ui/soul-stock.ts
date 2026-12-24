import { suits } from '@ryujin/sim';
import type { DragonId, SoulId } from '@ryujin/sim';
import type { OwnedSoul } from '@ryujin/server/protocol';

export interface Stock {
  soul: SoulId;
  free: number[];
  worn: { id: number; dragon: DragonId }[];
}

export function stockOf(owned: readonly OwnedSoul[]): Map<SoulId, Stock> {
  const stocks = new Map<SoulId, Stock>();
  for (const { id, soul, dragon } of owned) {
    const stock = stocks.get(soul) ?? { soul, free: [], worn: [] };
    if (dragon) stock.worn.push({ id, dragon });
    else stock.free.push(id);
    stocks.set(soul, stock);
  }
  return stocks;
}

export const soulWornBy = (owned: readonly OwnedSoul[], dragon: DragonId): SoulId | undefined => owned.find((soul) => soul.dragon === dragon)?.soul;

export function soulToGive({ soul, free, worn }: Stock, dragon: DragonId): number | null {
  if (!suits(soul, dragon) || worn.some((wearer) => wearer.dragon === dragon)) return null;
  return free[0] ?? worn[0]?.id ?? null;
}
