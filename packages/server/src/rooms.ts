import { canOpen, isFloor } from '@ryujin/sim';
import { Refusal } from './http.ts';
import type { Players } from './players.ts';
import type { RoomListing } from './protocol.ts';
import type { Room } from './room.ts';
import { LIVE_RULES } from './room.ts';
import { randomRoomCode } from './secrets.ts';

const FORGOTTEN_AFTER = 6 * 60 * 60 * 1000;
const MOST_ROOMS = 20;

export class RoomBook {
  private readonly sql: SqlStorage;
  private readonly players: Players;
  private readonly doors: DurableObjectNamespace<Room>;

  constructor(sql: SqlStorage, players: Players, doors: DurableObjectNamespace<Room>) {
    this.sql = sql;
    this.players = players;
    this.doors = doors;
  }

  async open(player: string, { rules, floor }: Record<string, unknown>): Promise<RoomListing> {
    if (rules !== LIVE_RULES) throw new Refusal(409, 'outdated');
    this.players.assertTaught(player);
    if (!isFloor(floor)) throw new Refusal(422, 'request');
    if (!canOpen(floor, this.players.nameplateOf(player).best)) throw new Refusal(409, 'unreachable');
    const rooms = this.list();
    const [mine] = this.sql.exec<{ code: string }>('SELECT code FROM rooms WHERE host = ?', player);
    const known = rooms.find(({ code, isFighting }) => code === mine?.code && !isFighting);
    if (known) return known;
    if (rooms.length >= MOST_ROOMS) throw new Refusal(409, 'crowded');
    const listing: RoomListing = { code: this.freeCode(), floor, mates: [], isFighting: false };
    this.announce(listing, player);
    await this.doors.getByName(listing.code).open(listing.code, floor);
    return listing;
  }

  list(): RoomListing[] {
    this.sql.exec('DELETE FROM rooms WHERE seen_at < ?', Date.now() - FORGOTTEN_AFTER);
    return this.sql.exec<{ listing: string }>('SELECT listing FROM rooms ORDER BY rowid DESC').toArray().map(({ listing }) => JSON.parse(listing) as RoomListing);
  }

  knows(code: string): boolean {
    return this.sql.exec('SELECT 1 FROM rooms WHERE code = ?', code).toArray().length > 0;
  }

  announce(listing: RoomListing, host: string): void {
    this.sql.exec('INSERT INTO rooms (code, host, listing, seen_at) VALUES (?, ?, ?, ?) ON CONFLICT (code) DO UPDATE SET host = excluded.host, listing = excluded.listing, seen_at = excluded.seen_at', listing.code, host, JSON.stringify(listing), Date.now());
  }

  retire(code: string): void {
    this.sql.exec('DELETE FROM rooms WHERE code = ?', code);
  }

  private freeCode(): string {
    for (;;) {
      const code = randomRoomCode();
      if (!this.knows(code)) return code;
    }
  }
}
