import type { DragonId } from '@ryujin/sim';
import type { WearRequest } from '@ryujin/server/protocol';
import { ServerError } from '../account.ts';
import type { Account } from '../account.ts';
import { explain } from './messages.ts';
import { lackText, stockLines } from './soul-offers.ts';
import type { SoulPicker } from './soul-picker.ts';
import { soulToGive, soulWornBy, stockOf } from './soul-stock.ts';

export class Equipment {
  private readonly account: Account;
  private readonly picker: SoulPicker;
  private busy = false;

  constructor(account: Account, picker: SoulPicker) {
    this.account = account;
    this.picker = picker;
  }

  open(dragon: DragonId, opener: HTMLElement, fail: (message: string) => void): void {
    const { player } = this.account;
    if (!player || this.busy) return;
    const stocks = stockOf(player.souls);
    this.picker.open({
      receivers: [dragon],
      invitation: stocks.size > 0 ? 'Choisis son âme\u00a0: en changer est gratuit.' : lackText(player.sealed),
      lines: stockLines(stocks, dragon),
      isBare: !soulWornBy(player.souls, dragon),
      give: (kind) => {
        const soul = kind && soulToGive(stocks.get(kind)!, dragon);
        if (!kind || soul !== null) void this.wear({ dragon, soul }, opener, fail);
      },
    });
  }

  private async wear(request: WearRequest, opener: HTMLElement, fail: (message: string) => void): Promise<void> {
    this.busy = true;
    opener.setAttribute('aria-busy', 'true');
    try {
      await this.account.wearSoul(request);
    } catch (error) {
      if (error instanceof ServerError && error.code !== 'offline') await this.account.load();
      fail(explain(error));
    }
    opener.removeAttribute('aria-busy');
    this.busy = false;
  }
}
