import type { ErrorCode, FloorOutcome, LiveBattle, RoomNews, RoomOrder, RoomState } from '@ryujin/server/protocol';
import { Link } from './link.ts';
import type { Dial } from './link.ts';

export interface PartyListener {
  changed(): void;
  begin(live: LiveBattle): void;
  follow(beat: Extract<RoomNews, { type: 'beat' }>): void;
  wish(news: Extract<RoomNews, { type: 'wish' | 'wished' }>): void;
  gains(battle: string, outcome: FloorOutcome): void;
  missed(): void;
  refused(error: ErrorCode): void;
  over(reason: ErrorCode | 'offline' | null): void;
}

export class Party {
  room: RoomState | null = null;
  live: LiveBattle | null = null;
  isCut = false;
  private readonly listener: PartyListener;
  private readonly dial: Dial | undefined;
  private link: Link | null = null;

  constructor(listener: PartyListener, dial?: Dial) {
    this.listener = listener;
    this.dial = dial;
  }

  get code(): string | null {
    return this.link?.code ?? null;
  }

  join(code: string): void {
    this.forget();
    this.link = new Link(
      code,
      {
        hear: (news) => this.hear(news),
        cut: (isCut) => {
          this.isCut = isCut;
          this.listener.changed();
        },
        over: (reason) => {
          this.forget();
          this.listener.over(reason);
        },
      },
      this.dial,
    );
    this.listener.changed();
  }

  send(order: RoomOrder): void {
    this.link?.send(order);
  }

  leave(): void {
    this.link?.leave();
    this.forget();
    this.listener.changed();
  }

  private forget(): void {
    this.link?.end();
    this.link = null;
    this.room = null;
    this.live = null;
    this.isCut = false;
  }

  private hear(news: RoomNews): void {
    if (news.type === 'refused') return this.room ? this.listener.refused(news.error) : undefined;
    if (news.type === 'beat') return this.live ? this.listener.follow(news) : undefined;
    if (news.type === 'wish' || news.type === 'wished') return this.live ? this.listener.wish(news) : undefined;
    if (news.type === 'battle') {
      this.live = news.battle;
      return this.listener.begin(news.battle);
    }
    if (news.type === 'gains') {
      this.send({ type: 'heard', battle: news.battle });
      return this.listener.gains(news.battle, news.outcome);
    }
    if (news.type === 'end') {
      this.live = null;
      return;
    }
    const isMissed = this.live !== null && !news.room.isFighting;
    if (isMissed) this.live = null;
    this.room = news.room;
    this.listener.changed();
    if (isMissed) this.listener.missed();
  }
}
