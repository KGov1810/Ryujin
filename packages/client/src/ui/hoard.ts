import { ODDS_UNIT, soulOdds, souls } from '@ryujin/sim';
import type { SoulId } from '@ryujin/sim';
import type { OpenRequest, Player } from '@ryujin/server/protocol';
import { ServerError } from '../account.ts';
import type { Account } from '../account.ts';
import { createButton, element, setLabel, setText, typeset } from './dom.ts';
import { describeOdds, describeRecycling, describeSealed, describeWearers, labelHoard, labelRecycling, openableOf, openText, recycleText, sealedText } from './hoard-texts.ts';
import { explain } from './messages.ts';
import { CONFIRMATION_DELAY } from './profile.ts';
import { Rite } from './rite.ts';
import { SoulCeremony } from './soul-ceremony.ts';
import { stockOf } from './soul-stock.ts';
import type { Stock } from './soul-stock.ts';
import { effectOf, soulShelves } from './soul-texts.ts';
import type { SoulShelf } from './soul-texts.ts';
import { showSoul } from './souls.ts';
import { describeShards, formatCount, formatShare } from './summon-texts.ts';
import { create } from './summon-tiles.ts';

const CALLING = 'Le sceau se fissure…';
const KEPT = 'Ton ouverture est gardée.';
const WAITING = `Pas de réseau. ${KEPT} Elle reprendra dès que la connexion revient.`;
const AWAY = 'Le serveur ne répond pas. Tes âmes t’attendent.';

class Lot {
  readonly row = create('li', 'lot');
  readonly button: HTMLButtonElement;
  readonly soul: SoulId;
  free: number[] = [];
  private readonly count: HTMLElement;
  private readonly wearers: HTMLElement;

  constructor(soul: SoulId, choose: (lot: Lot) => void) {
    this.soul = soul;
    this.row.innerHTML = `<i class="soul-badge"></i><h5>${souls[soul].name}</h5><b></b><p>${typeset(effectOf(soul))}</p><small></small>`;
    showSoul(this.row.querySelector('i')!, soul);
    this.count = this.row.querySelector('b')!;
    this.wearers = this.row.querySelector('small')!;
    this.button = createButton('option', () => choose(this));
    this.row.append(this.button);
    this.arm(false);
  }

  show(stock: Stock | undefined): void {
    this.free = stock?.free ?? [];
    this.row.hidden = !stock;
    this.button.hidden = this.free.length === 0;
    if (!stock) return;
    setText(this.count, `×${formatCount(stock.free.length + stock.worn.length)}`);
    setText(this.wearers, describeWearers(stock));
  }

  arm(isArmed: boolean): void {
    this.button.classList.toggle('is-armed', isArmed);
    setText(this.button, recycleText(this.soul, isArmed));
    setLabel(this.button, labelRecycling(this.soul, isArmed));
  }
}

function createOdds(shelf: SoulShelf): HTMLElement {
  const row = create('li');
  row.dataset['rarity'] = shelf.rarity;
  row.append(create('b', '', shelf.name), create('b', '', formatShare(soulOdds[shelf.rarity] / ODDS_UNIT)), create('p', '', describeOdds(shelf)));
  return row;
}

export class Hoard extends Rite {
  protected readonly ceremony = new SoulCeremony();
  private readonly nest = element('nest');
  private readonly one = element<HTMLButtonElement>('hoard-one');
  private readonly many = element<HTMLButtonElement>('hoard-many');
  private readonly title = element('hoard-title');
  private readonly gain = element('hoard-gain');
  private readonly error = element('hoard-error');
  private readonly lots: Lot[] = [];
  private readonly shelves = new Map<HTMLElement, SoulShelf>();
  private armed: Lot | null = null;
  private confirmation = 0;
  private readonly settled: () => void;

  constructor(account: Account, settled: () => void) {
    super(account, 'hoard', { calling: CALLING, kept: KEPT, waiting: WAITING, away: AWAY });
    this.settled = settled;
    this.one.addEventListener('click', () => void this.openSouls(1));
    this.many.addEventListener('click', () => void this.openSouls(openableOf(account.player!.sealed)));
    for (const shelf of soulShelves) this.shelves.set(this.createShelf(shelf), shelf);
    element('hoard-shelves').append(...this.shelves.keys());
    element('hoard-odds').append(...soulShelves.map(createOdds));
  }

  protected get pending(): OpenRequest | null {
    return this.account.pendingOpening;
  }

  override open(): void {
    this.disarm();
    this.report('', '');
    super.open();
  }

  update(): void {
    if (this.busy) return;
    this.show();
    const { pending } = this;
    if (pending && !this.panel.hidden) void this.send(pending);
  }

  protected async perform(request: OpenRequest): Promise<void> {
    this.disarm();
    const { souls: opened } = await this.account.openSouls(request);
    if (!this.panel.hidden) await this.ceremony.play(opened, () => this.account.confirmOpening());
  }

  protected override settle(): void {
    super.settle();
    if (!this.panel.hidden && !this.pending) this.settled();
  }

  protected describe({ sealed }: Player): string {
    return describeSealed(sealed);
  }

  protected override show(): void {
    super.show();
    if (this.account.player && !this.busy) this.showPlayer(this.account.player);
    this.lock();
  }

  private showPlayer({ sealed, shards, souls: owned }: Player): void {
    const isKept = this.pending !== null;
    const stocks = stockOf(owned);
    setLabel(this.opener, labelHoard(sealed, isKept));
    this.opener.dataset['sealed'] = isKept || sealed === 0 ? '' : formatCount(sealed);
    this.nest.classList.toggle('is-asleep', sealed === 0);
    setText(element('hoard-sealed'), formatCount(sealed));
    setText(element('hoard-unit'), sealedText(sealed));
    setText(this.many, openText(openableOf(sealed)));
    this.many.hidden = sealed < 2;
    setText(element('hoard-shards'), describeShards(shards));
    element('hoard-empty').hidden = owned.length > 0;
    element('hoard-hint').hidden = owned.length === 0;
    for (const lot of this.lots) lot.show(stocks.get(lot.soul));
    for (const [section, { ids }] of this.shelves) section.hidden = !ids.some((id) => stocks.has(id));
  }

  private lock(): void {
    const isLocked = this.busy || !this.account.player;
    for (const button of [this.one, this.many]) button.disabled = isLocked || this.pending !== null || this.account.player?.sealed === 0;
    for (const { button } of this.lots) button.disabled = isLocked;
  }

  private createShelf({ rarity, name, ids }: SoulShelf): HTMLElement {
    const shelf = create('section', 'soul-shelf');
    shelf.dataset['rarity'] = rarity;
    const rows = create('ul');
    const lots = ids.map((id) => new Lot(id, (lot) => this.choose(lot)));
    rows.append(...lots.map(({ row }) => row));
    shelf.append(create('h4', '', name), rows);
    this.lots.push(...lots);
    return shelf;
  }

  private async openSouls(count: number): Promise<void> {
    this.report('', '');
    await this.send({ id: crypto.randomUUID(), count });
    this.focus(this.retry, count > 1 ? this.many : this.one, this.one);
  }

  private choose(lot: Lot): void {
    const isConfirmed = lot === this.armed;
    this.disarm();
    if (isConfirmed) return void this.recycle(lot);
    this.report('', '');
    this.armed = lot;
    lot.arm(true);
    this.confirmation = window.setTimeout(() => this.disarm(), CONFIRMATION_DELAY);
  }

  private disarm(): void {
    window.clearTimeout(this.confirmation);
    this.armed?.arm(false);
    this.armed = null;
  }

  private async recycle({ soul, free, button }: Lot): Promise<void> {
    this.busy = true;
    this.lock();
    try {
      await this.account.recycleSoul({ soul: free[0]! });
      this.report(describeRecycling(soul, this.account.player!.shards), '');
    } catch (error) {
      this.report('', explain(error));
      if (!(error instanceof ServerError && error.code === 'offline')) await this.account.load();
    }
    this.busy = false;
    this.update();
    this.focus(button);
  }

  private report(gain: string, error: string): void {
    setText(this.gain, gain);
    setText(this.error, error);
  }

  private focus(...candidates: HTMLButtonElement[]): void {
    (candidates.find((button) => !button.hidden && !button.disabled) ?? this.title).focus({ preventScroll: true });
  }
}
