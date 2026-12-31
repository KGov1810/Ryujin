import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf, sideOf } from './ground.ts';
import type { Spell } from './spell.ts';

const PINKS = ['#ff8fba', '#ffb3d0', '#ffd6e6', '#f06a9f'];
const HEART = '#ffe08a';

const FLIGHT = 0.34;
const CROWNS = [{ count: 8, reach: 0.95, turn: 0, high: 0.05 }, { count: 6, reach: 0.62, turn: 0.4, high: 0.3 }] as const;
const EVERY = 0.05;

function lotus(effects: Effects, foot: THREE.Vector3, size: number, span: number): void {
  for (const { count, reach, turn, high } of CROWNS) for (let i = 0; i < count; i++) {
    const angle = turn + (i / count) * FULL_TURN;
    effects.ribbons.cut('lotus', foot.clone().add(around(angle, 0.1 * size, 0.12)), foot.clone().add(around(angle, reach * size, 0.12 + high * size)), 0.17 * size, 0, span);
  }
  effects.sparks.emit({ look: 'smoke', at: above(foot, 0.35 * size), color: HEART, size: 0.4 * size, span: span * 0.8 });
}

function petals(effects: Effects, at: THREE.Vector3, count: number, reach: number, lift: number, size: number): void {
  effects.several(count, (share) => {
    const angle = share * FULL_TURN + spread(0.4);
    effects.sparks.emit({ look: 'petal', at: at.clone().add(around(angle, reach * between(0.3, 0.8), between(0, 0.3))), velocity: around(angle + 1, reach * between(0.4, 0.9), lift * between(0.6, 1.2)), color: pick(PINKS), size: size * between(0.8, 1.25), span: between(0.8, 1.2), gravity: 0.6 });
  });
}

export const renge: Spell = {
  attack: (effects, { from, points: [target], walks: [walk] }) => {
    const side = sideOf(from, target);
    effects.several(12, (share) => effects.later(share * 0.12, () => {
      const sway = Math.sin(share * 9) * 0.5;
      const start = from.clone().addScaledVector(side, sway);
      const end = target.clone().addScaledVector(side, -sway * 0.6);
      effects.sparks.emit({ look: 'petal', at: start, velocity: end.sub(start).divideScalar(FLIGHT).add(new THREE.Vector3(0, 1.2, 0)), color: pick(PINKS), size: between(0.18, 0.28), span: FLIGHT * 1.2, gravity: 7 });
    }));
    effects.later(FLIGHT, () => {
      const at = walk?.(FLIGHT) ?? target;
      lotus(effects, footOf(at), 1.15, 0.75);
      petals(effects, at, 12, 1, 1.4, 0.2);
    });
  },
  power: (effects, { dragons }) => {
    dragons.forEach((dragon, i) => effects.later(i * EVERY, () => {
      effects.rings.burst('rose', dragon, 2, 0.9, dragon.y);
      lotus(effects, dragon, 1.7, 1.3);
      petals(effects, above(dragon, 0.3), 14, 1.1, 2.4, 0.26);
      effects.later(0.45, () => {
        effects.rings.burst('rose', dragon, 1.5, 0.8, dragon.y);
        petals(effects, above(dragon, 0.8), 6, 0.9, 2.2, 0.22);
      });
    }));
  },
};
