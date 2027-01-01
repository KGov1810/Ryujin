import type { ErrorCode, RoomNews, RoomOrder } from '@ryujin/server/protocol';
import { CREW_RULES, RULES } from '@ryujin/sim';

const REFUSED = 4000;
const REPLACED = 4001;
const GONE = 1000;
const DELAYS = [300, 1000, 2000, 3000, 5000];
const PATIENCE = 2 * 60 * 1000;
const ROUND = 5000;
const SILENCE = 12_000;
const OPENING = 8000;

export const LIVE_RULES = `${RULES}-${CREW_RULES}`;

export interface LinkListener {
  hear(news: RoomNews): void;
  cut(isCut: boolean): void;
  over(reason: ErrorCode | 'offline' | null): void;
}

export type Dial = (path: string) => WebSocket;

const dial: Dial = (path) => {
  const url = new URL(path, location.href);
  url.protocol = url.protocol.replace('http', 'ws');
  return new WebSocket(url);
};

export class Link {
  readonly code: string;
  private readonly listener: LinkListener;
  private readonly dial: Dial;
  private readonly watching = new AbortController();
  private line: WebSocket | null = null;
  private refusal: ErrorCode | null = null;
  private tries = 0;
  private retry = 0;
  private round = 0;
  private cutSince: number | null = null;
  private heardAt = 0;
  private isOver = false;

  constructor(code: string, listener: LinkListener, how: Dial = dial) {
    this.code = code;
    this.listener = listener;
    this.dial = how;
    const { signal } = this.watching;
    window.addEventListener('online', () => this.hurry(), { signal });
    document.addEventListener('visibilitychange', () => !document.hidden && this.wake(), { signal });
    this.round = window.setInterval(() => this.check(), ROUND);
    this.connect();
  }

  send(order: RoomOrder): void {
    if (this.line?.readyState === WebSocket.OPEN) this.line.send(JSON.stringify(order));
  }

  leave(): void {
    this.send({ type: 'leave' });
    this.end();
  }

  end(): void {
    this.isOver = true;
    this.watching.abort();
    window.clearTimeout(this.retry);
    window.clearInterval(this.round);
    this.drop();
  }

  private connect(): void {
    window.clearTimeout(this.retry);
    this.drop();
    this.heardAt = Date.now();
    this.refusal = null;
    const line = this.dial(`./api/rooms/${this.code}?rules=${LIVE_RULES}`);
    this.line = line;
    line.addEventListener('message', ({ data }) => line === this.line && this.hear(String(data)));
    line.addEventListener('close', ({ code }) => line === this.line && this.lose(code));
  }

  private hear(data: string): void {
    this.heardAt = Date.now();
    if (data === 'pong') return;
    const news = JSON.parse(data) as RoomNews;
    if (news.type === 'refused') this.refusal = news.error;
    if (news.type === 'room') this.recover();
    this.listener.hear(news);
  }

  private recover(): void {
    this.tries = 0;
    if (this.cutSince === null) return;
    this.cutSince = null;
    this.listener.cut(false);
  }

  private lose(code: number): void {
    this.line = null;
    if (code === REFUSED) return this.finish(this.refusal ?? 'room');
    if (code === REPLACED) return this.finish('elsewhere');
    if (code === GONE) return this.finish(null);
    this.wait();
  }

  private wait(): void {
    if (this.cutSince === null) {
      this.cutSince = Date.now();
      this.listener.cut(true);
    }
    if (!document.hidden && Date.now() - this.cutSince > PATIENCE) return this.finish('offline');
    const delay = DELAYS[Math.min(this.tries, DELAYS.length - 1)]!;
    this.tries += 1;
    this.retry = window.setTimeout(() => !document.hidden && this.connect(), delay);
  }

  private check(): void {
    if (this.isOver) return;
    const silence = Date.now() - this.heardAt;
    if (this.line?.readyState === WebSocket.OPEN && silence < SILENCE) return this.line.send('ping');
    if (this.line?.readyState === WebSocket.CONNECTING && silence < OPENING) return;
    if (this.line) {
      this.drop();
      this.wait();
    }
  }

  private wake(): void {
    this.tries = 0;
    if (this.cutSince !== null) this.cutSince = Date.now();
    this.hurry();
    this.check();
  }

  private hurry(): void {
    if (this.isOver || this.line || document.hidden) return;
    this.tries = 0;
    this.connect();
  }

  private drop(): void {
    const { line } = this;
    this.line = null;
    line?.close();
  }

  private finish(reason: ErrorCode | 'offline' | null): void {
    this.end();
    this.listener.over(reason);
  }
}
