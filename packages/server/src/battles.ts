import { describeCard, formatFingerprint, gainExperience, isDragonId, isEventId, isReachable, parseHex, parseRecording, RULES, sameHex, soulOf, teamOf, teamSize, withBonus } from '@ryujin/sim';
import type { DragonId, EventId, Fusions, Hex, Ranks, Recording, Reward, Souls } from '@ryujin/sim';
import { gainsOf, growDragon, replayExpedition } from './expedition.ts';
import type { Expedition, Gains } from './expedition.ts';
import { Refusal } from './http.ts';
import type { Players } from './players.ts';
import type { Outcome, QuestStep, Ticket } from './protocol.ts';
import type { Row } from './schema.ts';
import { randomBelow, randomSeed } from './secrets.ts';
import { giveSealedSoul } from './souls.ts';

const KEPT_BATTLES = 200;

interface ExpeditionRow extends Row {
  q: number;
  r: number;
  seed: number;
  ranks: string;
  fusions: string;
  souls: string;
  event: EventId | null;
  outcome: string | null;
}

interface Result extends Gains {
  won: boolean;
  quests: QuestStep[];
}

const NOTHING: Result = { won: false, soul: false, event: null, experience: 0, shards: 0, challenge: false, quests: [] };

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
    this.players.assertTaught(player);
    const hex = parseHex(body['hex']);
    const { team, event = null } = body;
    if (!hex || !Array.isArray(team) || !team.every(isDragonId) || (event !== null && !isEventId(event))) throw new Refusal(422, 'request');
    if (!this.canExplore(player, hex)) throw new Refusal(409, 'unreachable');
    if (event !== this.eventOn(player, hex)) throw new Refusal(409, 'event');
    const ticket: Ticket = { id: crypto.randomUUID(), seed: randomSeed(), ...this.lineUp(player, team), hex, event };
    this.sql.exec('INSERT INTO expeditions (id, player, q, r, seed, ranks, fusions, souls, event, started_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', ticket.id, player, hex.q, hex.r, ticket.seed, JSON.stringify(ticket.ranks), JSON.stringify(ticket.fusions), JSON.stringify(ticket.souls), event, Date.now());
    this.sql.exec('DELETE FROM expeditions WHERE player = ?1 AND id NOT IN (SELECT id FROM expeditions WHERE player = ?1 ORDER BY started_at DESC, rowid DESC LIMIT ?2)', player, KEPT_BATTLES);
    this.sql.exec('UPDATE players SET team = ? WHERE id = ?', JSON.stringify(team), player);
    return ticket;
  }

  finish(player: string, id: string, body: Record<string, unknown>): Outcome {
    const [row] = this.sql.exec<ExpeditionRow>('SELECT q, r, seed, ranks, fusions, souls, event, outcome FROM expeditions WHERE id = ? AND player = ?', id, player);
    if (!row) throw new Refusal(404, 'battle');
    if (row.outcome) return this.describeOutcome(player, { ...NOTHING, ...(JSON.parse(row.outcome) as Partial<Result>) });
    this.assertRules(body['rules']);
    const recording = parseRecording(body['recording']);
    if (!recording) throw new Refusal(422, 'request');
    const { q, r, seed, ranks, fusions, souls, event } = row;
    return this.settle(player, id, { hex: { q, r }, seed, ranks: JSON.parse(ranks) as Ranks, fusions: JSON.parse(fusions) as Fusions, souls: JSON.parse(souls) as Souls, event }, recording);
  }

  private lineUp(player: string, team: DragonId[]): Pick<Ticket, 'ranks' | 'fusions' | 'souls'> {
    const { rank } = this.players.progressOf(player);
    const chosen = this.players.dragonsOf(player).filter(({ id }) => team.includes(id));
    if (team.length === 0 || team.length > teamSize(rank) || chosen.length !== team.length) throw new Refusal(409, 'team');
    return {
      ranks: Object.fromEntries(chosen.map((dragon) => [dragon.id, dragon.rank])),
      fusions: Object.fromEntries(chosen.map((dragon) => [dragon.id, dragon.fusions])),
      souls: Object.fromEntries(this.players.soulsOf(player).flatMap(({ dragon, soul }) => (dragon && team.includes(dragon) ? [[dragon, soul]] : []))),
    };
  }

  private settle(player: string, id: string, expedition: Expedition, recording: Recording): Outcome {
    const { hex } = expedition;
    const battle = replayExpedition(expedition, recording);
    const won = battle.status === 'won';
    if (!won) console.warn(`Battle ${id} was sent as a victory but replays as ${battle.status} at wave ${battle.wave} (${formatFingerprint(battle.fingerprint)})`);
    return this.storage.transactionSync(() => {
      const fresh = won && this.canExplore(player, hex);
      const result: Result = { ...NOTHING, won, ...(fresh ? gainsOf(expedition, battle, randomBelow) : {}) };
      this.record(id, result);
      if (fresh) {
        this.players.prepareQuests(player);
        this.sql.exec('INSERT INTO victories (player, q, r, won_at, won_event, won_challenge) VALUES (?, ?, ?, ?, ?, ?)', player, hex.q, hex.r, Date.now(), expedition.event, Number(result.challenge));
        this.reward(player, expedition, result);
        if (result.soul) giveSealedSoul(this.sql, player);
        result.quests = this.players.advanceQuests(player, battle, describeCard(hex, expedition.event));
        this.record(id, result);
      }
      return this.describeOutcome(player, result);
    });
  }

  private record(id: string, result: Result): void {
    this.sql.exec('UPDATE expeditions SET outcome = ? WHERE id = ?', JSON.stringify(result), id);
  }

  private reward(player: string, expedition: Expedition, { experience, shards }: Reward): void {
    const team = teamOf(expedition.ranks);
    const progress = gainExperience(this.players.progressOf(player), experience);
    this.sql.exec('UPDATE players SET rank = ?, experience = ?, shards = shards + ? WHERE id = ?', progress.rank, progress.experience, shards, player);
    for (const dragon of this.players.dragonsOf(player)) {
      const next = growDragon(dragon, team.includes(dragon.id) ? withBonus(experience, soulOf(expedition, dragon.id).learning ?? 0) : 0, progress.rank);
      this.sql.exec('UPDATE dragons SET rank = ?, experience = ? WHERE player = ? AND dragon = ?', next.rank, next.experience, player, dragon.id);
    }
  }

  private describeOutcome(player: string, result: Result): Outcome {
    return { ...result, player: this.players.find(player) };
  }

  private canExplore(player: string, hex: Hex): boolean {
    return isReachable(hex, (cell) => this.players.hasWon(player, cell));
  }

  private eventOn(player: string, hex: Hex): EventId | null {
    return this.players.eventsOf(player).find((daily) => sameHex(daily.hex, hex))?.event ?? null;
  }

  private assertRules(rules: unknown): void {
    if (rules !== RULES) throw new Refusal(409, 'outdated');
  }
}
