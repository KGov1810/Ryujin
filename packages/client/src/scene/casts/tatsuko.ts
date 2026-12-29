import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf, splash } from './ground.ts';
import type { Spell } from './spell.ts';

const JADE = ['#58c79c', '#2f9c78', '#bff5dc'];
const GOLD = ['#f0b83c', '#fff0b8'];
const FLIGHT = 0.18;
const SHELL = '#fff8e6';

function lash(effects: Effects, from: THREE.Vector3, target: THREE.Vector3): void {
  effects.ribbons.trail('water', from, target, 0.26, between(0, 3), 0.4);
  effects.several(6, (share) => effects.later(share * FLIGHT, () => effects.sparks.emit({ look: 'drop', at: from.clone().lerp(target, share), velocity: new THREE.Vector3(spread(0.6), between(0.2, 1), spread(0.6)), color: pick(JADE), size: between(0.12, 0.2), span: 0.4, gravity: 4 })));
  effects.later(FLIGHT, () => {
    splash(effects, JADE, target, 10, 1.8);
    effects.sparks.emit({ look: 'sun', at: target, color: '#c8ffe6', size: 0.8, span: 0.25 });
  });
}

export function hatch(effects: Effects, center: THREE.Vector3, size: number): void {
  const heart = above(center, size);
  effects.sparks.emit({ look: 'sun', at: heart, color: '#fff0b8', size: 2.4 * size, span: 0.45 });
  effects.several(18, (share) => effects.sparks.emit({ look: 'petal', at: heart, velocity: around(share * FULL_TURN, between(1.4, 2.8) * size, between(1.2, 3)), color: share < 0.4 ? SHELL : pick(GOLD), size: between(0.12, 0.22), span: between(0.6, 0.9), gravity: 4 }));
  effects.several(12, (share) => effects.sparks.emit({ look: 'dust', at: footOf(center).add(around(share * FULL_TURN, 0.6 * size, 0.2)), velocity: around(share * FULL_TURN, 1.6 * size, 0.3), color: '#d8f5e6', size: between(0.4, 0.6), span: 0.6 }));
}

export const tatsuko: Spell = {
  attack: (effects, { from, points }) => points.forEach((target) => lash(effects, from, target)),
  power: (effects, { center }) => {
    hatch(effects, center, 1.2);
    for (let turn = 0; turn < 3; turn++) effects.later(turn * 0.12, () => effects.ribbons.orbit('water', footOf(center), { radius: 1.3 - turn * 0.2, height: 0.6 + turn * 0.9, spin: 2 }, 0.2, turn * 2.1, 4, 0.9));
    effects.several(30, (share) => effects.later(share * 0.8, () => effects.sparks.emit({ look: 'drop', at: footOf(center).add(around(share * FULL_TURN * 4, 1.1, 0.1)), velocity: new THREE.Vector3(0, between(2.4, 4), 0), color: pick([...JADE, ...GOLD]), size: between(0.14, 0.22), span: 0.6 })));
  },
};
