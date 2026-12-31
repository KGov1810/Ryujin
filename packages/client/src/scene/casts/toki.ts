import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf, MANY, QUARTER } from './ground.ts';
import type { Spell } from './spell.ts';

const CYAN = '#8ff0ff';
const PALE = ['#e8fbff', '#b4ecfb'];
const FROST = '#c4ecff';

const HALVES = [0, Math.PI];
const HOURS = 12;
const TICK = 0.1;
const TURNS = [0, 1, 2, 3] as const;
const LEVEL = 0.16;
const STOP = 0.55;
const HELD = 1.7;

export interface Dial {
  radius: number;
  hours: number;
  width: number;
  span: number;
}

export function dial(effects: Effects, at: THREE.Vector3, { radius, hours, width, span }: Dial): void {
  const foot = footOf(at);
  for (const turn of HALVES) effects.ribbons.orbit('lightning', foot, { radius, height: 0, spin: 0.25 }, width, turn, Math.PI * 1.1, span);
  for (let hour = 0; hour < hours; hour++) {
    const angle = (hour / hours) * FULL_TURN - QUARTER;
    effects.ribbons.beam('ice', foot.clone().add(around(angle, radius * 0.72, LEVEL)), foot.clone().add(around(angle, radius * 0.9, LEVEL)), width * 1.6, span);
  }
}

export function hand(effects: Effects, at: THREE.Vector3, angle: number, reach: number, width: number, span: number): void {
  const foot = above(footOf(at), LEVEL);
  effects.crystals.link('ice', foot.clone().add(around(angle, -reach * 0.15, 0)), foot.clone().add(around(angle, reach, 0)), width, span);
}

export function motes(effects: Effects, at: THREE.Vector3, count: number, pace: number): void {
  effects.several(count, (share) => effects.sparks.emit({ look: 'shard', at, velocity: around(share * FULL_TURN + spread(0.3), pace * between(0.6, 1.2), between(0.6, 1.8)), color: pick(PALE), size: between(0.09, 0.15), span: between(0.3, 0.5), gravity: 2 }));
}

export const toki: Spell = {
  attack: (effects, { from, points: [target], walks: [walk] }) => {
    effects.ribbons.beam('lightning', from, target, 0.17, 0.3);
    effects.ribbons.cut('ice', from, target, 0.05, 0, 0.3);
    const at = walk?.(TICK * 2) ?? target;
    dial(effects, at, { radius: 1.15, hours: 4, width: 0.055, span: 0.75 });
    TURNS.forEach((turn) => effects.later(turn * TICK, () => {
      hand(effects, at, turn * (QUARTER / 1.5) - QUARTER, 0.95, 0.1, turn === TURNS.length - 1 ? 0.45 : TICK * 1.6);
      motes(effects, target, 4, 1.6);
    }));
    effects.sparks.emit({ look: 'sun', at: target, color: CYAN, size: 0.9, span: 0.3 });
  },
  power: (effects, { center, points, walks }) => {
    const radius = 7.5;
    effects.rings.burst('azure', footOf(center), radius, 1.6);
    dial(effects, center, { radius, hours: HOURS, width: 0.17, span: 2 });
    for (let turn = 0; turn < 5; turn++) effects.later(turn * (STOP / 5), () => hand(effects, center, turn * (QUARTER / 2) - QUARTER * 3, radius * 0.66, 0.26, turn === 4 ? HELD : 0.2));
    effects.later(STOP, () => hand(effects, center, -QUARTER * 2.2, radius * 0.42, 0.34, HELD - STOP));
    const isFull = points.length <= MANY;
    points.forEach((_, i) => effects.later(STOP * 0.6, () => {
      const at = walks[i]!(0);
      effects.sparks.emit({ look: 'smoke', at: above(at, 0.5), color: FROST, size: 1, span: HELD });
      effects.several(isFull ? 5 : 2, () => effects.sparks.emit({ look: 'shard', at: above(at, between(0.2, 1.3)).add(new THREE.Vector3(spread(0.6), 0, spread(0.4))), color: pick(PALE), size: between(0.09, 0.15), span: between(1.1, HELD) }));
      if (isFull) for (const side of [-1, 0.2, 1.1]) effects.crystals.sprout('ice', footOf(at).add(new THREE.Vector3(side * 0.42, 0, 0.35)), footOf(at).add(new THREE.Vector3(side * 0.62, between(0.45, 0.7), 0.5)), 0.12, HELD);
    }));
  },
};
