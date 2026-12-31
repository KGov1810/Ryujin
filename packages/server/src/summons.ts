import { canFuse, dragons, fusionPrice, HISTORY_LENGTH, isDragonId, lowestRank, rarities, SUMMON_COUNTS, SUMMON_PRICE } from '@ryujin/sim';
import type { DragonId, Fate, Rarity } from '@ryujin/sim';
import { drawDragons } from './drawing.ts';
import { isRequestId, Refusal } from './http.ts';
import type { Players } from './players.ts';
import type { Chronicle, Draw, Player, Summoning } from './protocol.ts';
import type { Row } from './schema.ts';
import { randomBelow } from './secrets.ts';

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
    if (!isRequestId(id) || !isSummonCount(count)) throw new Refusal(422, 'request');
    this.players.assertTaught(player);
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
    const owned = this.players.dragonsOf(player).find(({ id }) => id === dragon);
    if (!owned || !canFuse(owned)) throw new Refusal(409, 'fusion');
    this.sql.exec('UPDATE dragons SET spares = spares - ?, fusions = fusions + 1 WHERE player = ? AND dragon = ?', fusionPrice(owned.fusions), player, dragon);
    return this.players.find(player);
  }

  drawsOf(player: string, summon: string): Draw[] {
    return this.sql.exec<DrawRow>('SELECT dragon, fate, shards, drawn_at AS at FROM draws WHERE player = ? AND summon = ? ORDER BY id', player, summon).toArray();
  }

  offer(player: string, summon: string): Draw[] {
    this.draw(player, summon, 1, 0);
    return this.drawsOf(player, summon);
  }

  private draw(player: string, summon: string, count: number, price = SUMMON_PRICE * count): void {
    const { rank, shards, dragons: owned } = this.players.find(player);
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
}
