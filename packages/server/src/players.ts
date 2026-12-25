import { drawEvents, reachablePlaces, starterIds, teamSize } from '@ryujin/sim';
import type { DailyEvent, DragonId, EventId, Hex, Progress } from '@ryujin/sim';
import { dayOf, timeLeft } from './calendar.ts';
import type { DragonProgress, Friend, OwnedSoul, Player } from './protocol.ts';
import type { Row } from './schema.ts';
import { randomBelow } from './secrets.ts';

interface PlayerRow extends Row {
  name: string;
  rank: number;
  experience: number;
  shards: number;
  team: string | null;
}

interface DragonRow extends Row {
  id: DragonId;
  rank: number;
  experience: number;
  fusions: number;
  spares: number;
}

interface EventRow extends Row {
  q: number;
  r: number;
  event: EventId;
}

interface FriendRow extends Row {
  name: string;
  rank: number;
  q: number | null;
  r: number | null;
}

export class Players {
  private readonly sql: SqlStorage;

  constructor(sql: SqlStorage) {
    this.sql = sql;
  }

  find(id: string): Player {
    const { name, rank, experience, shards, team } = this.sql.exec<PlayerRow>('SELECT name, rank, experience, shards, team FROM players WHERE id = ?', id).one();
    return {
      name,
      rank,
      experience,
      shards,
      dragons: this.dragonsOf(id),
      team: team ? (JSON.parse(team) as DragonId[]) : [...starterIds],
      sealed: this.sql.exec<{ total: number }>('SELECT count(*) AS total FROM souls WHERE player = ? AND soul IS NULL', id).one().total,
      souls: this.soulsOf(id),
      won: this.victoriesOf(id),
      events: this.eventsOf(id),
      eventsEndIn: timeLeft(Date.now()),
    };
  }

  progressOf(player: string): Progress {
    return this.sql.exec<Progress & Row>('SELECT rank, experience FROM players WHERE id = ?', player).one();
  }

  hasWon(player: string, { q, r }: Hex): boolean {
    return this.sql.exec('SELECT 1 FROM victories WHERE player = ? AND q = ? AND r = ?', player, q, r).toArray().length > 0;
  }

  dragonsOf(player: string): DragonProgress[] {
    return this.sql.exec<DragonRow>('SELECT dragon AS id, rank, experience, fusions, spares FROM dragons WHERE player = ? ORDER BY rowid', player).toArray();
  }

  soulsOf(player: string): OwnedSoul[] {
    return this.sql.exec<OwnedSoul & Row>('SELECT id, soul, dragon FROM souls WHERE player = ? AND soul IS NOT NULL AND recycled = 0 ORDER BY id', player).toArray();
  }

  eventsOf(player: string): DailyEvent[] {
    const today = dayOf(Date.now());
    const { rank, day } = this.sql.exec<{ rank: number; day: number | null }>('SELECT rank, events_day AS day FROM players WHERE id = ?', player).one();
    if (day !== today) this.prepareEvents(player, rank, today);
    const rows = this.sql.exec<EventRow>('SELECT q, r, event FROM events LEFT JOIN victories USING (player, q, r) WHERE player = ? AND won_at IS NULL ORDER BY events.rowid', player).toArray();
    return rows.map(({ q, r, event }) => ({ hex: { q, r }, event }));
  }

  private prepareEvents(player: string, rank: number, today: number): void {
    const places = reachablePlaces(this.victoriesOf(player).map(([q, r]) => ({ q, r })));
    const team = Math.min(this.dragonsOf(player).length, teamSize(rank));
    this.sql.exec('DELETE FROM events WHERE player = ?', player);
    for (const { hex, event } of drawEvents(places, rank, team, randomBelow)) this.sql.exec('INSERT INTO events (player, q, r, event) VALUES (?, ?, ?, ?)', player, hex.q, hex.r, event);
    this.sql.exec('UPDATE players SET events_day = ? WHERE id = ?', today, player);
  }

  private victoriesOf(player: string): [number, number][] {
    const rows = this.sql.exec<{ q: number; r: number }>('SELECT q, r FROM victories WHERE player = ? ORDER BY won_at, rowid', player).toArray();
    return rows.map(({ q, r }) => [q, r]);
  }

  friendsOf(player: string): Friend[] {
    const rows = this.sql.exec<FriendRow>(
      `SELECT name, rank, victories.q, victories.r FROM players
       LEFT JOIN victories ON victories.rowid = (SELECT rowid FROM victories WHERE player = players.id ORDER BY won_at DESC, rowid DESC LIMIT 1)
       WHERE players.id <> ? ORDER BY rank DESC, name_key`,
      player,
    );
    return rows.toArray().map(({ name, rank, q, r }) => ({ name, rank, hex: q === null || r === null ? null : { q, r } }));
  }
}
