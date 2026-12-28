import { canPlace, careful, createBattle, floorLevel, seatOf, starterIds, step } from '@ryujin/sim';
import type { Battle, Command, DragonId, Plan, Recording } from '@ryujin/sim';
import type { LiveBattle, RoomListing, RoomNews, RoomOrder, RoomState } from '../src/protocol.ts';
import { addressOfServer, call, LIVE_RULES } from './harness.ts';

const PATIENCE = 20_000;
const ANSWER = 80;

export const rooms = (cookie: string) => call<RoomListing[]>('/api/rooms', { method: 'GET', cookie });
export const openRoom = (cookie: string, floor: unknown = 1, rules: string = LIVE_RULES) => call<RoomListing>('/api/rooms', { cookie, body: { rules, floor } });

type News<T extends RoomNews['type']> = Extract<RoomNews, { type: T }>;

export class Phone {
  readonly heard: RoomNews[] = [];
  room: RoomState | null = null;
  live: LiveBattle | null = null;
  battle: Battle | null = null;
  closed: { code: number; reason: string } | null = null;
  private readonly line: WebSocket;
  private orders: Recording = [];
  private next = 0;
  private known = 0;
  private wakers: (() => void)[] = [];
  private plan: Plan = [];
  private isDefending = false;
  private busyUntil = 0;

  constructor(line: WebSocket) {
    this.line = line;
    line.addEventListener('message', ({ data }) => this.hear(JSON.parse(String(data)) as RoomNews));
    line.addEventListener('close', ({ code, reason }) => {
      this.closed = { code, reason };
      this.wake();
    });
  }

  tell(order: RoomOrder | object): void {
    this.line.send(JSON.stringify(order));
  }

  hangUp(): void {
    this.line.close();
  }

  act(command: Command): void {
    this.tell({ type: 'act', command });
  }

  ready(team: readonly DragonId[] = starterIds): void {
    this.tell({ type: 'team', team, isReady: true });
  }

  defend(): void {
    this.isDefending = true;
    this.plan = this.planOf(this.live);
  }

  async until<T>(find: () => T | null | undefined | false): Promise<T> {
    const deadline = Date.now() + PATIENCE;
    for (;;) {
      const found = find();
      if (found) return found;
      if (Date.now() > deadline) throw new Error(`Nothing came: ${JSON.stringify(this.heard.at(-1))}`);
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 200);
        this.wakers.push(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
  }

  last<T extends RoomNews['type']>(type: T): News<T> | undefined {
    return this.heard.findLast((news): news is News<T> => news.type === type);
  }

  refusal = (): Promise<string> => this.until(() => this.last('refused')?.error);

  private hear(news: RoomNews): void {
    this.heard.push(news);
    if (news.type === 'room') this.room = news.room;
    if (news.type === 'battle') this.begin(news.battle);
    if (news.type === 'beat') {
      this.orders.push(...news.orders);
      this.known = news.until;
    }
    this.play();
    this.wake();
  }

  private planOf(live: LiveBattle | null): Plan {
    if (!live) return [];
    const level = floorLevel(live.floor, live.names.length);
    const { fighters } = createBattle(level, 1, live.crew.ranks);
    return careful(level, 1, fighters).filter(({ dragon }) => seatOf(dragon) === live.seat);
  }

  private begin(live: LiveBattle): void {
    this.live = live;
    if (this.isDefending) this.plan = this.planOf(live);
    this.battle = createBattle(floorLevel(live.floor, live.names.length), live.seed, live.crew.ranks, live.crew.fusions, live.crew.souls);
    this.orders = [...live.orders];
    this.next = 0;
    this.busyUntil = 0;
    this.known = live.until;
  }

  private play(): void {
    const { battle } = this;
    while (battle && battle.tick < this.known && battle.status === 'running') {
      const commands: Command[] = [];
      while (this.orders[this.next]?.tick === battle.tick) commands.push(this.orders[this.next++]!.command);
      step(battle, commands);
    }
    if (!battle || !this.isDefending || battle.status !== 'running') return;
    if (battle.tick < this.busyUntil) return;
    const next = this.plan.find(({ dragon, hex }) => canPlace(battle, dragon, hex) === 'ok');
    if (!next) return;
    this.act({ type: 'place', ...next });
    this.busyUntil = battle.tick + ANSWER;
  }

  private wake(): void {
    for (const waker of this.wakers.splice(0)) waker();
  }
}

export async function sitAt(code: string, cookie: string, rules: string = LIVE_RULES): Promise<Phone> {
  const url = new URL(`/api/rooms/${code}?rules=${rules}`, await addressOfServer());
  url.protocol = 'ws:';
  const line = new WebSocket(url, { headers: { cookie } } as unknown as string[]);
  const phone = new Phone(line);
  await new Promise<void>((resolve, reject) => {
    line.addEventListener('open', () => resolve(), { once: true });
    line.addEventListener('error', () => reject(new Error('The door stayed closed')), { once: true });
  });
  return phone;
}

