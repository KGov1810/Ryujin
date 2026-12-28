import type { Player, RoomListing, RoomState } from '@ryujin/server/protocol';
import { dragonIds, dragons, MOST_PLAYERS } from '@ryujin/sim';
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
import { floorText, guestNote, hostNote, limitOf, listingText, mateText, teamNote } from './tenkaku-texts.ts';

const REFRESH = 5000;
const FIRST_FLOOR = 1;

export interface TenkakuActions extends Pick<PartyListener, 'begin' | 'follow'> {
  changed(room: RoomState | null): void;
  show(): void;
  leave(): void;
  isFighting(): boolean;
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
  private picked: DragonId[] = [];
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
      refused: (error) => {
        setText(this.error, explain(new ServerError(error)));
        this.update();
      },
      over: (reason) => this.close(reason),
    });
    element('tenkaku-back').addEventListener('click', () => this.back());
    element('tenkaku-open').addEventListener('click', () => void this.openRoom());
    element('tenkaku-ready').addEventListener('click', () => this.confirm());
    element<HTMLFormElement>('tenkaku-join').addEventListener('submit', (event) => {
      event.preventDefault();
      this.join(this.code.value.trim().toUpperCase());
    });
  }

  open(): void {
    setText(this.error, '');
    this.code.value = '';
    for (const part of ['tenkaku', 'tenkaku-room']) element(part).scrollTop = 0;
    this.update();
    void this.readRooms();
  }

  async comeBack(): Promise<void> {
    const { player } = this.account;
    if (!player || this.party.code) return;
    const rooms = await this.account.rooms().catch(() => []);
    const mine = rooms.find(({ mates, isFighting }) => isFighting && mates.some(({ name, isHere }) => name === player.name && !isHere));
    if (!mine || this.party.code || this.account.player?.name !== player.name) return;
    this.party.join(mine.code);
    this.actions.say('Ton combat continue : tu y reviens.');
  }

  update(): void {
    const { room, code, isCut } = this.party;
    element('tenkaku-doors').hidden = code !== null;
    element('tenkaku-room').hidden = code === null;
    element('tenkaku-foot').hidden = room === null;
    element('tenkaku').dataset['place'] = code === null ? 'doors' : 'room';
    this.tellCut(isCut);
    setText(element('tenkaku-value'), code ?? '');
    setText(element('tenkaku-link'), isCut ? 'Connexion perdue. Le jeu essaie de te remettre dans le salon…' : room ? '' : 'Tu entres dans le salon…');
    if (code === null && this.isShown) this.awaitRooms();
    if (room) this.describeRoom();
    this.actions.changed(room);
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
    if (!wasShown) this.actions.show();
    this.update();
    setText(this.error, reason ? explain(new ServerError(reason)) : '');
    void this.readRooms();
  }

  private async openRoom(): Promise<void> {
    if (this.isBusy) return;
    this.setBusy(true);
    try {
      this.join((await this.account.openRoom(FIRST_FLOOR)).code);
    } catch (error) {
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
    button.append(create('strong', '', `Salon de ${mates[0]!.name}`), create('span', '', `Étage ${floor}, ${listingText(room).toLocaleLowerCase('fr')}`));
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
