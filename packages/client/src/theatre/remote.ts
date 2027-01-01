import { canCall, canPlace, canUnleash, createBattle, hexKey } from '@ryujin/sim';
import type { DailyEvent, Fighter, Hex, Level, PlacementCheck, PowerCheck, Recording, Roster, Seat, SoulId } from '@ryujin/sim';
import type { Friend } from '@ryujin/server/protocol';
import { Board } from '../board.ts';
import type { Insets } from '../scene/camera.ts';
import { MapSight } from '../scene/map-sight.ts';
import type { News, Order, Report } from './orders.ts';
import type { Listener, Play, Rates, Show } from './play.ts';
import type { View } from './view.ts';

type Send = (order: Order) => void;

const LONGEST_FRAME = 0.05;

class RemoteMap extends MapSight {
  private readonly send: Send;

  constructor(send: Send) {
    super();
    this.send = send;
  }

  follow(width: number, height: number, { bottom, right }: Insets): void {
    super.resize(width, height, bottom, right);
  }

  override explore(won: readonly (readonly [number, number])[], rank: number, team: number, events: readonly DailyEvent[] = [], climbed: readonly number[] = [], asked: number | null = null): void {
    super.explore(won, rank, team, events, climbed, asked);
    this.send({ map: ['explore', won, rank, team, events, climbed, asked] });
  }

  override welcome(friends: readonly Friend[]): void {
    this.send({ map: ['welcome', friends] });
  }

  override select(hex: Hex | null): void {
    this.send({ map: ['select', hex] });
  }

  override glideTo(hex: Hex, instantly = false): void {
    super.glideTo(hex, instantly);
    this.send({ map: ['glideTo', hex, instantly] });
  }

  override resize(width: number, height: number, bottom: number, right = 0): void {
    super.resize(width, height, bottom, right);
    this.send({ map: ['resize', width, height, bottom, right] });
  }

  override drag(dx: number, dy: number): void {
    super.drag(dx, dy);
    this.send({ map: ['drag', dx, dy] });
  }

  override zoomBy(factor: number): void {
    super.zoomBy(factor);
    this.send({ map: ['zoomBy', factor] });
  }
}

class RemoteGame extends Board implements Play {
  readonly map: RemoteMap;
  private readonly send: Send;
  private readonly listener: Listener;
  private round = 0;
  private pace = { paused: true, speed: 1 };
  private aimed = '';

  constructor(level: Level, listener: Listener, send: Send) {
    super(level);
    this.listener = listener;
    this.send = send;
    this.map = new RemoteMap(send);
  }

  get paused(): boolean {
    return this.pace.paused;
  }

  set paused(paused: boolean) {
    this.keep({ ...this.pace, paused });
  }

  get speed(): number {
    return this.pace.speed;
  }

  set speed(speed: number) {
    this.keep({ ...this.pace, speed });
  }

  private keep(pace: { paused: boolean; speed: number }): void {
    if (pace.paused === this.pace.paused && pace.speed === this.pace.speed) return;
    this.pace = pace;
    this.send({ pace });
  }

  hear({ round, battle, recorded, events }: News): void {
    if (round !== this.round) return;
    this.battle = { ...battle, level: this.level };
    this.recording.push(...recorded);
    for (const event of events) this.listener.event(event);
    this.listener.changed(this.battle);
  }

  open(level: Level): void {
    if (level.id === this.level.id) return;
    this.level = level;
    this.rig.frame(level);
    this.send({ game: ['open', level] });
  }

  restart(seed: number, ranks: Roster<number>, fusions: Roster<number> = {}, souls: Roster<SoulId> = {}, seat: Seat = 0): void {
    this.round += 1;
    this.recording = [];
    this.aimed = '';
    this.battle = createBattle(this.level, seed, ranks, fusions, souls);
    this.send({ game: ['restart', seed, ranks, fusions, souls, seat] });
    this.listener.changed(this.battle);
  }

  resize(width: number, height: number, insets: Insets): void {
    this.rig.fit(width, height, insets);
    this.map.follow(width, height, insets);
    this.send({ game: ['resize', width, height, insets] });
  }

  showMap(shown: boolean): void {
    this.send({ game: ['showMap', shown] });
  }

  override drag(dx: number, dy: number): void {
    super.drag(dx, dy);
    this.rig.update(0);
    this.send({ game: ['drag', dx, dy] });
  }

  override zoomBy(factor: number): void {
    super.zoomBy(factor);
    this.rig.update(0);
    this.send({ game: ['zoomBy', factor] });
  }

  aim(dragon: Fighter, hex: Hex | null): void {
    const aimed = hex ? `${dragon}:${hexKey(hex)}:${canPlace(this.battle, dragon, hex)}` : dragon;
    if (aimed === this.aimed) return;
    this.aimed = aimed;
    this.send({ game: ['aim', dragon, hex] });
  }

  inspect(dragon: Fighter | null): void {
    this.aimed = '';
    this.send({ game: ['inspect', dragon] });
  }

  clearAim(): void {
    this.aimed = '';
    this.send({ game: ['clearAim'] });
  }

  follow(orders: Recording, until: number, speed: number): void {
    this.pace = { ...this.pace, speed };
    this.send({ game: ['follow', orders, until, speed] });
  }

  promise(dragon: Fighter, hex: Hex): void {
    this.send({ game: ['promise', dragon, hex] });
  }

  place(dragon: Fighter, hex: Hex): PlacementCheck {
    const check = canPlace(this.battle, dragon, hex);
    if (check === 'ok') this.send({ game: ['place', dragon, hex] });
    return check;
  }

  retreat(dragon: Fighter): void {
    this.send({ game: ['retreat', dragon] });
  }

  unleash(dragon: Fighter): PowerCheck {
    const check = canUnleash(this.battle, dragon);
    if (check === 'ok') this.send({ game: ['unleash', dragon] });
    return check;
  }

  freeDragon(dragon: Fighter): boolean {
    if (!this.isHeld(dragon)) return false;
    this.send({ game: ['freeDragon', dragon] });
    return true;
  }

  callWave(): boolean {
    if (!canCall(this.battle)) return false;
    this.send({ game: ['callWave'] });
    return true;
  }

  skip(ticks: number): void {
    this.send({ game: ['skip', ticks] });
  }
}

export class RemoteShow implements Show {
  readonly game: RemoteGame;
  isLost = false;
  isReady = false;
  rates: Rates = { framesPerSecond: 60, sharpness: 1, isStill: false };
  private readonly listener: Listener;
  private readonly send: Send;
  private seen = '';
  private previous = 0;

  constructor(level: Level, listener: Listener, send: Send) {
    this.listener = listener;
    this.send = send;
    this.game = new RemoteGame(level, listener, send);
  }

  hear(message: Report): void {
    if ('news' in message) this.game.hear(message.news);
    if ('mark' in message) this.listener.mark?.(...message.mark);
    if ('rises' in message) this.game.map.rises = message.rises;
    if ('sanctuary' in message) this.listener.sanctuary(message.sanctuary);
    if ('rates' in message) {
      this.rates = message.rates;
      this.isReady = true;
    }
    if (!('isLost' in message)) return;
    this.isLost = message.isLost;
    if (message.isLost) this.listener.lost();
  }

  update(now: number, view: View): void {
    this.game.map.glide(Math.min((now - this.previous) / 1000, LONGEST_FRAME));
    this.previous = now;
    const seen = JSON.stringify(view);
    if (seen === this.seen) return;
    this.seen = seen;
    this.send({ view });
  }
}
