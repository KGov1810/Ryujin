import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf, sideOf } from './ground.ts';
import type { Spell } from './spell.ts';

export const FLIGHT = 0.4;
export const STEP = 0.11;
export const HOVER = 0.3;
export const SIZE = 1.5;
export const TINT = '#bdd5ee';

const BLUES = ['#6f9fd0', '#7fabd8', '#8fb9df'];
const REST = 0.1;
const FADE = 0.1;
const STRANDS = [-1, 0, 1] as const;
const TAILS = [[-1.32, 0.66, -0.78], [0.27, 1.87, -1.51], [1.32, 1.18, -1.4]] as const;
const CREST = 0.64;
const HIGH = 1.1;
const TRAILING = 0.25;
const LINGER = 0.2;

const DARK = 0.33;
const NIGHT = 2.35;

const SKYWARD = new THREE.Vector3(0, 0.6, -0.8);
const SLIM = 0.125;
const WAVES = [[0, 0.42, 1], [0.35, 0.34, 1.2], [0.8, 0.2, 0.9]] as const;
const RISE = 0.08;
const TONGUES = 5;
const POUNCE = { at: 0.9, flight: 0.12, span: 0.24 };

function lick(effects: Effects, base: THREE.Vector3, height: number, lean: number, span: number): void {
  effects.ribbons.flame(base, SKYWARD.clone().setX(lean).multiplyScalar(height), height * SLIM, between(0, FULL_TURN), span);
}

function embers(effects: Effects, at: THREE.Vector3, count: number, reach: number): void {
  effects.several(count, (share) => effects.sparks.emit({ look: 'petal', at: at.clone().add(around(share * FULL_TURN, reach * 0.5, between(0, 0.4))), velocity: around(share * FULL_TURN + spread(0.5), reach, between(0.7, 1.5)), color: pick(BLUES), size: between(0.07, 0.12), span: between(0.3, 0.5) }));
}

function land(effects: Effects, at: THREE.Vector3, tongues: number, size: number): void {
  embers(effects, at, 4, 0.6);
  for (let i = 0; i < tongues; i++) {
    const lean = (i / (tongues - 1)) * 1.2 - 0.6;
    lick(effects, at.clone().add(new THREE.Vector3(lean * 0.6, 0, -0.1)), size * between(0.8, 1.2), lean, between(0.3, 0.4));
  }
}

function trail(effects: Effects, from: THREE.Vector3, to: THREE.Vector3, start: number, end: number): void {
  const across = sideOf(from, to);
  effects.later(start, () => {
    for (const side of STRANDS) effects.ribbons.trail('foxfire', from.clone().addScaledVector(across, side * 0.12), to.clone().addScaledVector(across, side * 0.2), 0.1 - 0.03 * Math.abs(side), side * 2, Math.max(LINGER, (end - start) * 1.5));
  });
}

function leap(effects: Effects, from: THREE.Vector3, to: THREE.Vector3, flight: number): void {
  const span = flight + REST + FADE;
  effects.pieces.show('foxfire', to, { size: SIZE, span, from, tint: TINT, rise: flight / span, fall: FADE / span, turn: Math.atan2(to.x - from.x, to.z - from.z) });
  const lift = 0.3 * Math.hypot(to.x - from.x, to.z - from.z) - 0.5 * Math.abs(to.y - from.y);
  if (lift < HIGH) return trail(effects, from, to, flight * TRAILING, flight);
  const crest = above(from.clone().lerp(to, 0.5), lift);
  trail(effects, from, crest, flight * TRAILING, flight * CREST);
  trail(effects, crest, to, flight * CREST, flight);
}

function tailsOf(center: THREE.Vector3, target: THREE.Vector3): THREE.Vector3[] {
  const ahead = footOf(target).sub(footOf(center));
  if (ahead.lengthSq() === 0) ahead.z = 1;
  ahead.normalize();
  const side = new THREE.Vector3(ahead.z, 0, -ahead.x);
  return TAILS.map(([x, y, z]) => above(center, y).addScaledVector(side, x).addScaledVector(ahead, z));
}

export function burstFire(effects: Effects, at: THREE.Vector3): void {
  const foot = above(at, 0.1);
  effects.pieces.show('foxfire', above(at, POUNCE.at), { size: SIZE, span: POUNCE.span, from: above(at, HOVER), tint: TINT, rise: POUNCE.flight / POUNCE.span, fall: 0.5 });
  WAVES.forEach(([height, radius, size], wave) => effects.later(wave * RISE, () => {
    for (let i = 0; i < TONGUES; i++) {
      const angle = (i / TONGUES) * FULL_TURN + wave;
      lick(effects, above(foot, height).add(around(angle, radius, 0)), size * between(0.75, 1.15), Math.cos(angle) * 0.2 + spread(0.3), between(0.45, 0.6));
    }
  }));
  effects.later(0.35, () => embers(effects, above(foot, 0.6), 9, 0.6));
}

export const kitsunebi: Spell = {
  attack: (effects, { center, points }) => {
    for (const target of points) {
      const cell = footOf(target).setY(HOVER);
      leap(effects, tailsOf(center, target)[0]!, cell, FLIGHT);
      effects.later(FLIGHT, () => land(effects, cell, 3, 0.65));
    }
  },
  power: (effects, { center, points }) => {
    const [first] = points;
    if (!first) return;
    effects.dim(DARK, NIGHT);
    const tail = tailsOf(center, first)[1]!;
    lick(effects, tail, 0.55, 0.15, 0.3);
    const stops = points.map((point) => footOf(point).setY(HOVER));
    stops.forEach((stop, i) => {
      const start = i === 0 ? 0 : FLIGHT + (i - 1) * STEP;
      effects.later(start, () => leap(effects, stops[i - 1] ?? tail, stop, i === 0 ? FLIGHT : STEP));
      effects.later(FLIGHT + i * STEP, () => land(effects, stop, 2, 0.5));
    });
  },
};
