import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { isCalm } from '../motion.ts';
import { between, pick, spread } from './chance.ts';
import { above, roadPath, SIGHT } from './ground.ts';
import type { Road, Spell, Walk } from './spell.ts';

type Line = readonly [THREE.Vector3, THREE.Vector3];

const CHIPS = ['#2e3947', '#7c2430', '#b48d4c', '#e4ebf2'];
const WAIST = new THREE.Vector3(0, 0.5, -0.2).addScaledVector(SIGHT, 0.65);
const BELLY = WAIST.clone().add(new THREE.Vector3(0, 0.4, -0.3));
const SCREEN_UP = new THREE.Vector3(0, SIGHT.z, -SIGHT.y);
const AIRBORNE = 1;
const PARTED = 0.5;
const FADE = 0.12;

const AIMED = 0.4;
const DIAGONAL = { x: 0.66, z: 0.75 };
const DRAW = 0.08;
const HIT = 0.2;
const SHEATHED = 0.36;
const STEP = 0.14;
const STEPS = [0, 1, 2, 3].map((step) => SHEATHED + 0.44 + step * STEP);

const STROKE = 0.33;
const STRIDE = 1.8;
const STREAMS = 40;
export const OPENING = 1.1;
const SCARRED = OPENING + 0.3;
const HEALING = 0.9;

const cutOf = (at: THREE.Vector3): THREE.Vector3 => at.clone().add(at.y > AIRBORNE ? BELLY : WAIST);
const lineAt = (at: THREE.Vector3, way: THREE.Vector3, before: number, after = before): Line => [at.clone().addScaledVector(way, -before), at.clone().addScaledVector(way, after)];

function headingOf(walk: Walk, seconds: number): THREE.Vector3 {
  const way = walk(seconds + 0.2).sub(walk(seconds)).setY(0);
  return way.lengthSq() > 0 ? way.normalize() : new THREE.Vector3(1, 0, 0);
}

function strokesOf(road: Road, center: THREE.Vector3, radius: number): THREE.Vector3[][] {
  const isReached = ({ x, z }: THREE.Vector3): boolean => Math.hypot(x - center.x, z - center.z) <= radius;
  return roadPath(road, center, radius + STRIDE).filter((path) => path.some(isReached)).map((path) => path.slice(path.findIndex(isReached)).map(cutOf));
}

function glint(effects: Effects, at: THREE.Vector3, size: number): void {
  for (const [angle, share] of [[0.5, 1], [1.95, 0.42]] as const) {
    const needle = new THREE.Vector3(Math.cos(angle), 0, 0).addScaledVector(SCREEN_UP, Math.sin(angle));
    effects.ribbons.cut('cobweb', ...lineAt(at, needle, size * share), size * share * 0.09, 0, 0.24);
    effects.ribbons.beam('cobweb', ...lineAt(at, needle, size * share * 0.7), size * share * 0.1, 0.2);
  }
}

function chip(effects: Effects, at: THREE.Vector3, way: THREE.Vector3, count: number, size: number): void {
  effects.several(count, (share) => {
    const side = share < 0.5 ? 1 : -1;
    const velocity = way.clone().multiplyScalar(spread(1.6)).addScaledVector(SCREEN_UP, side * between(0.9, 2.1)).setY(between(0.9, 2));
    effects.sparks.emit({ look: 'petal', at: at.clone().addScaledVector(way, spread(0.25)), velocity, color: pick(CHIPS), size: size * between(0.7, 1.2), span: between(0.45, 0.65), gravity: 7 });
  });
}

function scar(effects: Effects, walk: Walk): void {
  const [before, after] = [walk(SCARRED), walk(SCARRED + HEALING)];
  if (isCalm() || before.equals(after)) return;
  const way = after.clone().sub(before).normalize();
  const up = SIGHT.clone().addScaledVector(way, -SIGHT.dot(way)).normalize();
  const stance = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(way, up, way.clone().cross(up)));
  effects.later(SCARRED, () => effects.pieces.show('star', cutOf(after), { size: new THREE.Vector3(0.9, 0.05, 0.1), span: HEALING, way: stance, from: cutOf(before), rise: 1, fall: 0.2 }));
}

export const iai: Spell = {
  attack: (effects, { from, center, points: [target], walks: [path = () => target.clone()], copied }) => {
    const walk: Walk = (seconds) => above(path(seconds), -AIMED);
    const way = new THREE.Vector3(target.x < center.x ? -DIAGONAL.x : DIAGONAL.x, 0, target.z < center.z ? -DIAGONAL.z : DIAGONAL.z);
    const sheath = from.clone().lerp(center, 0.5).setY(from.y);
    if (!copied) for (const [wait, at] of [[0, from], [SHEATHED - 0.06, sheath]] as const) effects.later(wait, () => glint(effects, at, 0.55));
    effects.later(DRAW, () => effects.streams.run('steel', lineAt(cutOf(walk(HIT)), way, 2, 2.7), { width: 0.1, span: SHEATHED + 0.06 - DRAW, grow: 0.11, fade: 0.1, ragged: 0 }));
    effects.later(SHEATHED, () => {
      const at = cutOf(walk(SHEATHED + 0.05));
      effects.streams.run('steel', lineAt(at, way, 1.15), { width: 0.28, span: PARTED, grow: 0.01, fade: 0.1, ragged: 0.01 });
      chip(effects, at, way, 10, 0.09);
    });
    const isFelled = path(0).equals(path(1));
    if (!isFelled) for (const wait of STEPS) effects.later(wait, () => effects.streams.run('steel', lineAt(cutOf(walk(wait)), way, 0.5), { width: 0.1, span: STEP + 0.02, grow: 0.01, fade: 0.02, ragged: 0 }));
  },
  power: (effects, { center, radius, points, walks, road, copied }) => {
    const style = { span: OPENING + PARTED + FADE - STROKE, grow: 0.14, fade: FADE, ragged: OPENING - STROKE };
    const strokes = strokesOf(road, center, radius);
    const flying = walks.filter((_, i) => points[i]!.y > AIRBORNE).slice(0, STREAMS - strokes.length);
    const hilt = center.clone().add((points[0] ?? center).clone().sub(center).setY(0).normalize().setY(0.9));
    if (!copied) for (const wait of [0.05, OPENING - 0.08]) effects.later(wait, () => glint(effects, hilt, 0.8));
    effects.later(STROKE, () => {
      for (const stroke of strokes) effects.streams.run('steel', stroke, { ...style, width: 0.2 });
      for (const walk of flying) effects.streams.run('steel', lineAt(cutOf(walk(OPENING + PARTED / 2)), headingOf(walk, OPENING), 1.2), { ...style, width: 0.28 });
    });
    for (const walk of walks) {
      effects.later(OPENING, () => chip(effects, cutOf(walk(OPENING)), headingOf(walk, OPENING), 5, 0.12));
      scar(effects, walk);
    }
  },
};
