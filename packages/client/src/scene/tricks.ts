import type { BattleEvent } from '@ryujin/sim';
import * as THREE from 'three';
import { around, between, pick, spread } from './casts/chance.ts';
import { above, footOf, lying, MANY } from './casts/ground.ts';
import { burstSpores } from './casts/kinoko.ts';
import { closeWeb } from './casts/kumo.ts';
import { gallery, mound, openGround, winding, worm } from './casts/mogura.ts';
import { embers, GILDED, GILT, quillOf } from './casts/suzaku.ts';
import { AIRBORNE, dialOf, DUST } from './casts/toki.ts';
import type { Road } from './casts/spell.ts';
import type { Effects } from './effects.ts';
import { isCalm } from './motion.ts';
import { MAW } from './reactions.ts';

type ImpactKind = Extract<BattleEvent, { type: 'impact' }>['kind'];

export const impacts: Readonly<Partial<Record<ImpactKind, (effects: Effects, at: THREE.Vector3) => void>>> = { spore: burstSpores, snare: closeWeb };

const TRAIN = [
  { at: [-1.75, 1, -0.15], size: 1.64, lean: [0.3, -0.45] },
  { at: [-2.85, 0.8, 0.35], size: 0.92, lean: [1.15, 0.2] },
  { at: [-1.5, 1.2, -1.35], size: 1.2, lean: [0.15, -0.5] },
  { at: [1.75, 1.1, -0.55], size: 1.28, lean: [0.9, 0.5] },
  { at: [2.75, 0.75, 0.25], size: 1.52, lean: [0.15, 0.35] },
  { at: [2.35, 1.3, -1.35], size: 0.88, lean: [0.3, -0.7] },
] as const;
const WHEELS = { out: 0.22, back: 1, home: 1.25, turn: 11 };
const PRINTS = { shown: 0.12, fade: 0.55, gone: 1.05 };
const NEXT = 0.9;
const GRAINS = ['#8a7757', '#6f6350', '#a8926b'];

const WARM = '#ffb648';
const WIDE = 1.35;
const WING = { feathers: 12, size: 1.9, middle: new THREE.Vector3(0, 1.9, 0.9), fold: 2.6, close: [0.42, 0.95], open: 1.28, opened: 1.8, over: 2.46 } as const;

export function swallow(effects: Effects, from: THREE.Vector3, to: THREE.Vector3): void {
  openGround(effects, from, 1.35, 1.05);
  effects.later(MAW.sunk - 0.06, () => gallery(effects, winding(from, to, 0.35), 0.72, MAW.out - MAW.sunk, 0.8));
  effects.later(MAW.out - 0.02, () => {
    mound(effects, to, 0.9, 0.55);
    worm(effects, footOf(to), 0.55);
  });
}

function train(effects: Effects, hub: THREE.Vector3, center: THREE.Vector3): void {
  const { out, back, home, turn } = WHEELS;
  TRAIN.forEach(({ at: [x, y, z], size, lean: [pitch, roll] }, i) => {
    const at = center.clone().add(new THREE.Vector3(x, y, z));
    const way = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, 0, -roll));
    const sway = isCalm() ? 0 : ((i % 2 ? 1 : -1) * turn) / (0.4 + size * 0.6);
    effects.pieces.show('gear', at, { size, span: back, way, from: hub, rise: out / back, fall: 0.001, sway });
    effects.later(back - 0.02, () => effects.pieces.show('gear', hub, { size, span: home - back, way: way.clone().multiply(new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, sway)), from: at, rise: 1, fall: 0.8 }));
  });
}

function retraced(road: Road, from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] {
  const gap = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
  const between = road.filter(({ at }) => Math.min(gap(at, from), gap(at, to)) > NEXT && gap(at, from) + gap(at, to) < gap(from, to) + NEXT);
  return [from, ...between.sort((a, b) => a.order - b.order).map(({ at }) => at), to];
}

function unwalk(effects: Effects, steps: readonly THREE.Vector3[], isFull: boolean): void {
  const { shown, fade, gone } = PRINTS;
  const path = steps.map((at) => lying(effects, at.clone(), 0));
  const line = new THREE.CatmullRomCurve3(path);
  effects.streams.run('footprint', path, { width: 0.6, span: gone, grow: shown, fade, ragged: 0 });
  for (const share of isFull ? [0.1, 0.3, 0.5, 0.7, 0.9] : [0.3, 0.7]) effects.later(gone - fade + share * fade * 0.6, () => {
    const print = above(line.getPointAt(share), 0.08);
    effects.several(isFull ? 4 : 2, () => {
      const away = around(spread(Math.PI), between(0.3, 0.7), between(0.2, 0.7));
      const span = between(0.25, 0.4);
      effects.sparks.emit({ look: 'petal', at: print.clone().add(away), velocity: away.divideScalar(-span), color: pick(GRAINS), size: between(0.06, 0.1), span });
    });
    effects.sparks.emit({ look: 'dust', at: print, color: pick(DUST), size: 0.5, span: 0.45 });
  });
}

export function rewind(effects: Effects, center: THREE.Vector3, from: readonly THREE.Vector3[], to: readonly THREE.Vector3[], road: Road = []): void {
  train(effects, dialOf(center), center);
  from.forEach((start, i) => {
    if (start.y < AIRBORNE) unwalk(effects, retraced(road, start, to[i]!), from.length <= MANY);
  });
}

export function relight(effects: Effects, shrine: THREE.Vector3): void {
  const { feathers, size: wide, middle, fold, close: [start, end], open, opened, over } = WING;
  for (const side of [-1, 1]) for (let i = 0; i < feathers; i++) {
    const share = i / (feathers - 1);
    const { root, way, long } = quillOf(shrine.clone().add(middle), side, share, wide);
    const size = new THREE.Vector3(long * WIDE, long, long);
    const wait = 0.12 * share;
    const shut = open - wait;
    effects.later(wait, () => effects.pieces.show('plume', root, { size, span: shut, way, tilt: { from: 0, to: fold, start: (start - wait) / shut, end: (end - wait) / shut }, rise: 0.3, fall: 0.001 }));
    const span = over - open - 0.2 * ((i * 0.382) % 1);
    effects.later(open, () => effects.pieces.show('plume', root, { size, span, way, tint: GILDED, tilt: { from: fold, to: 0, start: 0, end: (opened - open) / span }, rise: 0.001, fall: 0.35 }));
  }
  effects.later(open, () => {
    effects.sparks.emit({ look: 'sun', at: above(shrine, 1.1), color: WARM, size: 1.9, span: 1 });
    embers(effects, above(shrine, 1.1), 26, 2.6, 0.15, GILT);
  });
}
