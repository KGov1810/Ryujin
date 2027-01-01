import type { Player, RoomListing, RoomState } from '@ryujin/server/protocol';
import { bestFloor, canOpen, dragonIds, dragons, FLOORS, MOST_PLAYERS } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import { ServerError } from '../account.ts';
import type { Account } from '../account.ts';
import { COLORS } from '../live/colors.ts';
import { Party } from '../live/party.ts';
import type { PartyListener } from '../live/party.ts';
import { createButton, element, setLabel, setText, setVariable } from './dom.ts';
import { explain } from './messages.ts';
import { createRecruit, fill, withDragon } from './squad.ts';
import type { Squad } from './squad.ts';
import { create } from './summon-tiles.ts';
import { climbedBy, closedFloor, floorText, guestNote, hostNote, limitOf, listingText, mateText, ofName, prizeText, teamNote } from './tenkaku-texts.ts';
import { TowerPicker } from './tower-picker.ts';

const REFRESH = 5000;
const RETURN_PACE = 1000;
const RETURN_TRIES = 20;

const pause = (duration: number): Promise<void> => new Promise((resolve) => window.setTimeout(resolve, duration));

export interface TenkakuActions extends Pick<PartyListener, 'begin' | 'follow' | 'wish' | 'gains' | 'missed'> {
  changed(room: RoomState | null): void;
  show(): void;
  leave(): void;
  isFighting(): boolean;
  isIdle(): boolean;
  reload(): boolean;
  say(message: string, duration?: number): void;
}

export class Tenkaku {
  readonly party: Party;
  private readonly account: Account;
  private readonly squad: Squad;
  private readonly actions: TenkakuActions;
  private readonly tiles = new Map(dragonIds.map((id) => [id, createRecruit(id, () => this.toggle(id))]));
  private readonly code = element<HTMLInputElement>('tenkaku-code');
  private readonly error = element('tenkaku-error');
  private readonly tower = new TowerPicker((floor) => this.pickFloor(floor));
  private picked: DragonId[] = [];
  private floor = 1;
  private wished: number | null = null;
  private refresh = 0;
  private isBusy = false;
  private wasCut = false;

  constructor(account: Account, squad: Squad, actions: TenkakuActions) {
    this.account = account;
    this.squad = squad;
    this.actions = actions;
    this.party = new Party({
      changed: () => this.update(),
      begin: (live) => actions.begin(live),
      follow: (beat) => actions.follow(beat),
      wish: (news) => actions.wish(news),
      gains: (battle, outcome) => actions.gains(battle, outcome),
      missed: () => actions.missed(),
      refused: (error) => {
        setText(this.error, error === 'unreachable' ? closedFloor : explain(new ServerError(error)));
        this.update();
      },
      over: (reason) => this.close(reason),
    });
    element('tenkaku-back').addEventListener('click', () => this.back());
    element('tenkaku-open').addEventListener('click', () => void this.openRoom());
    element('tenkaku-lower').addEventListener('click', () => this.changeFloor(-1));
    element('tenkaku-upper').addEventListener('click', () => this.changeFloor(1));
    element('tenkaku-ready').addEventListener('click', () => this.confirm());
    element<HTMLFormElement>('tenkaku-join').addEventListener('submit', (event) => {
      event.preventDefault();
      this.join(this.code.value.trim().toUpperCase());
    });
  }

  open(): void {
    setText(this.error, '');
    this.code.value = '';
    if (this.player) this.floor = Math.min(FLOORS, bestFloor(climbedBy(this.player)) + 1);
    this.update();
    this.scrollToChosen();
    void this.readRooms();
  }

  async comeBack(): Promise<void> {
    const name = this.account.player?.name;
    if (name === undefined) return;
    for (let tries = 0; tries < RETURN_TRIES; tries += 1) {
      const rooms = await this.account.rooms().catch(() => null);
      if (this.party.code || this.account.player?.name !== name || !this.actions.isIdle()) return;
      const mine = rooms?.find(({ mates, isFighting }) => isFighting && mates.some((mate) => mate.name === name));
      if (rooms && !mine) return;
      if (mine?.mates.some((mate) => mate.name === name && !mate.isHere)) {
        this.party.join(mine.code);
        return this.actions.say('Ton combat continue : tu y reviens.');
      }
      await pause(RETURN_PACE);
    }
  }

  update(): void {
    const { room, code, isCut } = this.party;
    const place = code === null ? 'doors' : 'room';
    const hasMoved = element('tenkaku').dataset['place'] !== place;
    element('tenkaku-doors').hidden = code !== null;
    element('tenkaku-room').hidden = code === null;
    element('tenkaku-foot').hidden = code !== null && room === null;
    element('tenkaku-open').hidden = code !== null;
    element('tenkaku-ready').hidden = code === null;
    element('tenkaku').dataset['place'] = place;
    this.tellCut(isCut);
    setText(element('tenkaku-value'), code ?? '');
    setText(element('tenkaku-link'), isCut ? 'Connexion perdue. Le jeu essaie de te remettre dans le salon…' : room ? '' : 'Tu entres dans le salon…');
    if (code === null) this.describeTower();
    if (hasMoved) this.scrollToChosen();
    if (code === null && this.isShown) this.awaitRooms();
    if (room) {
      this.describeRoom();
      this.askWished(room);
    }
    this.actions.changed(room);
  }

  private scrollToChosen(): void {
    element('tenkaku-page').scrollTop = 0;
    element('tenkaku-tower').querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
  }

  private tellCut(isCut: boolean): void {
    if (isCut === this.wasCut) return;
    this.wasCut = isCut;
    if (this.actions.isFighting()) this.actions.say(isCut ? 'Connexion perdue : le jeu essaie de revenir.' : 'Te revoilà dans le combat.', isCut ? 0 : 1800);
  }

  private get isShown(): boolean {
    return !element('tenkaku').hidden;
  }

  private get player(): Player | null {
    return this.account.player;
  }

  private pickFloor(floor: number): void {
    this.floor = floor;
    this.describeTower();
  }

  private changeFloor(step: number): void {
    const { room } = this.party;
    if (room) this.party.send({ type: 'floor', floor: room.floor + step });
  }

  private askWished({ you, isFighting }: RoomState): void {
    const { wished } = this;
    this.wished = null;
    if (wished && you === 0 && !isFighting) this.party.send({ type: 'floor', floor: wished });
  }

  private describeTower(): void {
    const { player } = this;
    if (!player) return;
    this.tower.update(player, this.floor);
    setText(element('tenkaku-climbed'), `${climbedBy(player).length} sur ${FLOORS}`);
    setText(element('tenkaku-note'), `${floorText(this.floor)}. ${prizeText(this.floor, player)}`);
  }

  private back(): void {
    if (this.party.code) {
      this.party.leave();
      void this.readRooms();
      return;
    }
    this.actions.leave();
  }

  private close(reason: Parameters<PartyListener['over']>[0]): void {
    const wasShown = this.isShown;
    if (!wasShown && !this.actions.isFighting()) return this.update();
    if (reason === 'outdated' && this.actions.reload()) return;
    if (!wasShown) this.actions.show();
    this.update();
    setText(this.error, reason ? explain(new ServerError(reason)) : '');
    void this.readRooms();
  }

  private async openRoom(): Promise<void> {
    if (this.isBusy) return;
    this.setBusy(true);
    try {
      const { code, floor } = await this.account.openRoom(this.floor);
      if (!this.isShown || this.party.code) return;
      this.join(code);
      this.wished = floor === this.floor ? null : this.floor;
    } catch (error) {
      if (error instanceof ServerError && error.code === 'outdated' && this.actions.reload()) return;
      setText(this.error, explain(error));
    } finally {
      this.setBusy(false);
    }
  }

  private setBusy(isBusy: boolean): void {
    this.isBusy = isBusy;
    element<HTMLButtonElement>('tenkaku-open').disabled = isBusy;
  }

  private join(code: string): void {
    setText(this.error, '');
    if (!/^[A-Z]{4}$/.test(code)) return setText(this.error, explain(new ServerError('room')));
    this.picked = [...this.squad.team];
    this.party.join(code);
  }

  private awaitRooms(): void {
    window.clearTimeout(this.refresh);
    this.refresh = window.setTimeout(() => void this.readRooms(), REFRESH);
  }

  private async readRooms(): Promise<void> {
    if (!this.isShown || this.party.code) return;
    if (!document.hidden) this.list(await this.account.rooms().catch(() => null));
    if (this.isShown && !this.party.code) this.awaitRooms();
  }

  private list(rooms: RoomListing[] | null): void {
    if (rooms) element('tenkaku-rooms').replaceChildren(...rooms.filter(({ mates }) => mates.length > 0).map((room) => this.rowOf(room)));
    setText(element('tenkaku-none'), !rooms ? 'La liste des salons ne répond pas.' : element('tenkaku-rooms').childElementCount > 0 ? '' : 'Aucun salon ouvert pour l’instant.');
  }

  private rowOf(room: RoomListing): HTMLLIElement {
    const { code, floor, mates, isFighting } = room;
    const row = create('li');
    const isMine = mates.some(({ name }) => name === this.player?.name);
    const button = createButton('', () => this.join(code));
    button.disabled = !isMine && (isFighting || mates.length >= MOST_PLAYERS);
    button.append(create('strong', '', `Salon ${ofName(mates[0]!.name)}`), create('span', '', `Étage ${floor}, ${listingText(room).toLocaleLowerCase('fr')}`));
    row.append(button);
    return row;
  }

  private toggle(id: DragonId): void {
    const { room } = this.party;
    if (!room) return;
    const team = withDragon(this.picked, id, limitOf(room));
    if (!team) return setText(element('tenkaku-note'), `Ton équipe est pleine : retire d’abord un dragon.`);
    this.picked = team;
    this.tell(false);
    this.describeRoom();
  }

  private confirm(): void {
    const { room } = this.party;
    if (!room) return;
    setText(this.error, '');
    if (room.you === 0) return this.party.send({ type: 'start', team: this.picked });
    this.tell(!room.mates[room.you]!.isReady);
  }

  private tell(isReady: boolean): void {
    this.party.send({ type: 'team', team: this.picked, isReady });
  }

  private describeRoom(): void {
    const { room } = this.party;
    if (!room || !this.player) return;
    const { mates, you, floor } = room;
    const limit = limitOf(room);
    const isHost = you === 0;
    const { isReady } = mates[you]!;
    const note = teamNote(this.picked, room);
    setText(element('tenkaku-floor'), floorText(floor));
    setText(element('tenkaku-prize'), prizeText(floor, this.player));
    for (const [id, next] of [['tenkaku-lower', floor - 1], ['tenkaku-upper', floor + 1]] as const) {
      const button = element<HTMLButtonElement>(id);
      button.hidden = !isHost;
      button.disabled = this.party.isCut || next < 1 || next > FLOORS || !canOpen(next, mates[you]!.best);
    }
    element('tenkaku-mates').replaceChildren(...Array.from({ length: MOST_PLAYERS }, (_, seat) => this.placeOf(seat)));
    setText(element('tenkaku-count'), `${this.picked.length} sur ${limit}`);
    for (const { id, rank, fusions } of this.player.dragons) {
      const tile = this.tiles.get(id)!;
      tile.setAttribute('aria-pressed', String(this.picked.includes(id)));
      tile.disabled = !isHost && isReady;
      setVariable(tile, '--fusions', String(fusions));
      setText(tile.querySelector('span')!, `Niveau ${rank}`);
      setLabel(tile, `${dragons[id].name}, niveau ${rank}`);
    }
    fill(element('tenkaku-dragons'), dragonIds.filter((id) => this.player!.dragons.some((dragon) => dragon.id === id)).map((id) => this.tiles.get(id)!));
    setText(element('tenkaku-note'), note || (isHost ? hostNote(room) : guestNote(room)));
    const button = element<HTMLButtonElement>('tenkaku-ready');
    setText(button, isHost ? 'Lancer le combat' : isReady ? 'Changer d’équipe' : 'Prêt');
    button.classList.toggle('plain', !isHost && isReady);
    button.disabled = this.party.isCut || note !== '' || (isHost && !(mates.length > 1 && mates.slice(1).every((mate) => mate.isReady && mate.isHere)));
  }

  private placeOf(seat: number): HTMLLIElement {
    const mate = this.party.room!.mates[seat];
    const place = create('li', mate ? (mate.isHere ? '' : 'is-away') : 'is-free');
    if (!mate) {
      place.append(create('span', '', 'Place libre'));
      return place;
    }
    place.style.setProperty('--seat', COLORS[seat]!);
    place.append(create('strong', '', seat === this.party.room!.you ? `${mate.name} (toi)` : mate.name), create('small', '', `Niveau ${mate.rank}`), create('span', '', mateText(mate, seat === 0)));
    place.classList.toggle('is-ready', mate.isReady && mate.isHere);
    return place;
  }
}
