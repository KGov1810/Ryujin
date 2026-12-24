import type { Rarity } from '@ryujin/sim';
import { climbs, lightsOf } from './summon-texts.ts';

export type Moment =
  | { phase: 'rest' | 'calling'; time: number }
  | { phase: 'climb'; time: number; rarity: Rarity; isFirst: boolean }
  | { phase: 'reveal'; time: number; rarity: Rarity }
  | { phase: 'haul'; time: number };

export interface Shot {
  advance: number;
  cross: number;
  from: Rarity | null;
  to: Rarity | null;
  blend: number;
  light: number;
  lanterns: number;
  tint: number;
  veil: number;
}

const WALK = 800;
const CROSSING = 620;
const TURN = 650;
const FADE = 400;
const HUSH_BEFORE_BURST = 620;
const LEGENDARY_HUSH = 420;
const HUSHED_LIGHT = 0.08;
const HAUL_VEIL = 0.4;

const WIDE: Readonly<Shot> = { advance: 0, cross: 0, from: null, to: null, blend: 0, light: 1, lanterns: 1, tint: 0, veil: 0 };
const FRONT: Readonly<Shot> = { ...WIDE, advance: 1 };
const HAUL: Readonly<Shot> = { ...FRONT, cross: 1, light: 0, veil: HAUL_VEIL };

const progress = (elapsed: number, duration: number): number => Math.min(1, Math.max(0, elapsed / duration));
const easeIn = (share: number): number => share * share;
const easeOut = (share: number): number => 1 - easeIn(1 - share);

function climbShot(time: number, rarity: Rarity, isFirst: boolean): Shot {
  const lit = lightsOf(rarity).filter((colour) => climbs[colour].light <= time);
  const to = lit.at(-1) ?? null;
  const hush = rarity === 'legendary' ? easeIn(progress(time - (climbs[rarity].burst - HUSH_BEFORE_BURST), LEGENDARY_HUSH)) : 0;
  return {
    ...FRONT,
    advance: isFirst ? easeOut(progress(time, WALK)) : 1,
    from: lit.at(-2) ?? null,
    to,
    blend: to ? progress(time - climbs[to].light, TURN) : 0,
    light: 1 - (1 - HUSHED_LIGHT) * hush,
    lanterns: 1 - hush,
    veil: isFirst ? 0 : 1 - progress(time, FADE),
  };
}

function revealShot(time: number, rarity: Rarity): Shot {
  const share = progress(time, CROSSING);
  return { ...FRONT, cross: easeIn(share), to: rarity, blend: 1, lanterns: rarity === 'legendary' ? 0 : 1, tint: share };
}

export function shotAt(moment: Moment, isCalm: boolean): Shot {
  const time = isCalm ? Infinity : moment.time;
  switch (moment.phase) {
    case 'rest':
      return { ...WIDE, veil: 1 - progress(time, FADE) };
    case 'calling':
      return { ...WIDE };
    case 'climb':
      return isCalm ? { ...FRONT } : climbShot(time, moment.rarity, moment.isFirst);
    case 'reveal':
      return revealShot(time, moment.rarity);
    case 'haul':
      return { ...HAUL };
  }
}
