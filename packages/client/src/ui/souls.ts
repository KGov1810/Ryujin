import { souls } from '@ryujin/sim';
import type { SoulId } from '@ryujin/sim';

export function showSoul(badge: HTMLElement, soul: SoulId | undefined): void {
  if (badge.dataset['soul'] === soul) return;
  if (!soul) {
    delete badge.dataset['soul'];
    delete badge.dataset['rarity'];
    return;
  }
  badge.dataset['soul'] = soul;
  badge.dataset['rarity'] = souls[soul].rarity;
  badge.style.setProperty('--symbol', `url("${new URL(`./souls/${soul}.svg`, document.baseURI).href}")`);
}
