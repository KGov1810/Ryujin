import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf, MANY } from './ground.ts';
import type { Spell } from './spell.ts';

const SPARKLES = ['#ffd45a', '#ffb02e', '#ff6a3a'];
const GOLD = '#ffc23d';
const DUST = '#e6cfa0';

const WAVES = [[0.2, 0.7, 'sun'], [0.5, 1, 'fire'], [0.85, 1.3, 'sun']] as const;
const STEP = 0.07;
const HALVES = [0, Math.PI];
const DRUM = 1.1;
const REACH = 6;

function circle(effects: Effects, element: 'sun' | 'fire', at: THREE.Vector3, radius: number, width: number, span: number): void {
  for (const turn of HALVES) effects.ribbons.orbit(element, at, { radius, height: 0, spin: 0.7 }, width, turn, Math.PI * 1.12, span);
}

function hit(effects: Effects, at: THREE.Vector3, count: number): void {
  effects.sparks.emit({ look: 'sun', at, color: GOLD, size: 0.85, span: 0.3 });
  effects.several(count, (share) => effects.sparks.emit({ look: 'shard', at, velocity: around(share * FULL_TURN + spread(0.4), between(1.8, 3), between(0.8, 2)), color: pick(SPARKLES), size: between(0.1, 0.16), span: 0.35, gravity: 4 }));
}

export function beat(effects: Effects, center: THREE.Vector3, radius: number, points: readonly THREE.Vector3[]): void {
  const foot = footOf(center);
  effects.rings.burst('gold', foot, radius, 0.7);
  effects.rings.burst('crimson', foot, radius * 0.72, 0.6);
  circle(effects, 'sun', foot, radius * 0.95, 0.17, 0.55);
  effects.later(STEP, () => circle(effects, 'fire', foot, radius * 0.66, 0.15, 0.5));
  effects.sparks.emit({ look: 'sun', at: above(center, DRUM), color: GOLD, size: 1.6, span: 0.3 });
  points.slice(0, MANY).forEach((point) => effects.later(0.12, () => hit(effects, above(point, 0.4), 4)));
}

export const taiko: Spell = {
  attack: (effects, { from, points: [target] }) => {
    const aim = footOf(target).sub(footOf(from));
    const turn = Math.atan2(aim.z, aim.x);
    WAVES.forEach(([share, radius, element], i) => effects.later(i * STEP, () => effects.ribbons.blade(element, from.clone().lerp(target, share), { radius, tilt: 0, turn }, 0.16 + 0.03 * i, 0.42)));
    effects.later(WAVES.length * STEP, () => {
      effects.rings.burst('gold', footOf(target), 1.2, 0.45);
      hit(effects, target, 8);
    });
  },
  power: (effects, { center }) => {
    effects.quake(center, REACH, 0.5);
    beat(effects, center, REACH, []);
    effects.dust(footOf(center), 2.2, 16, DUST);
    effects.several(18, (share) => effects.sparks.emit({ look: 'shard', at: above(center, DRUM), velocity: around(share * FULL_TURN, between(3, 5.5), between(1.5, 3.4)), color: pick(SPARKLES), size: between(0.16, 0.26), span: between(0.45, 0.65), gravity: 5 }));
    effects.later(0.22, () => circle(effects, 'sun', footOf(center), REACH * 1.1, 0.24, 0.7));
  },
};
