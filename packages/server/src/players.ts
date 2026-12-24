import { starterIds } from '@ryujin/sim';
import type { DragonId, Hex, Progress } from '@ryujin/sim';
import type { DragonProgress, Friend, OwnedSoul, Player } from './protocol.ts';
import type { Row } from './schema.ts';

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
