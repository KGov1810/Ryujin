import { bestFloor, describeCard, dragons, drawEvents, gainExperience, lowestDifficulty, reachablePlaces, sameHex, soulOf, starterIds, teamOf, teamSize, withBonus } from '@ryujin/sim';
import type { Battle, Card, DailyEvent, DragonId, EventId, Feats, Hex, LessonStep, Lineup, Progress, Reward, TipId } from '@ryujin/sim';
import { dayOf, timeLeft } from './calendar.ts';
import { growDragon } from './expedition.ts';
import { Refusal } from './http.ts';
import type { Guest } from './lobby.ts';
import type { DragonProgress, Friend, OwnedSoul, Player, QuestLog, QuestStep } from './protocol.ts';
import { QuestBook } from './quests.ts';
import type { Row } from './schema.ts';
import { randomBelow } from './secrets.ts';
import { wheelOf } from './wheel.ts';

interface PlayerRow extends Row {
  name: string;
  rank: number;
  experience: number;
  shards: number;
  team: string | null;
  lesson: LessonStep | null;
  tips: string | null;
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

interface VictoryRow extends Row {
  q: number;
  r: number;
  event: EventId | null;
  challenge: number | null;
}

interface FriendRow extends Row {
  name: string;
  rank: number;
  q: number | null;
  r: number | null;
}

const openTo = (won: readonly (readonly [number, number])[]): Hex[] => reachablePlaces(won.map(([q, r]) => ({ q, r })));

export class Players {
  private readonly storage: DurableObjectStorage;
  private readonly sql: SqlStorage;
  private readonly quests: QuestBook;

  constructor(storage: DurableObjectStorage) {
    this.storage = storage;
    this.sql = storage.sql;
    this.quests = new QuestBook(storage.sql);
  }

  find(id: string): Player {
    const won = this.victoriesOf(id);
    const quests = this.storage.transactionSync(() => this.questsOf(id, won));
    const { name, rank, experience, shards, team, lesson, tips } = this.sql.exec<PlayerRow>('SELECT name, rank, experience, shards, team, lesson, tips FROM players WHERE id = ?', id).one();
    return {
      name,
      rank,
      experience,
      shards,
      dragons: this.dragonsOf(id),
      team: team ? (JSON.parse(team) as DragonId[]) : [...starterIds],
      sealed: this.sql.exec<{ total: number }>('SELECT count(*) AS total FROM souls WHERE player = ? AND soul IS NULL', id).one().total,
      souls: this.soulsOf(id),
      won,
      events: this.eventsOf(id),
      quests,
      lesson,
      tips: tips ? (JSON.parse(tips) as TipId[]) : [],
      eventsEndIn: timeLeft(Date.now()),
      ...(lesson === null ? { wheel: wheelOf(this.sql, id) } : {}),
    };
  }

  progressOf(player: string): Progress {
    return this.sql.exec<Progress & Row>('SELECT rank, experience FROM players WHERE id = ?', player).one();
  }

  nameplateOf(player: string): Guest {
    const { name, rank } = this.sql.exec<{ name: string; rank: number }>('SELECT name, rank FROM players WHERE id = ?', player).one();
    return { id: player, name, rank, best: bestFloor(this.climbedBy(player)) };
  }

  climbedBy(player: string): number[] {
    return this.sql.exec<{ floor: number }>('SELECT floor FROM climbs WHERE player = ? ORDER BY floor', player).toArray().map(({ floor }) => floor);
  }

  earn(player: string, lineup: Pick<Lineup, 'ranks' | 'souls'>, { experience, shards }: Pick<Reward, 'experience' | 'shards'>): void {
    const team = teamOf(lineup.ranks);
    const progress = gainExperience(this.progressOf(player), experience);
    this.sql.exec('UPDATE players SET rank = ?, experience = ?, shards = shards + ? WHERE id = ?', progress.rank, progress.experience, shards, player);
    for (const dragon of this.dragonsOf(player)) {
      const next = growDragon(dragon, team.includes(dragon.id) ? withBonus(experience, soulOf(lineup, dragon.id).learning ?? 0) : 0, progress.rank);
      this.sql.exec('UPDATE dragons SET rank = ?, experience = ? WHERE player = ? AND dragon = ?', next.rank, next.experience, player, dragon.id);
    }
  }

  lineUp(player: string, team: DragonId[]): Lineup {
    const { rank } = this.progressOf(player);
    const chosen = this.dragonsOf(player).filter(({ id }) => team.includes(id));
    if (team.length === 0 || team.length > teamSize(rank) || chosen.length !== team.length) throw new Refusal(409, 'team');
    return {
      ranks: Object.fromEntries(chosen.map((dragon) => [dragon.id, dragon.rank])),
      fusions: Object.fromEntries(chosen.map((dragon) => [dragon.id, dragon.fusions])),
      souls: Object.fromEntries(this.soulsOf(player).flatMap(({ dragon, soul }) => (dragon && team.includes(dragon) ? [[dragon, soul]] : []))),
    };
  }

  assertTaught(player: string): void {
    if (this.lessonOf(player) !== null) throw new Refusal(422, 'request');
  }

  lessonOf(player: string): LessonStep | null {
    return this.sql.exec<{ lesson: LessonStep | null }>('SELECT lesson FROM players WHERE id = ?', player).one().lesson;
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

  eventsOf(player: string, fought?: Hex): DailyEvent[] {
    if (this.lessonOf(player) !== null) return [];
    const today = dayOf(Date.now());
    const { rank, day } = this.sql.exec<{ rank: number; day: number | null }>('SELECT rank, events_day AS day FROM players WHERE id = ?', player).one();
    if (day !== today) this.prepareEvents(player, rank, today, fought ?? this.lastFoughtBy(player));
    const rows = this.sql.exec<EventRow>('SELECT q, r, event FROM events LEFT JOIN victories USING (player, q, r) WHERE player = ? AND won_at IS NULL ORDER BY events.rowid', player).toArray();
    return rows.map(({ q, r, event }) => ({ hex: { q, r }, event }));
  }

  prepareQuests(player: string, fought?: Hex, won: readonly (readonly [number, number])[] = this.victoriesOf(player)): void {
    if (this.lessonOf(player) !== null) return;
    const { rank } = this.progressOf(player);
    const difficulty = lowestDifficulty(rank, openTo(won).map((hex) => describeCard(hex).difficulty));
    this.quests.prepare(player, dayOf(Date.now()), difficulty, () => ({ rank, difficulty, owned: this.dragonsOf(player).map(({ id }) => id), events: this.eventsOf(player, fought) }));
  }

  advanceQuests(player: string, battle: Battle, card: Card): QuestStep[] {
    return [...this.quests.advance(player, battle, card), ...this.settleQuests(player)];
  }

  settleQuests(player: string): QuestStep[] {
    return this.quests.settle(player, this.featsOf(player));
  }

  seeQuests(player: string): Player {
    this.quests.forgetNews(player);
    return this.find(player);
  }

  private questsOf(player: string, won: readonly [number, number][]): QuestLog {
    const feats = this.featsOf(player);
    this.prepareQuests(player, undefined, won);
    this.quests.settle(player, feats);
    return this.quests.describe(player, feats);
  }

  private featsOf(player: string): Feats {
    const cards = this.sql.exec<VictoryRow>('SELECT q, r, won_event AS event, won_challenge AS challenge FROM victories WHERE player = ?', player).toArray().map(({ q, r, event, challenge }) => ({ ...describeCard({ q, r }), event, challenge }));
    const hunts = cards.filter(({ den, event }) => den || event === 'wanderer');
    const owned = this.dragonsOf(player);
    const fusionsOf = (rarity: 'rare' | 'epic'): number => owned.filter(({ id }) => dragons[id].rarity === rarity).reduce((sum, { fusions }) => sum + fusions, 0);
    const { souls, kinds } = this.sql.exec<{ souls: number; kinds: number }>('SELECT count(soul) AS souls, count(DISTINCT soul) AS kinds FROM souls WHERE player = ?', player).one();
    return {
      lesson: Number(this.lessonOf(player) === null),
      reach: Math.max(0, ...cards.map(({ difficulty }) => difficulty)),
      rank: this.progressOf(player).rank,
      won: cards.length,
      hunts: hunts.length,
      events: cards.filter(({ event }) => event).length,
      challenges: cards.filter(({ challenge }) => challenge).length,
      dragons: owned.length,
      stars: Math.max(0, ...owned.map(({ fusions }) => fusions)),
      rare: fusionsOf('rare'),
      epic: fusionsOf('epic'),
      souls,
      kinds,
      bosses: [...new Set(hunts.map(({ biome }) => biome))],
      climbed: this.climbedBy(player),
      lands: Object.fromEntries(Object.entries(Object.groupBy(cards, ({ biome }) => biome)).map(([biome, here]) => [biome, here.length])),
    };
  }

  private lastFoughtBy(player: string): Hex | undefined {
    return this.sql.exec<Hex & Row>('SELECT q, r FROM expeditions WHERE player = ? ORDER BY started_at DESC, rowid DESC LIMIT 1', player).toArray()[0];
  }

  private prepareEvents(player: string, rank: number, today: number, fought?: Hex): void {
    const places = openTo(this.victoriesOf(player)).filter((hex) => !fought || !sameHex(hex, fought));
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
