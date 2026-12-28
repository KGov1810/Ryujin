import type { Rarity } from '@ryujin/sim';
import { clamp, easeOut, flights, hatchAt, knocksOf, mix, smooth, waits } from './hatch-shots.ts';

export type Moment =
  | { phase: 'rest'; time: number }
  | { phase: 'climb' | 'flight'; time: number; rarity: Rarity; isFirst: boolean }
  | { phase: 'reveal'; time: number; rarity: Rarity }
  | { phase: 'haul'; time: number };

export interface Doors {
  ajar: number;
  swing: number;
  hits: readonly number[];
  hush: number;
  seal: number;
}

export interface Opening {
  rarity: Rarity;
  time: number;
  head: number;
}

export interface Shot {
  advance: number;
  cross: number;
  near: number;
  from: Rarity | null;
  to: Rarity | null;
  blend: number;
  light: number;
  lanterns: number;
  tint: number;
  veil: number;
  doors: Doors;
  opening: Opening | null;
}

export const HASTE = 0.4;
export const HIT = 1300;
const KNOCKS = 5;
const WALK = 800;
const FADE = 400;
const STIR = 1350;
const HAUL_VEIL = 0.4;
const STILL = 1_000_000;

const CLOSED: Doors = { ajar: 0, swing: 0, hits: Array.from({ length: KNOCKS }, () => 0), hush: 0, seal: -1 };
const WIDE: Readonly<Shot> = { advance: 0, cross: 0, near: 1, from: null, to: null, blend: 0, light: 0, lanterns: 1, tint: 0, veil: 0, doors: CLOSED, opening: null };
const FRONT: Readonly<Shot> = { ...WIDE, advance: 1 };
const HAUL: Readonly<Shot> = { ...FRONT, cross: 1 };

export const paceOf = (isFirst: boolean): number => (isFirst ? 1 : HASTE);

export const settledOf = ({ rarity, time }: { rarity: Rarity; time: number }): number => smooth(-150, 700, time - flights[rarity]);

const progress = (elapsed: number, duration: number): number => clamp(elapsed / duration);
const walk = (time: number): number => 1 - (1 - progress(time, WALK)) ** 2;

function gapAt(time: number, knocks: number[], strain: number): number {
  const held = knocks.reduce((sum, knock) => sum + 0.19 * smooth(0, 260, time - knock), 0);
  const jolt = knocks.reduce((sum, knock, step) => sum + (0.8 + 0.12 * step) * Math.exp((knock - time) / 150) * Math.abs(Math.cos((time - knock) / 105)), 0);
  const stir = 0.18 * smooth(250, 0, Math.abs(time - STIR));
  const quiver = strain * (0.55 + 0.2 * Math.sin(time / 19)) + held * 0.12 * Math.sin(time / 47);
  return Math.max(0, held + jolt + stir + quiver);
}

function storyAt(time: number, rarity: Rarity): Shot {
  const { burst, seal, before, colour, blend, strain, hush, lanterns, near, glow, head } = hatchAt(time, rarity);
  const isOpen = burst >= 0;
  const knocks = knocksOf(rarity).filter((knock) => knock <= time);
  const ajar = isOpen ? 0 : gapAt(time, knocks, strain) * (1 - hush);
  const settled = settledOf({ rarity, time: burst });
  const leak = knocks.length > 0 ? Math.min(1.1, 0.1 + ajar * 0.62) * (1 - hush) : 0;
  return {
    ...FRONT,
    near,
    from: before,
    to: colour,
    blend,
    light: isOpen ? mix(Math.min(1.5, glow * 1.5), 0.75, settled) : leak,
    lanterns,
    tint: isOpen ? 0.85 * smooth(0, 900, burst) : 0,
    doors: {
      ajar,
      swing: isOpen ? 1 - Math.exp(-burst / 95) * Math.cos(burst / 150) : 0,
      hits: CLOSED.hits.map((_, step) => (knocks[step] === undefined ? 0 : 1 - progress(time - knocks[step], HIT))),
      hush,
      seal: seal < 0 ? -1 : seal,
    },
    opening: isOpen ? { rarity, time: burst, head } : null,
  };
}

export function shotAt(moment: Moment, isCalm: boolean): Shot {
  const time = isCalm ? STILL : moment.time;
  switch (moment.phase) {
    case 'rest':
      return { ...WIDE, veil: 1 - progress(time, FADE) };
    case 'climb': {
      if (isCalm) return { ...FRONT };
      const { rarity, isFirst } = moment;
      return { ...storyAt(time / paceOf(isFirst), rarity), advance: isFirst ? walk(time) : 1, veil: isFirst ? 0 : 1 - progress(time, FADE) };
    }
    case 'flight':
      return storyAt(waits[moment.rarity] + time / paceOf(moment.isFirst), moment.rarity);
    case 'reveal':
      return storyAt(waits[moment.rarity] + flights[moment.rarity] + time, moment.rarity);
    case 'haul':
      return { ...HAUL, veil: mix(1, HAUL_VEIL, easeOut(progress(time, FADE))) };
  }
}
