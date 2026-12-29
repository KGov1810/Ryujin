import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf, MANY, QUARTER } from './ground.ts';
import type { Spell } from './spell.ts';

const RUST = ['#c5672c', '#9c5228', '#e08a3c'];
const FLAKES = [...RUST, '#7ab8a0'];
const HAZE = ['#a8602f', '#8a4a26', '#c98a55'];
const GAP = 0.34;
const WAIT = 0.05;
const REACH = 0.95;
const STEEP = 1.15;
const SPREADING = 0.7;
const GNAWING = 0.9;

function flakes(effects: Effects, at: THREE.Vector3, count: number, pace: number): void {
  effects.several(count, () => effects.sparks.emit({ look: 'petal', at: at.clone().add(new THREE.Vector3(spread(0.25), spread(0.3), spread(0.25))), velocity: new THREE.Vector3(spread(pace), between(0.4, 1.6), spread(pace)), color: pick(FLAKES), size: between(0.09, 0.16), span: between(0.5, 0.9), gravity: 3.4 }));
}

function rake(effects: Effects, center: THREE.Vector3, target: THREE.Vector3): void {
  const away = Math.atan2(target.z - center.z, target.x - center.x);
  [-1, 0, 1].forEach((claw, i) => effects.later(i * WAIT, () => {
    const at = target.clone().add(around(away - QUARTER, claw * GAP, 0));
    effects.ribbons.blade('magma', at.sub(around(away, REACH * 0.4, 0)), { radius: REACH, tilt: STEEP, turn: away }, 0.15, 0.4);
  }));
  effects.debris('iron', footOf(target), 3, 1.1, 0.06);
  flakes(effects, target, 12, 1.5);
  effects.several(4, () => effects.sparks.emit({ look: 'smoke', at: target.clone().add(new THREE.Vector3(spread(0.3), 0, spread(0.3))), velocity: new THREE.Vector3(spread(0.3), 0.6, spread(0.3)), color: pick(HAZE), size: between(0.25, 0.4), span: 0.55 }));
}

function gnaw(effects: Effects, target: THREE.Vector3, isFull: boolean): void {
  effects.several(isFull ? 3 : 1, () => effects.sparks.emit({ look: 'dust', at: above(target, 0.3), velocity: new THREE.Vector3(spread(0.3), 0.3, spread(0.3)), color: pick(HAZE), size: between(0.6, 0.85), span: 0.9 }));
  effects.several(isFull ? 3 : 2, (share) => effects.later(share * GNAWING, () => flakes(effects, above(target, 0.7), 3, 1)));
}

export const sabi: Spell = {
  attack: (effects, { center, points }) => points.forEach((target) => rake(effects, center, target)),
  power: (effects, { center, radius, points }) => {
    effects.rings.burst('dust', center, radius, SPREADING);
    effects.several(40, (share) => {
      const angle = share * FULL_TURN * 3;
      effects.sparks.emit({ look: 'dust', at: footOf(center).add(around(angle, 0.6, 0.25)), velocity: around(angle, (radius * between(0.35, 1)) / 1.5, 0.12), color: pick(HAZE), size: between(0.7, 1.1), span: between(1.1, 1.5) });
    });
    effects.several(24, (share) => effects.later(share * SPREADING, () => flakes(effects, footOf(center).add(around(between(0, FULL_TURN), radius * Math.sqrt(share), 0.8)), 1, 0.8)));
    points.forEach((target) => effects.later((SPREADING * Math.min(1, footOf(target).distanceTo(footOf(center)) / Math.max(0.1, radius))), () => gnaw(effects, target, points.length <= MANY)));
  },
};
