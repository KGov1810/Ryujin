import type { Target } from '../scene/shrine.ts';
import type { Moment } from '../ui/summon-shots.ts';

type Dated<M> = M extends { time: number } ? Omit<M, 'time'> & { since: number } : never;

export interface SummonView {
  visit: number;
  isPlaying: boolean;
  isCalling: boolean;
  isCovered: boolean;
  moment: Dated<Moment> | null;
  wide: Target;
  front: Target;
}

export interface View {
  summon: SummonView | null;
  isHidden: boolean;
}

export const nothing: View = { summon: null, isHidden: false };

export function dated(moment: Moment, now: number): Dated<Moment> {
  const { time, ...rest } = moment;
  return { ...rest, since: Math.round(performance.timeOrigin + now - time) } as Dated<Moment>;
}

export function undated(moment: Dated<Moment>, now: number): Moment {
  const { since, ...rest } = moment;
  return { ...rest, time: Math.max(0, performance.timeOrigin + now - since) } as Moment;
}
