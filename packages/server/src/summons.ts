import { dragons, HISTORY_LENGTH, isDragonId, lowestRank, MAX_FUSIONS, rarities, SUMMON_COUNTS, SUMMON_PRICE } from '@ryujin/sim';
import type { DragonId, Fate, Rarity } from '@ryujin/sim';
import { drawDragons } from './drawing.ts';
import { Refusal } from './http.ts';
import type { Players } from './players.ts';
import type { Chronicle, Draw, Player, Summoning } from './protocol.ts';
import type { Row } from './schema.ts';
import { randomBelow } from './secrets.ts';

const REQUEST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

interface DrawRow extends Row {
  dragon: DragonId;
  fate: Fate;
  shards: number;
  at: number;
}

interface CountRow extends Row {
  dragon: DragonId;
  total: number;
}

const isSummonCount = (value: unknown): value is number => SUMMON_COUNTS.some((count) => count === value);

const sumOf = (counts: CountRow[]): number => counts.reduce((sum, { total }) => sum + total, 0);

export class Summons {
  private readonly storage: DurableObjectStorage;
  private readonly sql: SqlStorage;
  private readonly players: Players;

  constructor(storage: DurableObjectStorage, players: Players) {
    this.storage = storage;
    this.sql = storage.sql;
    this.players = players;
  }

  summon(player: string, { id, count }: Record<string, unknown>): Summoning {
    if (typeof id !== 'string' || !REQUEST_ID.test(id) || !isSummonCount(count)) throw new Refusal(422, 'request');
    return this.storage.transactionSync(() => {
      if (this.drawsOf(player, id).length === 0) this.draw(player, id, count);
      return { player: this.players.find(player), draws: this.drawsOf(player, id) };
    });
  }

  chronicle(player: string): Chronicle {
    const counts = this.sql.exec<CountRow>('SELECT dragon, count(*) AS total FROM draws WHERE player = ? GROUP BY dragon', player).toArray();
    const byRarity = rarities.map((rarity) => [rarity, sumOf(counts.filter(({ dragon }) => dragons[dragon].rarity === rarity))]);
    return {
      total: sumOf(counts),
      byRarity: Object.fromEntries(byRarity) as Record<Rarity, number>,
      last: this.sql.exec<DrawRow>('SELECT dragon, fate, shards, drawn_at AS at FROM draws WHERE player = ? ORDER BY id DESC LIMIT ?', player, HISTORY_LENGTH).toArray(),
    };
  }

  fuse(player: string, { dragon }: Record<string, unknown>): Player {
    if (!isDragonId(dragon)) throw new Refusal(422, 'request');
    const fused = this.sql.exec('UPDATE dragons SET spares = spares - 1, fusions = fusions + 1 WHERE player = ? AND dragon = ? AND spares > 0 AND fusions < ? RETURNING dragon', player, dragon, MAX_FUSIONS).toArray();
    if (fused.length === 0) throw new Refusal(409, 'fusion');
    return this.players.find(player);
  }

  private draw(player: string, summon: string, count: number): void {
    const { rank, shards, dragons: owned } = this.players.find(player);
    const price = SUMMON_PRICE * count;
    if (shards < price) throw new Refusal(409, 'shards');
    const draws = drawDragons(count, owned, randomBelow);
    const recycled = draws.reduce((sum, draw) => sum + draw.shards, 0);
    const now = Date.now();
    this.sql.exec('UPDATE players SET shards = shards - ? WHERE id = ?', price - recycled, player);
    for (const { dragon, fate, shards: gain } of draws) {
      if (fate === 'new') this.sql.exec('INSERT INTO dragons (player, dragon, rank) VALUES (?, ?, ?)', player, dragon, lowestRank(rank));
      if (fate === 'spare') this.sql.exec('UPDATE dragons SET spares = spares + 1 WHERE player = ? AND dragon = ?', player, dragon);
      this.sql.exec('INSERT INTO draws (player, summon, dragon, fate, shards, drawn_at) VALUES (?, ?, ?, ?, ?, ?)', player, summon, dragon, fate, gain, now);
    }
  }

  private drawsOf(player: string, summon: string): Draw[] {
    return this.sql.exec<DrawRow>('SELECT dragon, fate, shards, drawn_at AS at FROM draws WHERE player = ? AND summon = ? ORDER BY id', player, summon).toArray();
  }
}
