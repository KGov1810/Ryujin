import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf, MANY } from './ground.ts';
import type { Spell, Walk } from './spell.ts';

const LIGHTS = ['#dcff5a', '#c4f23a', '#f4ffb0'];
const FLIGHT = 0.2;
const DARK = 0.3;
const RISING = 0.35;
const JOURNEY = 0.55;
const DANCE = 1.1;

function shine(effects: Effects, at: THREE.Vector3, size: number, span: number): void {
  effects.sparks.emit({ look: 'sun', at, color: LIGHTS[0]!, size, span });
}

function dance(effects: Effects, at: THREE.Vector3, count: number, span: number): void {
  effects.several(count, (share) => {
    const angle = share * FULL_TURN;
    effects.sparks.emit({ look: 'sun', at: at.clone().add(around(angle, 0.45, spread(0.3))), velocity: around(angle + 1.7, 0.7, between(0.2, 0.6)), color: pick(LIGHTS), size: between(0.2, 0.32), span: span * between(0.7, 1) });
  });
}

function lantern(effects: Effects, from: THREE.Vector3, target: THREE.Vector3): void {
  const velocity = target.clone().sub(from).divideScalar(FLIGHT);
  effects.sparks.emit({ look: 'sun', at: from, velocity, color: LIGHTS[0]!, size: 0.42, span: FLIGHT });
  effects.sparks.emit({ look: 'seal', at: from, velocity, color: LIGHTS[2]!, size: 0.2, span: FLIGHT });
  effects.several(8, (share) => effects.later(share * FLIGHT, () => effects.sparks.emit({ look: 'sun', at: from.clone().lerp(target, share), velocity: new THREE.Vector3(spread(0.3), 0.2, spread(0.3)), color: pick(LIGHTS), size: between(0.1, 0.18), span: 0.4 })));
  effects.later(FLIGHT, () => {
    shine(effects, target, 0.9, 0.3);
    dance(effects, target, 9, 0.7);
  });
}

function settle(effects: Effects, from: THREE.Vector3, walk: Walk, count: number): void {
  const target = above(walk(RISING + JOURNEY), 0.6);
  effects.several(count, () => {
    const start = from.clone().add(new THREE.Vector3(spread(0.9), spread(0.5), spread(0.9)));
    effects.sparks.emit({ look: 'sun', at: start, velocity: target.clone().sub(start).divideScalar(JOURNEY), color: pick(LIGHTS), size: between(0.28, 0.42), span: JOURNEY });
  });
  effects.later(JOURNEY, () => {
    shine(effects, target, 1.2, 0.45);
    dance(effects, target, count, DANCE);
  });
}

export const hotaru: Spell = {
  attack: (effects, { from, points }) => points.forEach((target) => lantern(effects, from, target)),
  power: (effects, { center, radius, points, walks }) => {
    const cloud = above(center, 2.4);
    effects.dim(DARK, 1.9);
    effects.several(36, (share) => {
      const angle = share * FULL_TURN * 5;
      effects.sparks.emit({ look: 'sun', at: footOf(center).add(around(angle, 0.5, 0.6)), velocity: around(angle, between(0.2, 1.4), between(2, 4.5)), color: pick(LIGHTS), size: between(0.2, 0.34), span: between(0.6, 1) });
    });
    effects.later(RISING, () => {
      effects.several(50, () => effects.sparks.emit({ look: 'sun', at: footOf(center).add(around(between(0, FULL_TURN), radius * Math.sqrt(Math.random()), between(0.4, 2))), velocity: new THREE.Vector3(spread(0.5), between(0.1, 0.5), spread(0.5)), color: pick(LIGHTS), size: between(0.18, 0.3), span: between(0.9, 1.6) }));
      points.forEach((_, i) => settle(effects, cloud, walks[i]!, points.length <= MANY ? 6 : 3));
    });
  },
};
