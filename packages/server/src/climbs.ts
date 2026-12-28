import { floorReward } from '@ryujin/sim';
import type { Lineup } from '@ryujin/sim';
import type { Players } from './players.ts';
import type { FloorOutcome } from './protocol.ts';

const KEPT_FOR = 30 * 24 * 60 * 60 * 1000;

export interface Climb {
  battle: string;
  floor: number;
  climbers: { player: string; lineup: Lineup }[];
}

type Result = Omit<FloorOutcome, 'player'>;

export class Climbs {
  private readonly storage: DurableObjectStorage;
  private readonly sql: SqlStorage;
  private readonly players: Players;

  constructor(storage: DurableObjectStorage, players: Players) {
    this.storage = storage;
    this.sql = storage.sql;
    this.players = players;
  }

  pay({ battle, floor, climbers }: Climb): Record<string, FloorOutcome> {
    this.sql.exec('DELETE FROM shared_victories WHERE paid_at < ?', Date.now() - KEPT_FOR);
    const known = climbers.filter(({ player }) => this.sql.exec('SELECT 1 FROM players WHERE id = ?', player).toArray().length > 0);
    return Object.fromEntries(
      known.map(({ player, lineup }) => {
        const result = this.storage.transactionSync(() => this.paidFor(battle, player) ?? this.reward(battle, floor, player, lineup));
        return [player, { ...result, player: this.players.find(player) }];
      }),
    );
  }

  private paidFor(battle: string, player: string): Result | null {
    const [row] = this.sql.exec<{ outcome: string }>('SELECT outcome FROM shared_victories WHERE battle = ? AND player = ?', battle, player);
    return row ? (JSON.parse(row.outcome) as Result) : null;
  }

  private reward(battle: string, floor: number, player: string, lineup: Lineup): Result {
    const isFirst = !this.players.climbedBy(player).includes(floor);
    const reward = floorReward(floor, this.players.progressOf(player).rank, isFirst);
    if (isFirst) this.sql.exec('INSERT INTO climbs (player, floor, won_at) VALUES (?, ?, ?)', player, floor, Date.now());
    this.players.earn(player, lineup, reward);
    const result: Result = { floor, isFirst, ...reward, quests: this.players.settleQuests(player) };
    this.sql.exec('INSERT INTO shared_victories (battle, player, outcome, paid_at) VALUES (?, ?, ?, ?)', battle, player, JSON.stringify(result), Date.now());
    return result;
  }
}
