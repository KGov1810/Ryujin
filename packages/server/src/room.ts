import { DurableObject } from 'cloudflare:workers';
import { bestFloor, canCall, canOpen, CREW_RULES, enlist, isDragonId, isFloor, LEAST_PLAYERS, lineupOf, RULES } from '@ryujin/sim';
import type { DragonId, Lineup, Seat } from '@ryujin/sim';
import { Arena } from './arena.ts';
import type { Fight } from './arena.ts';
import type { Climb } from './climbs.ts';
import { dismiss, turnAway } from './door.ts';
import { Refusal } from './http.ts';
import { ABSENCE, canStart, climb, describeLobby, enter, fitFloor, forgetAbsent, isFighting, leave, limitOf, listingOf, nextAbsence, seatsHere, speedOf, stepOut } from './lobby.ts';
import type { Guest, Lobby, Seated } from './lobby.ts';
import type { ErrorCode, FloorOutcome, LiveBattle, LiveOrder, RoomNews } from './protocol.ts';
import { Patience, Presence } from './presence.ts';
import type { Realm } from './realm.ts';
import { randomSeed } from './secrets.ts';
import { agree, ANSWER_TIME, describeWish, isGranted, isWishKind, lapseOf } from './wishes.ts';
import type { Wish } from './wishes.ts';

export const LIVE_RULES = `${RULES}-${CREW_RULES}`;
export const GUEST = 'x-ryujin-guest';
export const REPLACED = 4001;

const BEAT = 100;
const TICK = 50;
const LONGEST_LEAP = 20;
const RESERVE = 100;
const ROUND = 10 * 60 * 1000;
const PAY_AGAIN = 10_000;
const GAINS = 'gains:';
const LONGEST_ORDER = 2000;
const ORDERS: ReadonlySet<unknown> = new Set(['leave', 'slow', 'team', 'floor', 'start']);
const TABLES = `
  CREATE TABLE IF NOT EXISTS kept (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS orders (place INTEGER PRIMARY KEY, entry TEXT NOT NULL);
`;

export class Room extends DurableObject<Env> {
  private readonly sql = this.ctx.storage.sql;
  private readonly tempo = Number((this.env as { TEMPO?: string }).TEMPO ?? 1);
  private readonly presence = new Presence();
  private readonly patience = new Patience();
  private lobby: Lobby | null;
  private fight: Fight | null;
  private arena: Arena | null = null;
  private beating: ReturnType<typeof setInterval> | null = null;
  private previous = 0;
  private owed = 0;
  private reserved = 0;
  private wish: Wish | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.sql.exec(TABLES);
    this.lobby = this.recall<Lobby>('lobby');
    this.fight = this.recall<Fight>('fight');
    for (const mate of this.lobby?.mates ?? []) mate.best ??= 0;
    if (this.lobby && this.fight && this.fight.rules !== LIVE_RULES) this.abandon(this.lobby);
    if (this.lobby && this.lobby.rules !== LIVE_RULES) this.dismissOutdated(this.lobby);
    if (this.lobby) this.noticeAbsent(this.lobby);
  }

  async open(code: string, floor: number): Promise<void> {
    this.lobby = { rules: LIVE_RULES, code, floor, mates: [], crew: null, isFast: false };
    this.keep('lobby', this.lobby);
    await this.ctx.storage.setAlarm(Date.now() + ABSENCE);
  }

  override async fetch(request: Request): Promise<Response> {
    const guest = JSON.parse(decodeURIComponent(request.headers.get(GUEST) ?? 'null')) as Guest | null;
    if (!guest || !this.lobby) {
      await this.realm.retire(new URL(request.url).pathname.split('/').at(-1)!);
      return turnAway('room');
    }
    if (new URL(request.url).searchParams.get('rules') !== LIVE_RULES) return turnAway('outdated');
    try {
      enter(this.lobby, guest);
    } catch (error) {
      if (error instanceof Refusal) return turnAway(error.code);
      throw error;
    }
    for (const old of this.ctx.getWebSockets(guest.id)) this.close(old, REPLACED, 'elsewhere');
    const { 0: visitor, 1: line } = new WebSocketPair();
    this.ctx.acceptWebSocket(line, [guest.id]);
    this.presence.hear(guest.id, Date.now());
    if (this.fight) {
      this.resume(this.fight);
      this.tell(line, { type: 'battle', battle: this.describeBattle(this.lobby, this.fight, guest.id) });
    }
    this.deliver(guest.id);
    await this.settle(this.lobby);
    await this.payClimbs();
    return new Response(null, { status: 101, webSocket: visitor });
  }

  override async webSocketMessage(line: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const player = this.ctx.getTags(line)[0]!;
    if (!this.lobby || typeof message !== 'string' || message.length > LONGEST_ORDER) return;
    this.presence.hear(player, Date.now());
    let order: Record<string, unknown>;
    try {
      order = JSON.parse(message) as Record<string, unknown>;
      if (typeof order !== 'object' || order === null) return;
    } catch {
      return;
    }
    if (order['type'] === 'heard') return this.forgetGains(player, order['battle']);
    if (this.fight && this.arena && ['act', 'mark', 'ask', 'answer'].includes(order['type'] as string)) return this.follow(this.lobby, this.fight, this.arena, player, line, order);
    if (!ORDERS.has(order['type']) || !this.patience.allows(player, Date.now())) return;
    try {
      await this.obey(this.lobby, player, order);
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      this.tell(line, { type: 'refused', error: error.code });
    }
  }

  override async webSocketClose(line: WebSocket): Promise<void> {
    const player = this.ctx.getTags(line)[0]!;
    if (!this.lobby || this.linesOf(player).some((other) => other !== line)) return;
    stepOut(this.lobby, player, Date.now());
    await this.settle(this.lobby);
  }

  override webSocketError(line: WebSocket): Promise<void> {
    return this.webSocketClose(line);
  }

  override async alarm(): Promise<void> {
    if (this.lobby) {
      this.noticeAbsent(this.lobby);
      forgetAbsent(this.lobby, Date.now());
      await this.settle(this.lobby);
    }
    await this.payClimbs();
  }

  private follow(lobby: Lobby, fight: Fight, arena: Arena, player: string, line: WebSocket, order: Record<string, unknown>): void {
    const seat = (lobby.crew?.indexOf(player) ?? -1) as Seat | -1;
    if (seat < 0) return;
    if (order['type'] === 'act') return arena.hear(seat as Seat, order['command']);
    if (order['type'] === 'ask') return this.ask(lobby, arena, seat as Seat, order['kind']);
    if (order['type'] === 'answer') return this.answer(lobby, arena, seat as Seat, order);
    if (arena.agrees(order['tick'], order['fingerprint'])) return;
    console.warn(`Room ${lobby.code}: a phone differs at tick ${String(order['tick'])}`);
    this.tell(line, { type: 'battle', battle: this.describeBattle(lobby, fight, player) });
    if (this.wish) this.tell(line, describeWish(this.wish));
  }

  private ask(lobby: Lobby, arena: Arena, seat: Seat, kind: unknown): void {
    if (!isWishKind(kind) || (this.wish && this.wish.kind !== kind)) return;
    if (!this.wish && (kind === 'wave' ? !canCall(arena.battle) : lobby.isFast)) return;
    this.wish ??= { kind, seat, wave: arena.battle.wave, yes: [], until: Date.now() + ANSWER_TIME };
    agree(this.wish, seat);
    this.weighWish(lobby, arena);
  }

  private answer(lobby: Lobby, arena: Arena, seat: Seat, { kind, isYes }: Record<string, unknown>): void {
    if (!this.wish || this.wish.kind !== kind) return;
    if (isYes !== true) return this.endWish('refused', seat);
    agree(this.wish, seat);
    this.weighWish(lobby, arena);
  }

  private weighWish(lobby: Lobby, arena: Arena): void {
    const { wish } = this;
    if (!wish) return;
    const { kind, seat } = wish;
    if (!isGranted(wish, seatsHere(lobby))) return this.broadcast(describeWish(wish));
    if (kind === 'wave') arena.call(seat);
    else {
      lobby.isFast = true;
      this.keep('lobby', lobby);
    }
    this.endWish('granted', seat);
  }

  private reviewWish({ battle }: Arena, now: number): void {
    const lapse = this.wish && lapseOf(this.wish, battle.wave, now);
    if (this.wish && lapse) this.endWish(lapse, this.wish.seat);
  }

  private endWish(ending: Extract<RoomNews, { type: 'wished' }>['ending'], seat: Seat): void {
    if (this.wish) this.broadcast({ type: 'wished', kind: this.wish.kind, seat, ending });
    this.wish = null;
  }

  private async obey(lobby: Lobby, player: string, order: Record<string, unknown>): Promise<void> {
    const mate = lobby.mates.find(({ id }) => id === player);
    if (!mate) return;
    if (order['type'] === 'leave') {
      leave(lobby, player);
      for (const line of this.linesOf(player)) this.close(line, 1000, 'left');
    }
    if (order['type'] === 'slow') lobby.isFast = false;
    if (order['type'] === 'team') await this.chooseTeam(lobby, mate, order);
    if (order['type'] === 'floor') this.chooseFloor(lobby, player, order['floor']);
    if (order['type'] === 'start') {
      await this.chooseTeam(lobby, mate, { ...order, isReady: true });
      this.start(lobby, player);
    }
    await this.settle(lobby);
  }

  private async chooseTeam(lobby: Lobby, mate: Seated, { team, isReady }: Record<string, unknown>): Promise<void> {
    if (isFighting(lobby)) return;
    if (!Array.isArray(team) || !team.every(isDragonId) || new Set(team).size !== team.length) throw new Refusal(422, 'request');
    if (team.length > limitOf(lobby, mate)) throw new Refusal(409, 'team');
    const lineup = team.length > 0 ? await this.lineUp(mate.id, team) : null;
    if (isFighting(lobby)) return;
    if (team.length > 0 && !lineup) throw new Refusal(409, 'team');
    Object.assign(mate, { team, lineup, isReady: isReady === true && lineup !== null });
  }

  private chooseFloor(lobby: Lobby, player: string, floor: unknown): void {
    if (lobby.mates[0]?.id !== player || isFighting(lobby)) return;
    if (!isFloor(floor)) throw new Refusal(422, 'request');
    if (!canOpen(floor, lobby.mates[0].best)) throw new Refusal(409, 'unreachable');
    lobby.floor = floor;
  }

  private start(lobby: Lobby, player: string): void {
    if (!canStart(lobby, player)) throw new Refusal(409, lobby.mates.length < LEAST_PLAYERS ? 'request' : 'team');
    const { mates, floor } = lobby;
    lobby.crew = mates.map(({ id }) => id);
    lobby.isFast = false;
    this.fight = { id: crypto.randomUUID(), floor, seed: randomSeed(), crew: enlist(mates.map(({ lineup }) => lineup!)), names: mates.map(({ name }) => name), rules: LIVE_RULES };
    this.presence.callOver(lobby.crew, Date.now());
    this.sql.exec('DELETE FROM orders');
    this.keep('fight', this.fight);
    this.reserve(0);
    this.arena = new Arena(this.fight);
    for (const mate of mates) for (const line of this.linesOf(mate.id)) this.tell(line, { type: 'battle', battle: this.describeBattle(lobby, this.fight, mate.id) });
    this.resume(this.fight);
  }

  private resume(fight: Fight): void {
    if (!this.arena) {
      const orders = this.sql.exec<{ entry: string }>('SELECT entry FROM orders ORDER BY place').toArray().map(({ entry }) => JSON.parse(entry) as LiveOrder);
      this.reserved = this.recall<number>('reserved') ?? 0;
      this.arena = new Arena(fight, orders, this.reserved);
    }
    if (this.beating !== null) return;
    this.previous = Date.now();
    this.owed = 0;
    this.beating = setInterval(() => void this.beat().catch((error: unknown) => console.error(error)), BEAT);
  }

  private rest(): void {
    if (this.beating !== null) clearInterval(this.beating);
    this.beating = null;
    this.wish = null;
  }

  private async beat(): Promise<void> {
    const { lobby, arena, fight } = this;
    if (!lobby || !arena || !fight) return this.rest();
    const now = Date.now();
    if ((await this.noticeSilence(lobby, now)) || this.fight !== fight) return;
    this.reviewWish(arena, now);
    const speed = speedOf(lobby);
    this.owed = Math.min(this.owed + ((now - this.previous) / TICK) * speed * this.tempo, LONGEST_LEAP * this.tempo);
    this.previous = now;
    const ticks = Math.trunc(this.owed);
    if (ticks <= 0) return;
    this.owed -= ticks;
    if (arena.battle.tick + ticks >= this.reserved) this.reserve(arena.battle.tick + ticks);
    const orders = arena.advance(ticks);
    for (const order of orders) this.sql.exec('INSERT INTO orders (entry) VALUES (?)', JSON.stringify(order));
    this.broadcast({ type: 'beat', orders, until: arena.battle.tick, speed });
    if (!arena.isRunning) await this.finish(lobby, fight, arena.battle.status === 'won');
  }

  private dismissOutdated(lobby: Lobby): void {
    for (const line of this.ctx.getWebSockets()) if (line.readyState === WebSocket.OPEN) dismiss(line, 'outdated');
    lobby.rules = LIVE_RULES;
    this.keep('lobby', lobby);
  }

  private noticeAbsent(lobby: Lobby): void {
    for (const { id, awaySince } of lobby.mates) if (awaySince === null && this.linesOf(id).length === 0) stepOut(lobby, id, Date.now());
  }

  private async noticeSilence(lobby: Lobby, now: number): Promise<boolean> {
    const silent = this.presence.missing(lobby.mates.filter(({ awaySince }) => awaySince === null).map(({ id }) => id), now);
    if (silent.length === 0) return false;
    for (const id of silent) {
      stepOut(lobby, id, now);
      for (const line of this.linesOf(id)) this.close(line, 1001, 'silent');
    }
    await this.settle(lobby);
    return this.beating === null;
  }

  private async finish(lobby: Lobby, fight: Fight, isWon: boolean): Promise<void> {
    this.broadcast({ type: 'end', battle: fight.id, status: isWon ? 'won' : 'lost' });
    if (isWon) {
      const climbers = lobby.crew!.map((player, seat) => ({ player, lineup: lineupOf(fight.crew, seat as Seat) }));
      this.keep('climbs', [...this.unpaid, { battle: fight.id, floor: fight.floor, climbers } satisfies Climb]);
      climb(lobby);
    }
    this.abandon(lobby);
    await this.settle(lobby);
    await this.payClimbs();
  }

  private get unpaid(): Climb[] {
    return this.recall<Climb[]>('climbs') ?? [];
  }

  private async payClimbs(): Promise<void> {
    const claims = this.unpaid;
    if (claims.length === 0) return;
    for (const claim of claims) {
      try {
        const outcomes = (await this.realm.payClimb(claim)) as unknown as Record<string, FloorOutcome>;
        this.keep('climbs', this.unpaid.filter(({ battle }) => battle !== claim.battle));
        for (const [player, outcome] of Object.entries(outcomes)) this.thank(player, claim.battle, outcome);
      } catch (error) {
        console.warn(error);
      }
    }
    if (this.lobby) await this.settle(this.lobby);
    else if (this.unpaid.length > 0) await this.ctx.storage.setAlarm(Date.now() + PAY_AGAIN);
  }

  private thank(player: string, battle: string, outcome: FloorOutcome): void {
    const { rank, quests } = outcome.player;
    const mate = this.lobby?.mates.find(({ id }) => id === player);
    if (!mate) return;
    Object.assign(mate, { rank, best: bestFloor(quests.feats.climbed) });
    this.keep(GAINS + player, { type: 'gains', battle, outcome } satisfies RoomNews);
    this.deliver(player);
  }

  private deliver(player: string): void {
    const news = this.recall<RoomNews>(GAINS + player);
    if (news) for (const line of this.linesOf(player)) this.tell(line, news);
  }

  private forgetGains(player: string, battle: unknown): void {
    const news = this.recall<Extract<RoomNews, { type: 'gains' }>>(GAINS + player);
    if (news?.battle === battle) this.sql.exec('DELETE FROM kept WHERE key = ?', GAINS + player);
  }

  private abandon(lobby: Lobby): void {
    this.rest();
    this.arena = null;
    this.fight = null;
    lobby.crew = null;
    for (const mate of lobby.mates) mate.isReady = false;
    this.sql.exec("DELETE FROM orders; DELETE FROM kept WHERE key IN ('fight', 'reserved')");
    this.keep('lobby', lobby);
  }

  private async settle(lobby: Lobby): Promise<void> {
    if (lobby.mates.length === 0) return this.shut(lobby);
    if (isFighting(lobby) && lobby.mates.every(({ awaySince }) => awaySince !== null)) this.rest();
    if (this.unpaid.length === 0) fitFloor(lobby);
    this.keep('lobby', lobby);
    for (const { id } of lobby.mates) for (const line of this.linesOf(id)) this.tell(line, { type: 'room', room: describeLobby(lobby, id) });
    if (this.arena) this.weighWish(lobby, this.arena);
    const round = this.unpaid.length > 0 ? PAY_AGAIN : ROUND;
    await this.ctx.storage.setAlarm(Math.min(nextAbsence(lobby) ?? Infinity, Date.now() + round));
    await this.realm.announce(listingOf(lobby), lobby.mates[0]!.id).catch(console.warn);
  }

  private async shut({ code }: Lobby): Promise<void> {
    this.rest();
    this.lobby = null;
    this.fight = null;
    this.arena = null;
    for (const line of this.ctx.getWebSockets()) this.close(line, 1000, 'closed');
    if (this.unpaid.length > 0) await this.ctx.storage.setAlarm(Date.now() + PAY_AGAIN);
    else await this.ctx.storage.deleteAlarm();
    this.sql.exec("DELETE FROM orders; DELETE FROM kept WHERE key <> 'climbs'");
    await this.realm.retire(code).catch(console.warn);
  }

  private describeBattle(lobby: Lobby, { id, floor, seed, crew, names }: Fight, player: string): LiveBattle {
    const { orders, battle } = this.arena!;
    return { id, floor, seed, crew, names, seat: lobby.crew!.indexOf(player) as Seat, orders, until: battle.tick, speed: speedOf(lobby) };
  }

  private get realm(): DurableObjectStub<Realm> {
    return this.env.REALM.getByName('ryujin');
  }

  private lineUp(player: string, team: DragonId[]): Promise<Lineup | null> {
    return this.realm.lineUp(player, team);
  }

  private linesOf(player: string): WebSocket[] {
    return this.ctx.getWebSockets(player).filter(({ readyState }) => readyState === WebSocket.OPEN);
  }

  private broadcast(news: RoomNews): void {
    for (const line of this.ctx.getWebSockets()) this.tell(line, news);
  }

  private tell(line: WebSocket, news: RoomNews): void {
    if (line.readyState === WebSocket.OPEN) line.send(JSON.stringify(news));
  }

  private close(line: WebSocket, code: number, reason: ErrorCode | 'left' | 'silent' | 'closed'): void {
    if (line.readyState === WebSocket.OPEN) line.close(code, reason);
  }

  private reserve(tick: number): void {
    this.reserved = tick + RESERVE;
    this.keep('reserved', this.reserved);
  }

  private keep(key: string, value: unknown): void {
    this.sql.exec('INSERT INTO kept (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, JSON.stringify(value));
  }

  private recall<T>(key: string): T | null {
    const [row] = this.sql.exec<{ value: string }>('SELECT value FROM kept WHERE key = ?', key);
    return row ? (JSON.parse(row.value) as T) : null;
  }
}
