import { drawSoul, isDragonId, MAX_OPENINGS, recycledShards, souls, suits } from '@ryujin/sim';
import type { DragonId, SoulId } from '@ryujin/sim';
import { isRequestId, Refusal } from './http.ts';
import type { Players } from './players.ts';
import type { Opening, OwnedSoul, Player } from './protocol.ts';
import type { Row } from './schema.ts';
import { randomBelow } from './secrets.ts';

interface OpenedRow extends Row {
  id: number;
  soul: SoulId;
  dragon: DragonId | null;
  recycled: number;
}

const isSoulNumber = (value: unknown): value is number => Number.isSafeInteger(value);

const isOpeningCount = (value: unknown): value is number => isSoulNumber(value) && value >= 1 && value <= MAX_OPENINGS;

export function giveSealedSoul(sql: SqlStorage, player: string): void {
  sql.exec('INSERT INTO souls (player, gained_at) VALUES (?, ?)', player, Date.now());
}

export function offerFirstSouls(sql: SqlStorage): void {
  const newcomers = sql.exec<{ id: string }>('UPDATE players SET greeted = 1 WHERE greeted = 0 RETURNING id').toArray();
  for (const { id } of newcomers) giveSealedSoul(sql, id);
}

export class SoulVault {
  private readonly storage: DurableObjectStorage;
  private readonly sql: SqlStorage;
  private readonly players: Players;

  constructor(storage: DurableObjectStorage, players: Players) {
    this.storage = storage;
    this.sql = storage.sql;
    this.players = players;
  }

  open(player: string, { id, count }: Record<string, unknown>): Opening {
    if (!isRequestId(id) || !isOpeningCount(count)) throw new Refusal(422, 'request');
    return this.storage.transactionSync(() => {
      if (this.openedBy(player, id).length === 0) this.unseal(player, id, count);
      return { player: this.players.find(player), souls: this.openedBy(player, id) };
    });
  }

  wear(player: string, { dragon, soul }: Record<string, unknown>): Player {
    if (!isDragonId(dragon) || (soul !== null && !isSoulNumber(soul))) throw new Refusal(422, 'request');
    return this.storage.transactionSync(() => {
      if (soul !== null) this.assertWearable(player, dragon, soul);
      this.sql.exec('UPDATE souls SET dragon = NULL WHERE player = ? AND dragon = ?', player, dragon);
      if (soul !== null) this.sql.exec('UPDATE souls SET dragon = ? WHERE id = ?', dragon, soul);
      return this.players.find(player);
    });
  }

  recycle(player: string, { soul }: Record<string, unknown>): Player {
    if (!isSoulNumber(soul)) throw new Refusal(422, 'request');
    return this.storage.transactionSync(() => {
      const opened = this.openedSoul(player, soul);
      if (opened.dragon) throw new Refusal(409, 'soul');
      if (!opened.recycled) {
        this.sql.exec('UPDATE souls SET recycled = 1 WHERE id = ?', soul);
        this.sql.exec('UPDATE players SET shards = shards + ? WHERE id = ?', recycledShards[souls[opened.soul].rarity], player);
      }
      return this.players.find(player);
    });
  }

  private unseal(player: string, opening: string, count: number): void {
    const sealed = this.sql.exec<{ id: number }>('SELECT id FROM souls WHERE player = ? AND soul IS NULL ORDER BY id LIMIT ?', player, count).toArray();
    if (sealed.length < count) throw new Refusal(409, 'sealed');
    for (const { id } of sealed) this.sql.exec('UPDATE souls SET soul = ?, opening = ? WHERE id = ?', drawSoul(randomBelow), opening, id);
  }

  private openedBy(player: string, opening: string): OwnedSoul[] {
    return this.sql.exec<OwnedSoul & Row>('SELECT id, soul, dragon FROM souls WHERE player = ? AND opening = ? ORDER BY id', player, opening).toArray();
  }

  private assertWearable(player: string, dragon: DragonId, soul: number): void {
    const isOwned = this.players.dragonsOf(player).some(({ id }) => id === dragon);
    const opened = this.openedSoul(player, soul);
    if (!isOwned || opened.recycled || !suits(opened.soul, dragon)) throw new Refusal(409, 'soul');
  }

  private openedSoul(player: string, soul: number): OpenedRow {
    const [opened] = this.sql.exec<OpenedRow>('SELECT id, soul, dragon, recycled FROM souls WHERE id = ? AND player = ? AND soul IS NOT NULL', soul, player);
    if (!opened) throw new Refusal(409, 'soul');
    return opened;
  }
}
