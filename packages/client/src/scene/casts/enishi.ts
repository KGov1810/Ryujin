import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf, MANY } from './ground.ts';
import type { Spell } from './spell.ts';

const SILK = ['#d61f3a', '#ff4a5c', '#ffb3bd'];
const FLIGHT = 0.2;
const REACHING = 0.45;
const WAVES = 0.5;
const DARK = 0.25;

function stitch(effects: Effects, from: THREE.Vector3, target: THREE.Vector3): void {
  effects.ribbons.trail('shadow', from, target, 0.16, between(0, 3), FLIGHT * 2);
  effects.later(FLIGHT, () => {
    effects.ribbons.orbit('shadow', footOf(target), { radius: 0.5, height: 0.7, spin: 2.5 }, 0.09, between(0, 6), 5, 0.45);
    effects.several(9, (share) => effects.sparks.emit({ look: 'petal', at: target, velocity: around(share * FULL_TURN, between(1, 1.9), between(0.6, 1.6)), color: pick(SILK), size: between(0.1, 0.17), span: 0.55, gravity: 3 }));
  });
}

export const enishi: Spell = {
  attack: (effects, { from, points }) => points.forEach((target) => stitch(effects, from, target)),
  power: (effects, { center, points }) => {
    const spool = above(center, 2.8);
    effects.dim(DARK, 1.7);
    effects.sparks.emit({ look: 'sun', at: spool, color: '#ff8a96', size: 2.2, span: 0.5 });
    for (let turn = 0; turn < 4; turn++) effects.later(turn * 0.08, () => effects.ribbons.orbit('shadow', footOf(center), { radius: 1.4, height: 0.5 + turn * 0.7, spin: 2.2 }, 0.13, turn * 1.6, 5, 0.8));
    effects.several(24, () => effects.sparks.emit({ look: 'petal', at: spool, velocity: new THREE.Vector3(spread(3), between(0.5, 2.6), spread(3)), color: pick(SILK), size: between(0.13, 0.22), span: between(0.8, 1.2), gravity: 2 }));
    points.forEach((target, i) => effects.later((WAVES * i) / points.length, () => {
      effects.ribbons.trail('shadow', spool, above(target, 0.6), 0.1, i, REACHING);
      effects.later(REACHING * 0.7, () => effects.several(points.length <= MANY ? 6 : 3, (share) => effects.sparks.emit({ look: 'petal', at: above(target, 0.6), velocity: around(share * FULL_TURN, 1.2, 0.8), color: pick(SILK), size: between(0.1, 0.16), span: 0.5, gravity: 2 })));
    }));
  },
};
