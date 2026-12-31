import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf } from './ground.ts';
import type { Spell } from './spell.ts';

const COIN = '#ffd23f';
const SHINE = ['#fff6c8', '#ffd84a', '#ffb51f'];

const FLIGHT = 0.24;
const PULL = 26;
const THROWN = 5;
export const MOST_COINS = 40;
const SKY = 7;
const FALL = 0.36;
const SHOWER = 1.35;
const FIRST = 0.12;

function coin(effects: Effects, at: THREE.Vector3, velocity: THREE.Vector3, size: number, span: number, gravity: number): void {
  effects.sparks.emit({ look: 'seal', at, velocity, color: COIN, size, span, gravity });
}

function bounce(effects: Effects, at: THREE.Vector3, count: number, size: number): void {
  effects.several(count, (share) => coin(effects, at, around(share * FULL_TURN + spread(0.6), between(0.9, 2), between(2.4, 3.8)), size * between(0.7, 1), between(0.6, 0.85), 10));
}

function shine(effects: Effects, at: THREE.Vector3, count: number): void {
  effects.several(count, (share) => effects.sparks.emit({ look: 'shard', at, velocity: around(share * FULL_TURN + spread(0.4), between(1.4, 2.6), between(0.8, 2)), color: pick(SHINE), size: between(0.09, 0.15), span: 0.32, gravity: 4 }));
}

export const kogane: Spell = {
  attack: (effects, { from, points: [target], walks: [walk] }) => {
    effects.several(THROWN, (share) => effects.later(share * 0.2, () => {
      const velocity = above(target, spread(0.25)).sub(from).divideScalar(FLIGHT);
      velocity.y += (PULL * FLIGHT) / 2;
      coin(effects, from, velocity, between(0.24, 0.3), FLIGHT * 1.7, PULL);
    }));
    effects.later(FLIGHT, () => {
      const at = above(walk?.(FLIGHT) ?? target, 0.2);
      effects.sparks.emit({ look: 'sun', at, color: COIN, size: 0.95, span: 0.3 });
      bounce(effects, at, 6, 0.22);
      shine(effects, at, 8);
    });
  },
  power: (effects, { center, points, walks }) => {
    effects.rings.burst('gold', footOf(center), 2.6, 0.7);
    bounce(effects, above(center, 1.4), 10, 0.26);
    const count = Math.min(MOST_COINS, points.length);
    effects.several(count, (share) => {
      const i = Math.floor(share * points.length);
      const wait = FIRST + SHOWER * share;
      effects.later(wait, () => {
        const target = (walks[i]?.(wait + FALL) ?? points[i]!).clone().add(new THREE.Vector3(spread(0.4), 0, spread(0.4)));
        coin(effects, above(target, SKY), new THREE.Vector3(0, -SKY / FALL, 0), 0.36, FALL * 1.8, 0);
        effects.ribbons.beam('glint', above(target, SKY), above(target, 0.4), 0.05, FALL * 1.1);
        effects.later(FALL, () => {
          bounce(effects, above(target, 0.3), 2, 0.26);
          shine(effects, above(target, 0.4), 3);
        });
      });
    });
  },
};
