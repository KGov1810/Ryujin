import { dragonsOfRarity, HISTORY_LENGTH, MAX_FUSIONS, ODDS_UNIT, oddsOf, rarities, rarityOdds, recycledShards } from '@ryujin/sim';
import type { Rarity } from '@ryujin/sim';
import type { Chronicle, SummonRequest } from '@ryujin/server/protocol';
import { RECONNECTION_DELAY, ServerError } from '../account.ts';
import type { Account } from '../account.ts';
import { element, setLabel, setText } from './dom.ts';
import { explain } from './messages.ts';
import { Ceremony } from './summon-ceremony.ts';
import { describePurse, describeShards, describeTotal, formatCount, formatShare, groupByDay, missingShards, priceOf, shareOf } from './summon-texts.ts';
import { create, createDrawTile, createTile, titleOf } from './summon-tiles.ts';

const LOADING = 'Lecture de tes invocations…';
const UNREACHABLE = 'Ton historique s’affichera au retour du réseau.';
const NEWCOMER = 'Tu n’as pas encore invoqué de dragon. Le premier t’attend\u00a0!';
const CALLING = 'Le sanctuaire appelle les dragons…';
const KEPT = 'Ton invocation est gardée.';
const WAITING = `Pas de réseau. ${KEPT} Elle s’affichera dès que la connexion revient.`;
const AWAY = 'Le serveur ne répond pas. Tes éclats t’attendent.';

function createOdds(rarity: Rarity): HTMLElement {
  const group = create('section', 'odds-group');
  group.dataset['rarity'] = rarity;
  const header = create('header');
  header.append(create('h4', '', titleOf(rarity)), create('b', 'odds-rate', formatShare(rarityOdds[rarity] / ODDS_UNIT)));
  const pool = create('ul', 'summon-tiles');
  pool.append(...dragonsOfRarity(rarity).map((dragon) => createTile(dragon, formatShare(oddsOf(dragon)))));
  group.append(header, pool, create('p', '', `Doublon en trop\u00a0: +${describeShards(recycledShards[rarity])}`));
  return group;
}

function createShare(chronicle: Chronicle, rarity: Rarity): HTMLTableRowElement {
  const row = create('tr');
  row.dataset['rarity'] = rarity;
  const name = create('th', '', titleOf(rarity));
  name.scope = 'row';
  const figures = [formatCount(chronicle.byRarity[rarity]), formatShare(shareOf(chronicle, rarity), 1), formatShare(rarityOdds[rarity] / ODDS_UNIT)];
  row.append(name, ...figures.map((figure) => create('td', '', figure)));
  return row;
}

export class Summon {
  readonly account: Account;
  private readonly ceremony = new Ceremony();
  private readonly opener = element('open-summon');
  private readonly panel = element('summon');
  private readonly note = element('summon-note');
  private readonly retry = element<HTMLButtonElement>('summon-retry');
  private readonly offers = new Map([
    [1, element<HTMLButtonElement>('summon-one')],
    [10, element<HTMLButtonElement>('summon-ten')],
  ]);
  private busy = false;
  private failure: unknown = null;
  private retrial = 0;
  private reading = 0;
  private isRead = false;

  constructor(account: Account) {
    this.account = account;
    for (const [count, button] of this.offers) this.prepare(button, count);
    element('odds').append(...rarities.map(createOdds));
    setText(element('odds-note'), `Un dragon garde ${MAX_FUSIONS} doublons au maximum, fusionnés ou non. Les suivants deviennent des éclats.`);
    setText(element('history-title'), `Tes ${HISTORY_LENGTH} derniers tirages`);
    this.retry.addEventListener('click', () => void this.reconnect());
    window.addEventListener('online', () => void this.reconnect());
    document.addEventListener('visibilitychange', () => {
      if (this.code !== 'internal') void this.reconnect();
    });
  }

  get hidesTheScene(): boolean {
    return this.ceremony.isPlaying;
  }

  private get code(): ServerError['code'] | null {
    return this.failure instanceof ServerError ? this.failure.code : null;
  }

  open(): void {
    this.panel.scrollTop = 0;
    this.isRead = false;
    this.failure = null;
    this.update();
  }

  update(): void {
    if (this.busy) return;
    this.show();
    const { player, pendingSummon } = this.account;
    if (!player) return this.showChronicle(null, UNREACHABLE);
    if (this.panel.hidden) return;
    if (pendingSummon) void this.send(pendingSummon);
    else if (!this.isRead) void this.readChronicle();
  }

  private prepare(button: HTMLButtonElement, count: number): void {
    const name = count > 1 ? `Invoquer ${count}` : 'Invoquer';
    const price = create('small');
    price.append(create('i', 'shard'), formatCount(priceOf(count)));
    button.append(create('span', '', name), price);
    setLabel(button, `${name}, ${describeShards(priceOf(count))}`);
    button.addEventListener('click', () => void this.send({ id: crypto.randomUUID(), count }).then(() => (this.retry.hidden ? button : this.retry).focus({ preventScroll: true })));
  }

  private async reconnect(): Promise<void> {
    if (this.panel.hidden || document.hidden) return;
    if (this.account.player) return this.update();
    this.retry.disabled = true;
    await this.account.load();
    this.retry.disabled = false;
  }

  private async send(request: SummonRequest): Promise<void> {
    if (this.busy) return;
    window.clearTimeout(this.retrial);
    this.busy = true;
    this.reading += 1;
    this.failure = null;
    this.show();
    try {
      const { draws } = await this.account.summon(request);
      if (!this.panel.hidden) await this.ceremony.play(draws, () => this.account.confirmSummon());
    } catch (error) {
      this.failure = error;
    }
    this.busy = false;
    this.settle();
  }

  private settle(): void {
    const { code } = this;
    const { pendingSummon } = this.account;
    this.show();
    if (pendingSummon) this.showChronicle(null, UNREACHABLE);
    else if (!this.panel.hidden) void this.readChronicle();
    if (code === 'offline' && pendingSummon) this.retrial = window.setTimeout(() => void this.reconnect(), RECONNECTION_DELAY);
    if (code === 'signed-out' || (code && !pendingSummon)) void this.account.load();
  }

  private show(): void {
    const { player, pendingSummon, status } = this.account;
    const isKept = pendingSummon !== null;
    this.opener.classList.toggle('is-kept', isKept);
    setLabel(this.opener, isKept ? 'Invoquer, une invocation en attente' : 'Invoquer');
    this.panel.classList.toggle('is-calling', this.busy);
    if (player && !this.busy) {
      setText(element('summon-shards'), formatCount(player.shards));
      setText(element('summon-unit'), player.shards > 1 ? 'éclats' : 'éclat');
    }
    for (const [count, button] of this.offers) button.disabled = this.busy || isKept || !player || missingShards(player.shards, count) > 0;
    this.retry.hidden = this.busy || status === 'guest' || (player !== null && !isKept);
    setText(this.note, this.describe());
  }

  private describe(): string {
    const { player, pendingSummon } = this.account;
    if (this.busy) return CALLING;
    if (this.code && this.code !== 'offline') return pendingSummon ? `${explain(this.failure)} ${KEPT}` : explain(this.failure);
    if (pendingSummon) return WAITING;
    return player ? describePurse(player.shards) : AWAY;
  }

  private async readChronicle(): Promise<void> {
    this.reading += 1;
    const { reading } = this;
    if (element('tally').hidden) this.showChronicle(null, LOADING);
    this.isRead = true;
    const chronicle = await this.account.chronicle().catch(() => null);
    if (reading === this.reading) this.showChronicle(chronicle, UNREACHABLE);
  }

  private showChronicle(chronicle: Chronicle | null, excuse: string): void {
    const isEmpty = !chronicle || chronicle.total === 0;
    this.isRead = chronicle !== null;
    element('tally').hidden = isEmpty;
    element('history').hidden = isEmpty;
    setText(element('tally-note'), !chronicle ? excuse : isEmpty ? NEWCOMER : describeTotal(chronicle.total));
    if (!chronicle || isEmpty) return;
    element('tally-rows').replaceChildren(...rarities.map((rarity) => createShare(chronicle, rarity)));
    element('history-days').replaceChildren(...groupByDay(chronicle.last, Date.now()).flatMap(({ name, draws }) => {
      const tiles = create('ol', 'summon-tiles');
      tiles.append(...draws.map(createDrawTile));
      return [create('h4', '', name), tiles];
    }));
  }
}
