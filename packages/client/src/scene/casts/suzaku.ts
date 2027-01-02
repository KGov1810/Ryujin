import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { isCalm } from '../motion.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, lying, MANY, SIGHT } from './ground.ts';
import { shrineOf } from './ibuki.ts';
import type { Road, Spell, Walk } from './spell.ts';

const EMBERS = ['#ff9a2c', '#e8541a', '#d8420f', '#3a211a'];
export const GILT = ['#ffdf80', '#edb13a', '#c98d22'];
const SOOT = '#3a2622';
export const GILDED = new THREE.Color(1.1, 1.85, 2.4);
const WARM = '#ffc872';
const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);
const SCREEN_UP = new THREE.Vector3(0, 0.48, -0.88);

const FLIGHT = 0.2;
const DART = 1.35;
const STUCK = 0.6;
const OVERLAP = 0.14;
const CHEST = SIGHT.clone().multiplyScalar(0.95).setY(1.3);
const WING = { feathers: 9, size: 1.3, span: 0.76, slap: [0.2, 0.36], beat: 1.1, charred: 5 } as const;

const FAN = { feathers: 5, step: 0.46, size: 2.7, open: 0.1, gone: 0.58, climb: 13, flight: 0.3 };
const WIND = new THREE.Vector3(0.32, -1, 0.1).normalize();
const FALL = 0.4;
const SPEED = 17;
const FIRST = 0.92;
const WAVE = 0.36;
const BURNING = 0.9;
const GRASS = { most: 54, crowd: 22, stay: 0.6, clear: 1.2, apart: 1.1, margin: 1.8 };
const MOST_FOLLOWED = 40;
const SHRINE = { start: 0.95, land: 0.8, high: 6.2, size: 1.6, top: 1.75 };

export interface Quill {
  root: THREE.Vector3;
  way: THREE.Quaternion;
  long: number;
}

const chestOf = (at: THREE.Vector3): THREE.Vector3 => at.clone().add(CHEST);
const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const basis = (x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3): THREE.Quaternion => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));

function shown(shaft: THREE.Vector3, face: THREE.Vector3): THREE.Quaternion {
  const up = shaft.clone().normalize();
  const side = up.clone().cross(face).normalize();
  return basis(side, up, side.clone().cross(up));
}

export function quillOf(middle: THREE.Vector3, side: number, share: number, size: number): Quill {
  const high = (0.15 + 0.85 * Math.sin(share * 1.75) ** 0.85) * size;
  const root = middle.clone().add(new THREE.Vector3(side * (0.06 + share * 0.8) * size, high * 0.4, -0.3 * size - high * 0.5));
  const angle = -0.4 + 1.65 * share ** 1.15;
  return { root, way: shown(new THREE.Vector3(side * Math.cos(angle), Math.sin(angle) * 0.62, -Math.sin(angle) * 0.78), SIGHT), long: (0.78 + 0.62 * share) * size };
}

export function embers(effects: Effects, at: THREE.Vector3, count: number, pace: number, size: number, colors: readonly string[] = EMBERS): void {
  effects.several(count, (share) => effects.sparks.emit({ look: 'petal', at, velocity: around(share * FULL_TURN + spread(0.5), pace * between(0.4, 1), pace * between(0.6, 1.3)), color: pick(colors), size: size * between(0.7, 1.3), span: between(0.35, 0.55), gravity: 5 }));
}

function carried(effects: Effects, walk: Walk, start: number, span: number, way: THREE.Quaternion, size: number): void {
  effects.pieces.show('plume', chestOf(walk(start + span)), { size, span, way, from: chestOf(walk(start)), rise: 1, fall: 0.5 });
}

function spreadWing(effects: Effects, at: THREE.Vector3, side: number): void {
  const { feathers, size, span, slap: [start, end], beat, charred } = WING;
  for (let i = 0; i < feathers; i++) {
    const share = i / (feathers - 1);
    const { root, way, long } = quillOf(above(at, -0.3), side, share, size);
    const wait = 0.06 * share;
    const stay = span - wait - 0.12 * share;
    effects.later(wait, () => effects.pieces.show('plume', root, { size: long, span: stay, way, tilt: { from: 0, to: beat, start: (start - wait) / stay, end: (end - wait) / stay }, rise: 0.16, fall: 0.4 }));
    if (i < feathers - charred) continue;
    effects.later(span - 0.3, () => effects.pieces.show('plume', root, { size: long, span: 0.34, way, tilt: { from: beat, to: beat }, tint: SOOT, rise: 0.001, fall: 0.95 }));
  }
}

function openTail(effects: Effects, center: THREE.Vector3, back: THREE.Vector3, isOwn: boolean): void {
  const { feathers, step, size, open, gone, climb, flight } = FAN;
  const middle = back.clone().multiplyScalar(0.7).add(SCREEN_UP);
  const way = shown(middle, SIGHT);
  for (let i = 0; i < feathers; i++) {
    const rank = i - (feathers - 1) / 2;
    const turned = way.clone().multiply(new THREE.Quaternion().setFromAxisAngle(FORWARD, -rank * step));
    const shaft = UP.clone().applyQuaternion(turned);
    const root = above(center, 1).addScaledVector(back, 0.6).addScaledVector(shaft, 0.25);
    const wait = open + 0.03 * Math.abs(rank);
    const leaving = gone + 0.025 * i;
    if (isOwn) effects.later(wait, () => effects.pieces.show('plume', root, { size, span: leaving - wait + 0.05, way: turned, rise: 0.55, fall: 0.02, sway: 0.03 }));
    if (!isCalm()) effects.later(leaving, () => effects.pieces.show('plume', root.clone().addScaledVector(shaft, climb), { size, span: flight, way: turned, from: root, rise: 1, fall: 0.1 }));
  }
}

function drop(effects: Effects, at: THREE.Vector3, land: number, size: number, stay: number): THREE.Quaternion {
  const way = shown(WIND.clone().negate().add(new THREE.Vector3(spread(0.25), 0, -0.7)), SIGHT.clone().add(new THREE.Vector3(spread(0.9), 0, 0)));
  const span = FALL + stay;
  effects.later(land - FALL, () => effects.pieces.show('plume', at, { size, span, way, from: at.clone().addScaledVector(WIND, -SPEED * FALL), rise: FALL / span, fall: (stay * 0.6) / span }));
  return way;
}

function grassOf(effects: Effects, road: Road, center: THREE.Vector3, count: number): THREE.Vector3[] {
  const { clear, apart, margin } = GRASS;
  const { min, max } = new THREE.Box3().setFromPoints(road.map(({ at }) => at)).expandByScalar(margin);
  const spots: THREE.Vector3[] = [];
  const isFree = (spot: THREE.Vector3): boolean => flat(spot, center) > clear && road.every(({ at }) => flat(at, spot) > clear) && spots.every((other) => flat(other, spot) > apart);
  for (let i = 0; i < count * 10 && spots.length < count; i++) {
    const spot = new THREE.Vector3(between(min.x, max.x), 0, between(min.z, max.z));
    if (isFree(spot)) spots.push(lying(effects, spot, 0));
  }
  return spots;
}

function rain(effects: Effects, road: Road, center: THREE.Vector3, count: number): void {
  grassOf(effects, road, center, count).forEach((spot, i) => {
    const land = FIRST + WAVE * 1.6 * ((i * 0.382) % 1);
    const size = between(1.05, 1.5);
    const way = drop(effects, spot, land, size, GRASS.stay);
    effects.later(land + GRASS.stay * 0.35, () => {
      effects.pieces.show('plume', spot, { size, span: GRASS.stay * 0.75, way, tint: SOOT, rise: 0.001, fall: 0.9 });
      embers(effects, above(spot, size * 0.7), 2, 0.8, 0.09);
    });
  });
}

function burn(effects: Effects, walk: Walk, land: number, isFull: boolean, isFollowed: boolean): void {
  const way = drop(effects, chestOf(walk(land)), land, 1.25, isFollowed ? OVERLAP : BURNING * 0.7);
  effects.later(land, () => {
    if (isFollowed) carried(effects, walk, land, BURNING, way, 1.25);
    embers(effects, chestOf(walk(land)), isFull ? 5 : 2, 1.5, 0.1);
  });
  for (const again of [0.3, 0.6]) effects.later(land + again, () => embers(effects, above(walk(land + again), 0.7), isFull ? 3 : 1, 1, 0.1));
}

function bless(effects: Effects, shrine: THREE.Vector3): void {
  const { start, land, high, size, top } = SHRINE;
  const at = above(shrine, top);
  const span = 2.46 - start;
  effects.later(start, () => effects.pieces.show('plume', at, { size, span, tint: GILDED, way: shown(new THREE.Vector3(-0.75, 0.5, -0.45), SIGHT), from: above(at, high), rise: land / span, fall: 0.12, sway: 0.08 }));
  effects.later(start + land, () => {
    effects.sparks.emit({ look: 'sun', at: above(shrine, 0.9), color: WARM, size: 2, span: 0.65 });
    embers(effects, at, 12, 1.5, 0.13, GILT);
  });
}

export const suzaku: Spell = {
  attack: (effects, { from, center, walks: [walk] }) => {
    const at = chestOf(walk!(FLIGHT));
    const way = shown(from.clone().sub(at).setY(Math.max(0.4, from.y - at.y)), SIGHT);
    const span = FLIGHT + OVERLAP;
    effects.pieces.show('plume', at, { size: DART, span, way, from, rise: FLIGHT / span, fall: 0.1 });
    effects.ribbons.trail('fire', from, at, 0.08, 0, FLIGHT * 1.6);
    effects.later(FLIGHT, () => {
      carried(effects, walk!, FLIGHT, STUCK, way, 1.05);
      spreadWing(effects, walk!(FLIGHT), at.x < center.x ? -1 : 1);
      embers(effects, at, 9, 2, 0.085);
    });
    effects.later(FLIGHT + 0.26, () => embers(effects, chestOf(walk!(FLIGHT + 0.26)), 14, 2.2, 0.09));
  },
  power: (effects, { center, points, walks, road, copied, shrine = shrineOf(road, center) }) => {
    const back = center.clone().sub(points[0] ?? shrine).setY(0).normalize();
    embers(effects, above(center, 1), 8, 1.4, 0.1);
    openTail(effects, center, back, !copied);
    walks.forEach((walk, i) => burn(effects, walk, FIRST + WAVE * ((i * 0.382) % 1), walks.length <= MANY, walks.length <= MOST_FOLLOWED));
    rain(effects, road, center, walks.length <= MANY ? GRASS.most : GRASS.crowd);
    bless(effects, shrine);
  },
};
