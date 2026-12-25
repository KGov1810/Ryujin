import type { Below } from './gacha.ts';
import type { Hex } from './hex.ts';
import { arrivals } from './threats.ts';
import { describeCard, effortOf } from './world.ts';

export const eventIds = ['wanderer', 'rain', 'spirits', 'training'] as const;

export type EventId = (typeof eventIds)[number];

export interface DailyEvent {
  hex: Hex;
  event: EventId;
}

export const EVENTS_PER_DAY = 2;
export const RAIN_SHARDS = 2;
export const TRAINING_EXPERIENCE = 2;

export const isEventId = (value: unknown): value is EventId => eventIds.some((id) => id === value);

export function drawEvents(places: readonly Hex[], rank: number, team: number, below: Below): DailyEvent[] {
  const left = [...places];
  const kinds = [...eventIds];
  const events: DailyEvent[] = [];
  while (left.length > 0 && events.length < EVENTS_PER_DAY) {
    const { hex, difficulty, den } = describeCard(left.splice(below(left.length), 1)[0]!);
    if (den || effortOf(difficulty, rank, team) === 'brutal') continue;
    const fitting = kinds.filter((id) => id !== 'wanderer' || difficulty >= arrivals.huntsman);
    const event = fitting[below(fitting.length)]!;
    kinds.splice(kinds.indexOf(event), 1);
    events.push({ hex, event });
  }
  return events;
}
