import { DAILY_SHARDS, drawQuests, FULL_DAY_SHARDS, isDone, progressIn, quests, QUESTS_PER_DAY, questShards } from '@ryujin/sim';
import type { Battle, Card, DailyId, DragonId, Feats, QuestContext } from '@ryujin/sim';
import type { DailyProgress, QuestLog, QuestStep } from './protocol.ts';
import type { Row } from './schema.ts';
import { randomBelow } from './secrets.ts';
import { giveSealedSoul } from './souls.ts';

interface DailyRow extends Row {
  id: DailyId;
  dragon: DragonId | null;
  goal: number;
  difficulty: number;
  progress: number;
}

const FULL_DAY: QuestStep = { id: 'full-day', progress: QUESTS_PER_DAY, goal: QUESTS_PER_DAY, shards: FULL_DAY_SHARDS, souls: 0 };

const isFinished = ({ progress, goal }: Pick<DailyProgress, 'progress' | 'goal'>): boolean => progress === goal;

export class QuestBook {
  private readonly sql: SqlStorage;

  constructor(sql: SqlStorage) {
    this.sql = sql;
  }

  prepare(player: string, today: number, lowest: number, contextOf: () => QuestContext): void {
    const { day } = this.sql.exec<{ day: number | null }>('SELECT quests_day AS day FROM players WHERE id = ?', player).one();
    if (day === today) {
      this.sql.exec('UPDATE daily_quests SET difficulty = ?1 WHERE player = ?2 AND difficulty > ?1', lowest, player);
      return;
    }
    this.sql.exec('DELETE FROM daily_quests WHERE player = ?', player);
    for (const { id, goal, dragon, difficulty } of drawQuests(contextOf(), randomBelow)) this.sql.exec('INSERT INTO daily_quests (player, quest, dragon, goal, difficulty) VALUES (?, ?, ?, ?, ?)', player, id, dragon, goal, difficulty);
    this.sql.exec('UPDATE players SET quests_day = ? WHERE id = ?', today, player);
  }

  advance(player: string, battle: Battle, card: Card): QuestStep[] {
    const before = this.dailyOf(player);
    const after = before.map((quest) => ({ ...quest, progress: Math.min(quest.goal, quest.progress + progressIn(quest, battle, card)) }));
    const moved = after.filter(({ progress }, i) => progress > before[i]!.progress);
    for (const { id, progress } of moved) this.sql.exec('UPDATE daily_quests SET progress = ? WHERE player = ? AND quest = ?', progress, player, id);
    const [known, done] = [before, after].map((daily) => daily.filter(isFinished).length) as [number, number];
    this.pay(player, done - known, questShards(done) - questShards(known));
    const steps = moved.map(({ id, progress, goal }) => ({ id, progress, goal, shards: progress === goal ? DAILY_SHARDS : 0, souls: 0 }));
    return done === QUESTS_PER_DAY && done > known ? [...steps, FULL_DAY] : steps;
  }

  settle(player: string, feats: Feats): QuestStep[] {
    const known = new Set(this.doneBy(player));
    const steps = quests.filter((quest) => !known.has(quest.id) && isDone(quest, feats)).map(({ id, goal, shards, souls }) => ({ id, progress: goal, goal, shards, souls }));
    for (const { id, souls } of steps) {
      this.sql.exec('INSERT INTO done_quests (player, quest, done_at) VALUES (?, ?, ?)', player, id, Date.now());
      for (let i = 0; i < souls; i++) giveSealedSoul(this.sql, player);
    }
    this.pay(player, steps.length, steps.reduce((sum, { shards }) => sum + shards, 0));
    return steps;
  }

  describe(player: string, feats: Feats): QuestLog {
    const news = this.sql.exec<{ count: number; shards: number }>('SELECT quests_news AS count, quests_news_shards AS shards FROM players WHERE id = ?', player).one();
    return { daily: this.dailyOf(player), feats, done: this.doneBy(player), news };
  }

  forgetNews(player: string): void {
    this.sql.exec('UPDATE players SET quests_news = 0, quests_news_shards = 0 WHERE id = ?', player);
  }

  private pay(player: string, count: number, shards: number): void {
    if (count > 0) this.sql.exec('UPDATE players SET shards = shards + ?1, quests_news_shards = quests_news_shards + ?1, quests_news = quests_news + ?2 WHERE id = ?3', shards, count, player);
  }

  private dailyOf(player: string): DailyProgress[] {
    return this.sql.exec<DailyRow>('SELECT quest AS id, dragon, goal, difficulty, progress FROM daily_quests WHERE player = ? ORDER BY rowid', player).toArray();
  }

  private doneBy(player: string): string[] {
    return this.sql.exec<{ quest: string }>('SELECT quest FROM done_quests WHERE player = ? ORDER BY rowid', player).toArray().map(({ quest }) => quest);
  }
}
