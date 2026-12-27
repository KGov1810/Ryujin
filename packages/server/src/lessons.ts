import { drawCompanion, isLessonStep, isTipId, LESSON_DRAWS, tipIds } from '@ryujin/sim';
import type { LessonStep } from '@ryujin/sim';
import { Refusal } from './http.ts';
import type { Players } from './players.ts';
import type { Player, Summoning } from './protocol.ts';
import { randomBelow } from './secrets.ts';
import type { Summons } from './summons.ts';

const LAST_STEP = LESSON_DRAWS.length - 1;

const summonOf = (step: LessonStep): string => `lesson-${step}`;

export function beginLessons(sql: SqlStorage, player: string): void {
  sql.exec("UPDATE players SET lesson = 0, team = '[]', tips = ? WHERE id = ?", JSON.stringify(tipIds), player);
}

export class Lessons {
  private readonly storage: DurableObjectStorage;
  private readonly sql: SqlStorage;
  private readonly players: Players;
  private readonly summons: Summons;

  constructor(storage: DurableObjectStorage, players: Players, summons: Summons) {
    this.storage = storage;
    this.sql = storage.sql;
    this.players = players;
    this.summons = summons;
  }

  take(player: string, { step }: Record<string, unknown>): Summoning {
    if (!isLessonStep(step)) throw new Refusal(422, 'request');
    return this.storage.transactionSync(() => {
      const current = this.players.lessonOf(player);
      if (current !== null && step > current) throw new Refusal(422, 'request');
      if (step === current) this.advance(player, step);
      return { player: this.players.find(player), draws: this.summons.drawsOf(player, summonOf(step)) };
    });
  }

  hideTip(player: string, { tip }: Record<string, unknown>): Player {
    if (!isTipId(tip)) throw new Refusal(422, 'request');
    const left = this.players.find(player).tips.filter((id) => id !== tip);
    this.sql.exec('UPDATE players SET tips = ? WHERE id = ?', JSON.stringify(left), player);
    return this.players.find(player);
  }

  private advance(player: string, step: LessonStep): void {
    const team = this.players.dragonsOf(player).map(({ id }) => id);
    for (let i = 0; i < LESSON_DRAWS[step]; i++) {
      const dragon = drawCompanion(team, randomBelow);
      team.push(dragon);
      this.sql.exec('INSERT INTO dragons (player, dragon) VALUES (?, ?)', player, dragon);
      this.sql.exec("INSERT INTO draws (player, summon, dragon, fate, shards, drawn_at) VALUES (?, ?, ?, 'new', 0, ?)", player, summonOf(step), dragon, Date.now());
    }
    this.sql.exec('UPDATE players SET lesson = ?, team = ? WHERE id = ?', step < LAST_STEP ? step + 1 : null, JSON.stringify(team), player);
  }
}
