import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf, MANY, QUARTER, splinter } from './ground.ts';
import type { Spell } from './spell.ts';

const FEATHERS = ['#1f2f5c', '#2b4180', '#fff6ea', '#d9542e'];
const AIR = ['#ffffff', '#cfe8fb'];
const FLIGHT = 0.16;
const FORK = 0.55;
const HEIGHT = 6.5;
const DIVE = 0.34;
const CLIMB = 0.3;
const WAVES = 0.45;
const BIRD = 1.25;

function scissors(effects: Effects, at: THREE.Vector3, heading: number, size: number, span: number): void {
  for (const side of [1, -1]) effects.ribbons.blade('wind', at, { radius: size, tilt: side * FORK, turn: heading }, size * 0.13, span);
}

function feathers(effects: Effects, at: THREE.Vector3, count: number, pace: number): void {
  effects.several(count, (share) => effects.sparks.emit({ look: 'petal', at, velocity: around(share * FULL_TURN, pace * between(0.6, 1.2), between(0.6, 1.8)), color: pick(FEATHERS), size: between(0.1, 0.17), span: between(0.5, 0.75), gravity: 2.4 }));
}

function dart(effects: Effects, from: THREE.Vector3, target: THREE.Vector3, special: boolean): void {
  const heading = Math.atan2(target.z - from.z, target.x - from.x);
  effects.ribbons.beam('wind', from, target, 0.12, FLIGHT * 2);
  effects.sparks.emit({ look: 'crescent', at: from, velocity: target.clone().sub(from).divideScalar(FLIGHT), color: '#7f9ee0', size: 0.7, span: FLIGHT * 1.2 });
  effects.later(FLIGHT, () => {
    scissors(effects, target, heading, special ? 1.3 : 1, 0.34);
    splinter(effects, target, 5, AIR, 0.09);
    feathers(effects, target, 8, 1.4);
  });
}

function plunge(effects: Effects, target: THREE.Vector3, heading: number, isFull: boolean): void {
  const sky = above(target, HEIGHT).add(around(heading, -2.6, 0));
  effects.pieces.show('crow', target, { size: BIRD, span: DIVE + 0.06, from: sky, turn: QUARTER - heading, rise: 0.94, fall: 0.06 });
  effects.later(DIVE * 0.55, () => effects.ribbons.beam('wind', sky.clone().lerp(target, 0.25), target, 0.2, 0.3));
  effects.later(DIVE, () => {
    scissors(effects, above(target, 0.35), heading, isFull ? 1.5 : 1.1, 0.4);
    feathers(effects, above(target, 0.4), isFull ? 8 : 4, 2);
    effects.pieces.show('crow', above(target, HEIGHT * 0.8).add(around(heading, 3.2, 0)), { size: BIRD, span: 0.55, from: above(target, 0.3), turn: QUARTER - heading, rise: 0.9, fall: 0.1 });
  });
}

export const tsubame: Spell = {
  attack: (effects, { from, points, special }) => points.forEach((target) => dart(effects, from, target, special)),
  power: (effects, { center, points }) => {
    const isFull = points.length <= MANY;
    effects.later(0, () => effects.pieces.show('crow', above(center, HEIGHT), { size: BIRD * 1.5, span: CLIMB + 0.1, from: above(center, 1), rise: 0.9, fall: 0.1 }));
    effects.several(14, (share) => effects.sparks.emit({ look: 'dust', at: footOf(center).add(around(share * FULL_TURN, 0.7, 0.2)), velocity: around(share * FULL_TURN, 1.6, 0.4), color: '#eaf4fb', size: between(0.4, 0.6), span: 0.6 }));
    points.forEach((target, i) => effects.later(CLIMB + (WAVES * i) / points.length, () => plunge(effects, target, Math.atan2(target.z - center.z, target.x - center.x) + spread(0.3), isFull)));
  },
};
