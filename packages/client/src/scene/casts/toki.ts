import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { plantedAt } from '../holds.ts';
import { isCalm } from '../motion.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, CHEST, footOf, MANY, roadPath, SIGHT } from './ground.ts';
import { shrineOf } from './ibuki.ts';
import type { Road, Spell, Walk } from './spell.ts';

interface Leg {
  start: number;
  end: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  way: THREE.Quaternion;
  size: number;
  tilt?: [from: number, to: number];
  fall?: number;
  lap?: number;
}

const BRASS = ['#d9bd78', '#a47b40', '#e2c17a'];
const CLOTH = '#8e2a22';
const GRIT = ['#a58a5d', '#7d6845', '#c4a873'];
export const DUST = ['#c9ae80', '#b79c70'];
const UP = new THREE.Vector3(0, 1, 0);
const DIAL = new THREE.Vector3(0, 1.5, 0.35);
const LAP = 0.018;
const PIECES = 160;

const HIT = 0.2;
const THROUGH = 0.27;
const TURNED = 0.47;
const HOME = 0.74;
const STUCK = 0.45;
const DART = 1.9;
const BEYOND = 1.5;
const ASIDE = 0.9;
const LIFT = 0.5;

export const STRIKE = 0.6;
const LEAVE = 0.12;
const HOVER = 0.32;
const LANDS = STRIKE - 0.02;
const AIMED = LANDS - 0.09;
const DROP = 1.3;
const FAN = { reach: 1.9, rise: 1, spread: 0.55 };
const GROUND = -0.12;
export const AIRBORNE = 1;
const LANE = 0.55;
const HUNG = 1.7;

export const dialOf = (center: THREE.Vector3): THREE.Vector3 => center.clone().add(DIAL);

function facing(tail: THREE.Vector3, face: THREE.Vector3): THREE.Quaternion {
  const up = tail.clone().normalize();
  const side = up.clone().cross(face).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(side, up, side.clone().cross(up)));
}

function fly(effects: Effects, { start, end, from, to, way, size, tilt: [first, last] = [0, 0], fall = 0.001, lap = LAP }: Leg): void {
  const span = end - start + lap;
  const rise = (end - start) / span;
  effects.later(start, () => effects.pieces.show('clockhand', to, { size, span, way, from, tilt: { from: first, to: last, start: 0, end: rise }, rise, fall }));
}

function file(effects: Effects, at: THREE.Vector3, way: THREE.Vector3, count: number, colors: readonly string[]): void {
  effects.several(count, () => effects.sparks.emit({ look: 'petal', at, velocity: way.clone().multiplyScalar(between(0.3, 2.6)).add(new THREE.Vector3(spread(1.3), between(0.8, 3.2), spread(1.3))), color: pick(colors), size: between(0.07, 0.13), span: between(0.35, 0.55), gravity: 10 }));
}

function headingsOf(road: Road, shrine: THREE.Vector3): (at: THREE.Vector3) => THREE.Vector3 {
  const entrance = road.reduce((first, cell) => (cell.order > first.order ? cell : first), { at: shrine, order: -Infinity }).at;
  const flight = new THREE.Line3(entrance, shrine);
  const legs = roadPath(road, shrine, Infinity).flatMap((run) => run.slice(1).map((end, i) => new THREE.Line3(footOf(run[i]!), footOf(end))));
  return (at) => {
    const foot = footOf(at);
    const gap = (leg: THREE.Line3): number => leg.closestPointToPoint(foot, true, new THREE.Vector3()).distanceTo(foot);
    const leg = at.y > AIRBORNE ? flight : legs.reduce((best, other) => (gap(other) < gap(best) ? other : best), legs[0] ?? flight);
    return leg.delta(new THREE.Vector3()).setY(0).normalize();
  };
}

export function standOf(id: number, at: THREE.Vector3, heading: THREE.Vector3): THREE.Vector3 {
  const lane = (((id * 37) % 11) / 11 - 0.5) * LANE;
  return at.clone().add(new THREE.Vector3(heading.z * lane, GROUND, -heading.x * lane));
}

function plunge(effects: Effects, hub: THREE.Vector3, id: number, stand: THREE.Vector3, girth: number, blows: number): void {
  const { foot, way: lean, length: size } = plantedAt(id, stand, girth);
  const landed = new THREE.Quaternion().setFromUnitVectors(UP, lean);
  const angle = Math.atan2(stand.z - hub.z, stand.x - hub.x) + FAN.spread * (((id * 0.618) % 1) * 2 - 1);
  const out = around(angle, 1, 0.3).normalize();
  const poised = above(hub, FAN.rise).addScaledVector(out, FAN.reach * (0.85 + 0.3 * ((id * 0.382) % 1)) + size / 2);
  const high = foot.clone().addScaledVector(lean, DROP);
  const axis = lean.clone().cross(out).normalize();
  const face = axis.clone().cross(lean);
  const raised = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(axis, lean, face));
  const laid = Math.atan2(-out.dot(face), -out.dot(lean));
  const twisted = raised.angleTo(landed) < Math.PI / 2 ? raised : raised.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.PI));
  fly(effects, { start: LEAVE, end: HOVER, from: hub.clone().addScaledVector(out, size * 0.6), to: poised, way: raised, size, tilt: [laid, laid] });
  fly(effects, { start: HOVER, end: AIMED, from: poised, to: high, way: raised, size, tilt: [laid, 0] });
  for (let i = 0; i < blows; i++) {
    const [start, end] = [i, i + 1].map((blow) => blow / blows);
    const timeAt = (share: number): number => AIMED + (LANDS - AIMED) * share;
    fly(effects, { start: timeAt(start!), end: timeAt(end!), from: high.clone().lerp(foot, start!), to: high.clone().lerp(foot, end!), way: twisted.clone().slerp(landed, end!), size, lap: i === blows - 1 ? 3 * LAP : LAP });
  }
}

function halt(effects: Effects, foot: THREE.Vector3, isFull: boolean): void {
  effects.several(isFull ? 8 : 4, (share) => effects.sparks.emit({ look: 'petal', at: foot.clone().add(around(share * FULL_TURN + spread(0.4), between(0.3, 0.95), between(0.15, 1.5))), color: pick(GRIT), size: between(0.05, 0.085), span: HUNG }));
  effects.several(isFull ? 4 : 1, (share) => effects.sparks.emit({ look: 'dust', at: foot.clone().add(around(share * FULL_TURN + spread(0.5), between(0.35, 0.7), between(0.1, 0.5))), color: pick(DUST), size: between(0.35, 0.55), span: between(1, HUNG) }));
}

const isHeld = (walk: Walk): boolean => walk(1).equals(walk(0));

export const toki: Spell = {
  attack: (effects, { from, center, points: [target], walks: [walk], copied }) => {
    const hub = copied ? from.clone() : dialOf(center);
    const aim = (walk?.(HIT) ?? target.clone()).addScaledVector(SIGHT, CHEST);
    const ahead = aim.clone().sub(hub).setY(0);
    if (ahead.lengthSq() === 0) ahead.set(1, 0, 0);
    ahead.normalize();
    const side = new THREE.Vector3(-ahead.z, 0, ahead.x).multiplyScalar(ahead.x < 0 ? -1 : 1);
    const way = facing(ahead.clone().setY(-0.2).negate(), SIGHT);
    const beyond = aim.clone().addScaledVector(ahead, BEYOND);
    const back = above(beyond, LIFT).addScaledVector(side, ASIDE).addScaledVector(ahead, -0.4);
    effects.later(HIT, () => file(effects, aim, ahead, 16, [...BRASS, CLOTH]));
    if (isCalm()) {
      effects.pieces.show('clockhand', aim, { size: DART, span: STUCK, way, rise: 0.05 });
      return;
    }
    fly(effects, { start: 0, end: HIT, from: hub.clone().addScaledVector(ahead, DART / 2), to: aim, way, size: DART });
    fly(effects, { start: HIT, end: THROUGH, from: aim, to: beyond, way, size: DART });
    fly(effects, { start: THROUGH, end: TURNED, from: beyond, to: back, way, size: DART, tilt: [0, Math.PI] });
    fly(effects, { start: TURNED, end: HOME, from: back, to: hub, way, size: DART, tilt: [Math.PI, Math.PI], fall: 0.45 });
    effects.later(0.07, () => effects.ribbons.cut('glint', hub, beyond, 0.05, 0, 0.7));
    const bow = ahead.x < 0 ? 1 : -1;
    effects.later(THROUGH + 0.05, () => effects.ribbons.cut('glint', beyond, back, 0.08, bow * 0.8, 0.45));
    effects.later(TURNED + 0.08, () => effects.ribbons.cut('glint', back, hub, 0.05, bow * 0.2, 0.6));
  },
  power: (effects, { center, points, walks, road, ids, girths, shrine = shrineOf(road, center) }) => {
    const hub = dialOf(center);
    file(effects, hub, new THREE.Vector3(), 8, BRASS);
    const held = walks.map((walk, i) => ({ id: ids?.[i] ?? i, girth: girths?.[i] ?? 1, at: walk(0), walk })).filter(({ walk }) => isHeld(walk));
    const blows = THREE.MathUtils.clamp(Math.trunc(PIECES / held.length) - 2, 1, 3);
    const headingAt = headingsOf(road, shrine);
    for (const { id, girth, at } of held) {
      const stand = standOf(id, at, headingAt(at));
      const { foot, way, length } = plantedAt(id, stand, girth);
      if (!isCalm()) plunge(effects, hub, id, stand, girth, blows);
      effects.later(AIMED, () => effects.ribbons.cut('glint', foot.clone().addScaledVector(way, length + DROP), foot, 0.07, 0, 0.28));
      effects.later(STRIKE, () => halt(effects, foot, points.length <= MANY));
    }
  },
};
