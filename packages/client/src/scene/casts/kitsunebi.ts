import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf } from './ground.ts';
import type { Spell } from './spell.ts';

const BLUES = ['#2f8cff', '#5fb6ff', '#c9f4ff'];
const PALE = '#d8f6ff';
export const FLIGHT = 0.4;
const ARC = 1.6;
const TRAIL = 7;
export const STEP = 0.11;
const DARK = 0.28;
const HOVER = 0.5;
const GLOWING = 0.35;
const HEART = [['#2f8cff', 0.6], [PALE, 0.32]] as const;

function flames(effects: Effects, at: THREE.Vector3, count: number, pace: number, size: number): void {
  effects.several(count, (share) => effects.sparks.emit({ look: share < GLOWING ? 'sun' : 'petal', at, velocity: around(share * FULL_TURN * 3, pace * between(0.3, 0.9), between(0.9, 2.2)), color: pick(BLUES), size: size * between(0.7, 1.2), span: between(0.4, 0.65), gravity: -1.5 }));
}

function throwFire(effects: Effects, from: THREE.Vector3, to: THREE.Vector3): void {
  const along = (share: number): THREE.Vector3 => from.clone().lerp(to, share).add(new THREE.Vector3(0, Math.sin(share * Math.PI) * ARC, 0));
  const gravity = (8 * ARC) / FLIGHT ** 2;
  const velocity = to.clone().sub(from).divideScalar(FLIGHT);
  velocity.y += (gravity * FLIGHT) / 2;
  for (const [color, size] of HEART) effects.sparks.emit({ look: 'sun', at: from, velocity, color, size, span: FLIGHT, gravity });
  effects.several(TRAIL, (share) => effects.later(share * FLIGHT, () => effects.sparks.emit({ look: 'petal', at: along(share), velocity: new THREE.Vector3(spread(0.2), 0.7, spread(0.2)), color: pick(BLUES), size: between(0.16, 0.26), span: 0.4 })));
}

export function burstFire(effects: Effects, at: THREE.Vector3): void {
  const heart = above(at, HOVER);
  effects.sparks.emit({ look: 'sun', at: heart, color: PALE, size: 1.3, span: 0.35 });
  flames(effects, heart, 14, 2.6, 0.34);
  effects.several(8, (share) => effects.sparks.emit({ look: 'shard', at: heart, velocity: around(share * FULL_TURN, between(2.2, 3.4), between(1.2, 2.6)), color: pick(BLUES), size: between(0.1, 0.16), span: 0.45, gravity: 5 }));
}

export const kitsunebi: Spell = {
  attack: (effects, { from, points }) => {
    for (const target of points) {
      throwFire(effects, from, target);
      effects.later(FLIGHT, () => flames(effects, target, 7, 1, 0.24));
    }
  },
  power: (effects, { center, points }) => {
    const lantern = above(center, 2);
    effects.dim(DARK, 1.8);
    flames(effects, above(center, 1), 16, 1.8, 0.4);
    effects.ribbons.orbit('ice', footOf(center), { radius: 1.1, height: 1.2, spin: 1.5 }, 0.14, 0, 4.5, 0.9);
    points.forEach((stop, i) => effects.later(i * STEP, () => {
      const fire = above(stop, HOVER);
      effects.ribbons.trail('ice', lantern, fire, 0.09, i, 0.55);
      for (const [color, size] of HEART) effects.sparks.emit({ look: 'sun', at: lantern, velocity: fire.clone().sub(lantern).divideScalar(FLIGHT), color, size, span: FLIGHT });
      effects.later(FLIGHT, () => {
        effects.sparks.emit({ look: 'sun', at: fire, color: PALE, size: 0.9, span: 0.35 });
        flames(effects, fire, 9, 1.2, 0.28);
      });
    }));
  },
};
