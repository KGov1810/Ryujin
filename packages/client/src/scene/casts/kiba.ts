import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { isCalm } from '../motion.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf } from './ground.ts';
import type { Spell, Walk } from './spell.ts';

const EARTH = 'stone';
const DUST = ['#b79d72', '#a98a60'];
const SIDES = [-1, 1] as const;
const HOP = 1 / 15;
const LAP = 0.02;

type Spot = readonly [across: number, back: number, up: number];

interface Pose {
  tip: Spot;
  root: Spot;
  size: number;
}

interface Step {
  start: number;
  land: number;
  end: number;
  pose: Pose;
  into?: 'mouth';
  swing?: number;
}

const hold = (pose: Pose, from: number, to: number): Step[] =>
  Array.from({ length: Math.round((to - from) / HOP) }, (_, i) => from + i * HOP).map((start) => ({ start, land: start, end: start + HOP + LAP, pose }));

const SNAP = 0.25;
const LET_GO = SNAP + 4 * HOP;
const OPEN: Pose = { tip: [0.62, -0.28, 0.25], root: [0.25, 0.55, 0.8], size: 1.75 };
const SHUT: Pose = { tip: [-0.68, -0.8, 0.06], root: [0.74, 0.74, 0.5], size: 1.95 };
const LOOSE: Pose = { tip: [0.35, 0.25, 0.9], root: [0.4, 0.8, 0.5], size: 1.5 };
const CROSS: readonly Step[] = [
  { start: 0, land: 0.13, end: 0.14 + LAP, pose: OPEN },
  { start: 0.14, land: SNAP, end: SNAP + LAP, pose: SHUT },
  ...hold(SHUT, SNAP, LET_GO),
  { start: LET_GO, land: 0.66, end: 0.66 + LAP, pose: LOOSE },
  { start: 0.66, land: 0.92, end: 0.94, pose: LOOSE, into: 'mouth' },
];

const FALL = 0.8;
const CLENCH = FALL + 4 * HOP;
const TEAR = CLENCH + 4 * HOP;
const DRAG = 1.43;
const FREE = 1.56;
const HOME = 2.02;
const GONE = 2.4;
const LONG = 3.3;
const RAISED: Pose = { tip: [1.12, 0.3, 2.2], root: [0.2, 0.6, 0.78], size: LONG };
const STABBED: Pose = { tip: [0.1, -0.32, -0.4], root: [0.36, 0.5, 0.78], size: LONG };
const CLENCHED: Pose = { tip: [-0.08, -0.32, -0.5], root: [0.33, 0.5, 0.78], size: LONG };
const PRIED: Pose = { ...CLENCHED, root: [0.42, 0.9, 0.5] };
const TORN: Pose = { ...PRIED, tip: [0.64, 1.18, -0.12] };
const FREED: Pose = { tip: [0.64, 1.68, 1.6], root: [0.4, 0.85, 0.6], size: LONG * 0.8 };
const BITE: readonly Step[] = [
  { start: 0.18, land: 0.56, end: 0.68 + LAP, pose: RAISED },
  { start: 0.68, land: FALL, end: FALL + LAP, pose: STABBED },
  ...hold(STABBED, FALL, CLENCH),
  ...hold(CLENCHED, CLENCH, TEAR),
  { start: TEAR, land: TEAR, end: DRAG + LAP, pose: PRIED, swing: 0.9 },
  { start: DRAG, land: FREE, end: FREE + LAP, pose: TORN },
  { start: FREE, land: 1.7, end: 1.7 + LAP, pose: FREED },
  { start: 1.7, land: HOME, end: HOME + 0.02, pose: FREED, into: 'mouth' },
];
const AIRBORNE = 1;
const BODY = new THREE.Vector3(0, 0.15, -0.55);
const CLODS = 17;
const TUFTS = 4;
const OUT = 0.4;
const BACK = 1.5;

const wayOf = ([across, back, up]: Spot, side: number): THREE.Vector3 => new THREE.Vector3(side * across, up, -back);
const bodyOf = (walk: Walk): Walk => (seconds) => {
  const at = walk(seconds);
  return at.y > AIRBORNE ? at.add(BODY) : at;
};
const placed = (at: THREE.Vector3, spot: Spot, side: number): THREE.Vector3 => wayOf(spot, side).add(at);

function stanceOf({ root }: Pose, side: number): THREE.Matrix4 {
  const up = wayOf(root, side).normalize();
  const out = wayOf([1, 0, 0], side);
  out.addScaledVector(up, -out.dot(up)).normalize();
  return new THREE.Matrix4().makeBasis(out, up, out.clone().cross(up));
}

function close(effects: Effects, walk: Walk, mouth: THREE.Vector3, steps: readonly Step[]): void {
  steps.forEach(({ start, land, end, pose, into, swing }, i) => {
    const isStill = land === start;
    if (isCalm() && (!isStill || swing)) return;
    const before = steps[i - 1]?.pose;
    const span = end - start;
    const rise = (land - start) / span;
    effects.later(start, () => SIDES.forEach((side) => {
      const stance = stanceOf(pose, side);
      const old = wayOf((before ?? pose).root, side).applyMatrix4(stance.clone().invert());
      effects.pieces.show('fang', into ? mouth : placed(walk(land), pose.tip, side), {
        size: pose.size,
        span,
        way: new THREE.Quaternion().setFromRotationMatrix(stance),
        ...(!isStill && { from: before ? placed(walk(start), before.tip, side) : mouth }),
        tilt: { from: Math.atan2(old.z, old.y), end: swing ?? rise },
        rise,
        fall: into ? 0.6 : 0.01,
      });
    }));
  });
}

function spray(effects: Effects, at: THREE.Vector3, count: number, pace: number, size: number, lift: number): void {
  effects.several(count, (share) => {
    const angle = share * FULL_TURN + spread(0.4);
    effects.crystals.toss(EARTH, at.clone().add(around(angle, 0.1, 0.05)), around(angle, pace * between(0.3, 1), lift * between(0.5, 1)), size * between(0.5, 1), between(0.55, 0.75), 9.5);
  });
}

function haze(effects: Effects, at: THREE.Vector3, count: number, size: number): void {
  effects.several(count, (share) => effects.sparks.emit({ look: 'dust', at: above(at, 0.12), velocity: around(share * FULL_TURN + spread(0.5), size * 1.3, 0.3), color: pick(DUST), size: size * between(0.7, 1.1), span: between(0.45, 0.65) }));
}

function furrow(effects: Effects, foot: THREE.Vector3, side: number): void {
  const rake = (share: number): THREE.Vector3 => footOf(placed(foot, [0.24 + OUT * share + 0.06 * Math.sin(share * 7 + side), BACK * share - 0.32, 0], side));
  const ahead = wayOf([OUT, BACK, 0], side);
  effects.later(TEAR + 0.05, () => effects.streams.run('pit', [-0.06, 0.2, 0.45, 0.7, 0.95].map(rake), { width: 0.66, tip: 0.7, span: GONE - TEAR - 0.05, grow: FREE - TEAR - 0.05, fade: 0.35, ragged: 0.7 }));
  effects.several(TUFTS, (share) => {
    const start = TEAR + 0.08 + (FREE - TEAR) * share;
    const root = rake(share);
    const away = wayOf([between(0.3, 1), between(0.5, 1.4), 0], side).multiplyScalar(between(0.5, 1));
    effects.later(start, () => effects.pieces.show('tuft', root.clone().add(away), { size: between(0.42, 0.58), span: GONE - start, from: root, turn: between(0, FULL_TURN), rise: 0.5, fall: 0.3 }));
  });
  effects.several(CLODS, (share) => {
    const start = TEAR + (FREE - TEAR) * share ** 0.42;
    effects.later(start, () => {
      const velocity = wayOf([1, 0, 0], side).multiplyScalar(between(-0.4, 1.2)).addScaledVector(ahead, between(0.3, 1.7)).setY(between(1.8, 3.6));
      effects.crystals.toss(EARTH, above(rake(share), 0.05), velocity, between(0.09, 0.17), GONE - start - 0.1, 9.5);
    });
  });
  effects.later(FREE, () => {
    spray(effects, rake(1), 16, 1.5, 0.11, 4);
    haze(effects, rake(0.9), 6, 0.9);
  });
}

export const kiba: Spell = {
  attack: (effects, { from, center, points: [target], walks: [path = () => target.clone()] }) => {
    const walk = bodyOf(path);
    haze(effects, center, 3, 0.35);
    close(effects, walk, from, CROSS);
    for (const side of SIDES) {
      const holeAt = (seconds: number): THREE.Vector3 => footOf(placed(walk(seconds), SHUT.tip, side));
      effects.later(SNAP, () => {
        spray(effects, holeAt(SNAP), 7, 1.3, 0.09, 2.6);
        haze(effects, holeAt(SNAP), 3, 0.45);
      });
      effects.later(LET_GO, () => spray(effects, holeAt(LET_GO), 4, 0.9, 0.08, 2.2));
    }
  },
  power: (effects, { center, points: [target], walks: [path] }) => {
    if (!target || !path) return;
    const walk = bodyOf(path);
    haze(effects, center, 6, 0.6);
    close(effects, walk, above(center, 1.4), BITE);
    for (const [wait, count, pace, size, lift, force] of [[FALL, 16, 2, 0.14, 3.6, 0.35], [CLENCH, 8, 1.3, 0.11, 2.5, 0.15]] as const) effects.later(wait, () => {
      effects.quake(target, 3, force);
      for (const side of SIDES) {
        const hole = footOf(placed(walk(wait), [0.24, -0.32, 0], side));
        spray(effects, hole, count, pace, size, lift);
        haze(effects, hole, count / 4, 0.55);
      }
    });
    for (const side of SIDES) furrow(effects, walk(TEAR), side);
  },
};
