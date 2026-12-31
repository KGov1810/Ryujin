import { ODDS_UNIT, soulIds, soulOdds, souls } from '@ryujin/sim';
import type { SoulId } from '@ryujin/sim';
import type { OpenRequest, Player } from '@ryujin/server/protocol';
import { ServerError } from '../account.ts';
import type { Account } from '../account.ts';
import { createButton, element, setLabel, setText } from './dom.ts';
import { describeOdds, describeRecycling, describeSealed, describeWearers, labelHoard, labelLot, labelRecycling, openableOf, openText, recycleText, sealedText, soulRarities } from './hoard-texts.ts';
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
import { Tabs } from './tabs.ts';

const CALLING = 'Le sceau se fissure…';
const KEPT = 'Ton ouverture est gardée.';
const WAITING = `Pas de réseau. ${KEPT} Elle reprendra dès que la connexion revient.`;
const AWAY = 'Le serveur ne répond pas. Tes âmes t’attendent.';

class Lot {
  readonly button: HTMLButtonElement;
  readonly soul: SoulId;
  stock: Stock | undefined;
  private readonly count = create('b');

  constructor(soul: SoulId, choose: (lot: Lot) => void) {
    this.soul = soul;
    this.button = createButton('lot', () => choose(this));
    this.button.dataset['rarity'] = souls[soul].rarity;
    const badge = create('i', 'soul-badge');
    showSoul(badge, soul);
    this.button.append(badge, create('span', '', souls[soul].name), this.count);
  }

  get free(): readonly number[] {
    return this.stock?.free ?? [];
  }

  show(stock: Stock | undefined): void {
    this.stock = stock;
    this.button.hidden = !stock;
    if (!stock) return;
    const count = stock.free.length + stock.worn.length;
    setText(this.count, `×${formatCount(count)}`);
    setLabel(this.button, labelLot(this.soul, count));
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
  private readonly gain = element('hoard-gain');
  private readonly error = element('hoard-error');
  private readonly card = element('lot');
  private readonly recycler = element<HTMLButtonElement>('lot-recycle');
  private readonly tabs = new Tabs('hoard', [
    { id: 'opening', name: 'Ouvrir', page: element('hoard-opening') },
    { id: 'owned', name: 'Mes âmes', page: element('hoard-owned') },
    { id: 'chances', name: 'Chances', page: element('hoard-chances') },
  ], () => this.choose(null));
  private readonly lots = soulIds.map((soul) => new Lot(soul, (lot) => this.choose(lot)));
  private chosen: Lot | null = null;
  private isArmed = false;
  private confirmation = 0;
  private readonly settled: () => void;

  constructor(account: Account, settled: () => void) {
    super(account, 'hoard', { calling: CALLING, kept: KEPT, waiting: WAITING, away: AWAY });
    this.settled = settled;
    this.one.addEventListener('click', () => void this.openSouls(1));
    this.many.addEventListener('click', () => void this.openSouls(openableOf(account.player!.sealed)));
    this.recycler.addEventListener('click', () => this.confirm());
    element('hoard-lots').append(...soulShelves.flatMap(({ ids }) => ids.map((id) => this.lotOf(id).button)));
    element('hoard-odds').append(...soulShelves.map(createOdds));
  }

  protected get pending(): OpenRequest | null {
    return this.account.pendingOpening;
  }

  override open(): void {
    const { player } = this.account;
    const isEmpty = player && player.sealed === 0 && !this.pending;
    this.tabs.show(isEmpty && player.souls.length > 0 ? 'owned' : 'opening');
    super.open();
  }

  reveal(soul: SoulId): void {
    this.tabs.show('owned');
    this.choose(this.lotOf(soul));
  }

  update(): void {
    if (this.busy) return;
    this.show();
    const { pending } = this;
    if (pending && !this.panel.hidden) void this.send(pending);
  }

  protected async perform(request: OpenRequest): Promise<void> {
    const { souls: opened } = await this.account.openSouls(request);
    this.tabs.show('opening');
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
    for (const lot of this.lots) lot.show(stocks.get(lot.soul));
    this.describeLot();
  }

  private describeLot(): void {
    if (!this.chosen?.stock) this.chosen = null;
    const { chosen, isArmed } = this;
    this.card.hidden = !chosen;
    this.recycler.hidden = !chosen || chosen.free.length === 0;
    element('hoard-hint').hidden = chosen !== null || !this.account.player?.souls.length;
    for (const lot of this.lots) lot.button.setAttribute('aria-pressed', String(lot === chosen));
    if (!chosen) return;
    const { soul, stock } = chosen;
    this.card.dataset['rarity'] = souls[soul].rarity;
    showSoul(element('lot-badge'), soul);
    setText(element('lot-name'), souls[soul].name);
    setText(element('lot-rarity'), soulRarities[souls[soul].rarity]);
    setText(element('lot-effect'), effectOf(soul));
    setText(element('lot-wearers'), describeWearers(stock!));
    this.recycler.classList.toggle('is-armed', isArmed);
    setText(this.recycler, recycleText(soul, isArmed));
    setLabel(this.recycler, labelRecycling(soul, isArmed));
  }

  private lotOf(soul: SoulId): Lot {
    return this.lots.find((lot) => lot.soul === soul)!;
  }

  private lock(): void {
    const isLocked = this.busy || !this.account.player;
    for (const button of [this.one, this.many]) button.disabled = isLocked || this.pending !== null || this.account.player?.sealed === 0;
    this.recycler.disabled = isLocked;
  }

  private async openSouls(count: number): Promise<void> {
    this.report('', '');
    await this.send({ id: crypto.randomUUID(), count });
    this.focus(this.retry, count > 1 ? this.many : this.one, this.one);
  }

  private choose(lot: Lot | null): void {
    if (this.busy && lot) return;
    this.disarm();
    this.report('', '');
    this.chosen = lot;
    this.describeLot();
  }

  private confirm(): void {
    const { chosen, isArmed } = this;
    this.disarm();
    if (!chosen) return;
    if (isArmed) return void this.recycle(chosen);
    this.report('', '');
    this.isArmed = true;
    this.confirmation = window.setTimeout(() => this.disarm(), CONFIRMATION_DELAY);
    this.describeLot();
  }

  private disarm(): void {
    window.clearTimeout(this.confirmation);
    this.isArmed = false;
    this.describeLot();
  }

  private async recycle({ soul, free }: Lot): Promise<void> {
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
    this.focus(this.recycler);
  }

  private report(gain: string, error: string): void {
    setText(this.gain, gain);
    setText(this.error, error);
  }

  private focus(...candidates: HTMLButtonElement[]): void {
    (candidates.find((button) => !button.hidden && !button.disabled) ?? this.tabs.buttonOf(this.tabs.current)).focus({ preventScroll: true });
  }
}
