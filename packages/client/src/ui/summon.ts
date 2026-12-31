import { dragonsOfRarity, fusionPrice, HISTORY_LENGTH, MAX_FUSIONS, ODDS_UNIT, oddsOf, rarities, rarityOdds, recycledShards } from '@ryujin/sim';
import type { Rarity } from '@ryujin/sim';
import type { Chronicle, Draw, Player, SummonRequest } from '@ryujin/server/protocol';
import type { Account } from '../account.ts';
import { listed } from './bestiary.ts';
import { element, setLabel, setText } from './dom.ts';
import { Rite } from './rite.ts';
import { Ceremony } from './summon-ceremony.ts';
import type { Moment } from './summon-shots.ts';
import { describePurse, describeShards, describeTotal, formatCount, formatShare, groupByDay, missingShards, priceOf, shareOf } from './summon-texts.ts';
import { create, createDrawTile, createTile, titleOf } from './summon-tiles.ts';

const LOADING = 'Lecture de tes invocations…';
const UNREACHABLE = 'Ton historique s’affichera au retour du réseau.';
const NEWCOMER = 'Tu n’as pas encore invoqué de dragon. Le premier t’attend\u00a0!';
const CALLING = 'Le sanctuaire appelle les dragons…';
const KEPT = 'Ton invocation est gardée.';
const WAITING = `Pas de réseau. ${KEPT} Elle s’affichera dès que la connexion revient.`;
const AWAY = 'Le serveur ne répond pas. Tes éclats t’attendent.';
const GIFT_DELAY = 700;
const PATIENCE = 4000;
const GLANCE = 100;

const pause = (duration: number): Promise<void> => new Promise((resolve) => window.setTimeout(resolve, duration));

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

export class Summon extends Rite {
  protected readonly ceremony = new Ceremony();
  private readonly offers = new Map([
    [1, element<HTMLButtonElement>('summon-one')],
    [10, element<HTMLButtonElement>('summon-ten')],
  ]);
  private reading = 0;
  private isRead = false;

  constructor(account: Account) {
    super(account, 'summon', { calling: CALLING, kept: KEPT, waiting: WAITING, away: AWAY });
    for (const [count, button] of this.offers) this.prepare(button, count);
    element('odds').append(...rarities.map(createOdds));
    setText(element('odds-note'), `Les ${MAX_FUSIONS} fusions d’un dragon demandent ${listed(Array.from({ length: MAX_FUSIONS }, (_, fusions) => String(fusionPrice(fusions))))} doublons. Ensuite, chaque doublon devient des éclats.`);
    setText(element('history-title'), `Tes ${HISTORY_LENGTH} derniers tirages`);
  }

  protected get pending(): SummonRequest | null {
    return this.account.pendingSummon;
  }

  get moment(): Moment | null {
    return this.ceremony.moment;
  }

  get isCalling(): boolean {
    return this.busy && !this.moment;
  }

  override open(): void {
    this.isRead = false;
    super.open();
  }

  update(): void {
    if (this.busy) return;
    this.show();
    const { pending } = this;
    if (!this.account.player) return this.showChronicle(null, UNREACHABLE);
    if (this.panel.hidden || this.panel.classList.contains('is-lesson')) return;
    if (pending) void this.send(pending);
    else if (!this.isRead) void this.readChronicle();
  }

  async present(draws: Draw[], shown: () => void): Promise<void> {
    this.busy = true;
    await this.ceremony.play(draws, shown);
    this.busy = false;
  }

  async receive(draws: Draw[]): Promise<void> {
    this.busy = true;
    this.show();
    for (let waited = 0; waited < PATIENCE && !document.body.classList.contains('has-sanctuary'); waited += GLANCE) await pause(GLANCE);
    await pause(GIFT_DELAY);
    if (!this.panel.hidden) await this.ceremony.play(draws, () => undefined);
    this.busy = false;
    this.settle();
  }

  private prepare(button: HTMLButtonElement, count: number): void {
    const name = count > 1 ? `Invoquer ${count}` : 'Invoquer';
    const price = create('small');
    price.append(create('i', 'shard'), formatCount(priceOf(count)));
    button.append(create('span', '', name), price);
    setLabel(button, `${name}, ${describeShards(priceOf(count))}`);
    button.addEventListener('click', () => void this.send({ id: crypto.randomUUID(), count }).then(() => (this.retry.hidden ? button : this.retry).focus({ preventScroll: true })));
  }

  protected async perform(request: SummonRequest): Promise<void> {
    this.reading += 1;
    const { draws } = await this.account.summon(request);
    if (!this.panel.hidden) await this.ceremony.play(draws, () => this.account.confirmSummon());
  }

  protected describe({ shards }: Player): string {
    return describePurse(shards);
  }

  protected override settle(): void {
    super.settle();
    if (this.pending) this.showChronicle(null, UNREACHABLE);
    else if (!this.panel.hidden) void this.readChronicle();
  }

  protected override show(): void {
    super.show();
    const { player } = this.account;
    const isKept = this.pending !== null;
    setLabel(this.opener, isKept ? 'Invoquer, une invocation en attente' : 'Invoquer');
    if (player && !this.busy) {
      setText(element('summon-shards'), formatCount(player.shards));
      setText(element('summon-unit'), player.shards > 1 ? 'éclats' : 'éclat');
    }
    for (const [count, button] of this.offers) button.disabled = this.busy || isKept || !player || missingShards(player.shards, count) > 0;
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
