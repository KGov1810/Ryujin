import { describeCard, gainExperience, isDragonId, isReachable, parseHex, parseRecording, rewardOf, RULES, teamOf, teamSize } from '@ryujin/sim';
import type { DragonId, Fusions, Hex, Ranks, Recording, Reward } from '@ryujin/sim';
import { growDragon, replayExpedition } from './expedition.ts';
import type { Expedition } from './expedition.ts';
import { Refusal } from './http.ts';
import type { Players } from './players.ts';
import type { Outcome, Ticket } from './protocol.ts';
import type { Row } from './schema.ts';
import { randomSeed } from './secrets.ts';

const KEPT_BATTLES = 20;

interface ExpeditionRow extends Row {
  q: number;
  r: number;
  seed: number;
  ranks: string;
  fusions: string;
  outcome: string | null;
}

interface Result extends Reward {
  won: boolean;
}

export class Battles {
  private readonly storage: DurableObjectStorage;
  private readonly sql: SqlStorage;
  private readonly players: Players;

  constructor(storage: DurableObjectStorage, players: Players) {
    this.storage = storage;
    this.sql = storage.sql;
    this.players = players;
  }

  start(player: string, body: Record<string, unknown>): Ticket {
    this.assertRules(body['rules']);
    const hex = parseHex(body['hex']);
    const team = body['team'];
    if (!hex || !Array.isArray(team) || !team.every(isDragonId)) throw new Refusal(422, 'request');
    if (!this.canExplore(player, hex)) throw new Refusal(409, 'unreachable');
    const ticket: Ticket = { id: crypto.randomUUID(), seed: randomSeed(), ...this.lineUp(player, team), hex };
    this.sql.exec('INSERT INTO expeditions (id, player, q, r, seed, ranks, fusions, started_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', ticket.id, player, hex.q, hex.r, ticket.seed, JSON.stringify(ticket.ranks), JSON.stringify(ticket.fusions), Date.now());
    this.sql.exec('DELETE FROM expeditions WHERE player = ?1 AND id NOT IN (SELECT id FROM expeditions WHERE player = ?1 ORDER BY started_at DESC, rowid DESC LIMIT ?2)', player, KEPT_BATTLES);
    this.sql.exec('UPDATE players SET team = ? WHERE id = ?', JSON.stringify(team), player);
    return ticket;
  }

  finish(player: string, id: string, body: Record<string, unknown>): Outcome {
    const [row] = this.sql.exec<ExpeditionRow>('SELECT q, r, seed, ranks, fusions, outcome FROM expeditions WHERE id = ? AND player = ?', id, player);
    if (!row) throw new Refusal(404, 'battle');
    if (row.outcome) return this.describeOutcome(player, JSON.parse(row.outcome) as Result);
    this.assertRules(body['rules']);
    const recording = parseRecording(body['recording']);
    if (!recording) throw new Refusal(422, 'request');
    const { q, r, seed, ranks, fusions } = row;
    return this.settle(player, id, { hex: { q, r }, seed, ranks: JSON.parse(ranks) as Ranks, fusions: JSON.parse(fusions) as Fusions }, recording);
  }

  private lineUp(player: string, team: DragonId[]): { ranks: Ranks; fusions: Fusions } {
    const { rank } = this.players.progressOf(player);
    const chosen = this.players.dragonsOf(player).filter(({ id }) => team.includes(id));
    if (team.length === 0 || team.length > teamSize(rank) || chosen.length !== team.length) throw new Refusal(409, 'team');
    return {
      ranks: Object.fromEntries(chosen.map((dragon) => [dragon.id, dragon.rank])),
      fusions: Object.fromEntries(chosen.map((dragon) => [dragon.id, dragon.fusions])),
    };
  }

  private settle(player: string, id: string, expedition: Expedition, recording: Recording): Outcome {
    const { hex, ranks } = expedition;
    const battle = replayExpedition(expedition, recording);
    const won = battle.status === 'won';
    return this.storage.transactionSync(() => {
      const fresh = won && this.canExplore(player, hex);
      const result: Result = { won, ...(fresh ? rewardOf(describeCard(hex), battle) : { experience: 0, shards: 0, challenge: false }) };
      if (fresh) {
        this.sql.exec('INSERT INTO victories (player, q, r, won_at) VALUES (?, ?, ?, ?)', player, hex.q, hex.r, Date.now());
        this.reward(player, teamOf(ranks), result);
      }
      this.sql.exec('UPDATE expeditions SET outcome = ? WHERE id = ?', JSON.stringify(result), id);
      return this.describeOutcome(player, result);
    });
  }

  private reward(player: string, team: DragonId[], { experience, shards }: Reward): void {
    const progress = gainExperience(this.players.progressOf(player), experience);
    this.sql.exec('UPDATE players SET rank = ?, experience = ?, shards = shards + ? WHERE id = ?', progress.rank, progress.experience, shards, player);
    for (const dragon of this.players.dragonsOf(player)) {
      const next = growDragon(dragon, team.includes(dragon.id) ? experience : 0, progress.rank);
      this.sql.exec('UPDATE dragons SET rank = ?, experience = ? WHERE player = ? AND dragon = ?', next.rank, next.experience, player, dragon.id);
    }
  }

  private describeOutcome(player: string, result: Result): Outcome {
    return { ...result, player: this.players.find(player) };
  }

  private canExplore(player: string, hex: Hex): boolean {
    return isReachable(hex, (cell) => this.players.hasWon(player, cell));
  }

  private assertRules(rules: unknown): void {
    if (rules !== RULES) throw new Refusal(409, 'outdated');
  }
}
