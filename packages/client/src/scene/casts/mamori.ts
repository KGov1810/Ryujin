import * as THREE from 'three';
import { ARRIVAL, perch } from '../charms.ts';
import type { Effects } from '../effects.ts';
import { isCalm } from '../motion.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf } from './ground.ts';
import type { Road, Spell } from './spell.ts';

const INK = '#ff3a22';
const DROPS = ['#d92c1a', '#a81512'];
const ASH = ['#1f1816', '#3b302b', '#5c4f47'];
const CHARRED = '#3a2a25';

const STUCK = [
  { x: -0.16, y: 0.74, z: 0.1, turn: 0.35, size: 0.5, wait: 0, flight: 0.18 },
  { x: 0.22, y: 0.62, z: 0.14, turn: -0.4, size: 0.46, wait: 0.03, flight: 0.18 },
  { x: 0, y: 0.42, z: 0.26, turn: -0.06, size: 0.46, wait: 0.06, flight: 0.18 },
];
const FLAT = -0.75;
const TUMBLE = [-2.3, 0.35] as const;
const THREAD = 0.028;
const FLAME = 0.45;
const LAG = 0.14;
const BURNING = 0.3;

const SIGNS = [
  { shift: 0, rise: 0.95, lean: 0, size: 0.72, strokes: [[0.5, 0.02, 0.5, 0.24], [0.14, 0.3, 0.9, 0.24], [0.2, 0.56, 0.84, 0.5], [0.58, 0.36, 0.42, 1]] },
  { shift: 0.62, rise: 0.55, lean: -0.2, size: 0.56, strokes: [[0.16, 0.12, 0.84, 0.06], [0.76, 0.1, 0.2, 0.6], [0.16, 0.62, 0.86, 0.9]] },
  { shift: -0.62, rise: 0.55, lean: 0.2, size: 0.56, strokes: [[0.5, 0, 0.5, 0.6], [0.12, 0.26, 0.9, 0.2], [0.16, 0.86, 0.88, 0.8]] },
] as const;
const SIGN_SPAN = 0.42;
const BRUSH = 0.62;
const BOW = 0.12;
const UP = new THREE.Vector3(0, 0.48, -0.88);
const VIEW = new THREE.Vector3(0, 0.88, 0.48);
const RIGHT = new THREE.Vector3(1, 0, 0);

const WAVES = [0.06, 0.26, 0.46];
const BLADES = ['#4f8f2c', '#7fae45', '#a9c466'];
const WAVE_PACE = 13;
const TUFTS = 42;
const LAWN = 5.2;
const CLEAR_OF_ROAD = 1.05;
const CLEAR_OF_DRAGON = 0.85;

const LEAVE = 0.56;
const FLIGHT = 0.46;
const GAP = 0.03;
const GATHER = 1.62;
const TIED = 2.16;
const MOST = 8;
const FLYING = 104;
const ARMOUR = [[1, 0], [-1, 0], [1, 2], [-1, 2], [1, 1], [-1, 1], [1, 3], [-1, 3]] as const;
const PLATE = 0.5;
const SCALE = 0.8;
const CORD = 0.045;

const onBack = (center: THREE.Vector3): THREE.Vector3 => center.clone().add(new THREE.Vector3(spread(0.3), between(1, 1.3), spread(0.2)));

function pull(effects: Effects, from: THREE.Vector3, to: THREE.Vector3, width: number, flight: number, rest: number): void {
  const arch = Math.max(0, 0.3 * Math.hypot(to.x - from.x, to.z - from.z) - 0.5 * Math.abs(to.y - from.y));
  if (!isCalm()) effects.ribbons.cord(from, to, width, -arch, flight + rest, from, flight);
}

function sign(effects: Effects, at: THREE.Vector3, { shift, rise, lean, size, strokes }: (typeof SIGNS)[number]): void {
  const up = UP.clone().applyAxisAngle(VIEW, lean);
  const right = RIGHT.clone().applyAxisAngle(VIEW, lean);
  const leap = RIGHT.clone().multiplyScalar(shift).addScaledVector(UP, rise);
  const middle = at.clone().add(leap).addScaledVector(VIEW, 0.3);
  const spotOf = (x: number, y: number): THREE.Vector3 => middle.clone().addScaledVector(right, (x - 0.5) * size).addScaledVector(up, (0.5 - y) * size);
  for (const [x, y, endX, endY] of strokes) {
    const [head, tail] = [spotOf(x, y), spotOf(endX, endY)];
    const way = head.clone().sub(tail);
    const long = way.length();
    const face = new THREE.Matrix4().makeBasis(VIEW, way.normalize(), VIEW.clone().cross(way));
    effects.pieces.show('fang', tail, { size: new THREE.Vector3(BOW, long * 1.15, BRUSH), span: SIGN_SPAN, way: new THREE.Quaternion().setFromRotationMatrix(face), from: tail.clone().addScaledVector(leap, -0.8), tint: INK, rise: 0.4, fall: 0.45 });
  }
}

function burn(effects: Effects, at: THREE.Vector3): void {
  effects.several(7, (share) => effects.sparks.emit({ look: 'petal', at, velocity: around(share * FULL_TURN + spread(0.4), between(0.9, 1.9), between(1.4, 2.8)), color: pick(DROPS), size: between(0.06, 0.1), span: 0.4, gravity: 9 }));
  effects.several(12, (share) => effects.sparks.emit({ look: 'petal', at: at.clone().add(around(share * FULL_TURN, 0.25, spread(0.2))), velocity: around(share * FULL_TURN + spread(0.5), between(0.2, 0.7), between(0.3, 1.1)), color: pick(ASH), size: between(0.05, 0.08), span: between(0.45, 0.7), gravity: 4 }));
}

function blow(effects: Effects, center: THREE.Vector3): void {
  effects.several(9, (share) => {
    const angle = share * FULL_TURN + spread(0.35);
    effects.sparks.emit({ look: 'petal', at: footOf(center).add(around(angle, between(0.7, 1), 0.15)), velocity: around(angle, between(2, 3.4), between(0.6, 1.3)), color: pick(BLADES), size: between(0.06, 0.1), span: 0.42, gravity: 5 });
  });
}

function grass(effects: Effects, center: THREE.Vector3, road: Road, dragons: readonly THREE.Vector3[]): void {
  const isFree = (at: THREE.Vector3): boolean => road.every((cell) => footOf(cell.at).distanceTo(at) > CLEAR_OF_ROAD) && dragons.every((dragon) => footOf(dragon).distanceTo(at) > CLEAR_OF_DRAGON);
  effects.several(TUFTS, (share) => {
    const angle = share * TUFTS * 2.4 + spread(0.3);
    const far = 1 + (LAWN - 1) * Math.sqrt(share) + spread(0.2);
    const at = footOf(center).add(around(angle, far, 0));
    if (!isFree(at)) return;
    const size = between(0.5, 0.75);
    effects.later(pick(WAVES) + far / WAVE_PACE, () => effects.pieces.show('tuft', at.setY(-0.06), { size: new THREE.Vector3(size, size * 1.3, size), span: 0.38, turn: Math.PI / 2 - angle, tilt: { from: 0.1, to: 1, start: 0.05, end: 0.45 }, rise: 0.2, fall: 0.6 }));
  });
}

function shelter(effects: Effects, center: THREE.Vector3, dragon: THREE.Vector3, count: number, stands: () => boolean): void {
  let isThere = true;
  const stays = (): boolean => (isThere &&= stands());
  for (let i = 0; i < count; i++) {
    const [side, row] = ARMOUR[i]!;
    const low = row > 1 ? 1 : 0;
    const seat = dragon.clone().add(new THREE.Vector3(side * (0.42 + 0.2 * low), 1.15 - 0.32 * low, row % 2 ? -0.18 : 0.26));
    const wait = LEAVE + i * GAP;
    const turn = side * (0.75 + 0.2 * low);
    effects.later(wait, () => stays() && effects.pieces.show('talisman', seat, { size: PLATE, span: GATHER + 0.08 - wait, from: onBack(center), turn, tilt: { from: TUMBLE[i % 2]!, to: -0.85, end: FLIGHT / (GATHER + 0.08 - wait) }, rise: FLIGHT / (GATHER + 0.08 - wait), fall: 0.06, stays }));
    effects.later(GATHER, () => {
      if (!stays()) return;
      const { at, way, size } = perch(dragon, i, SCALE);
      const span = TIED - GATHER - (i < 3 ? 0 : 0.14);
      effects.pieces.show('talisman', at, { size, way, span, from: seat, rise: (ARRIVAL - GATHER) / span, fall: 0.1, stays });
    });
  }
  const shoulder = above(dragon, 1.1);
  const back = above(center, 1.2);
  if (dragon.distanceTo(center) > 0) effects.later(LEAVE, () => stays() && pull(effects, back, shoulder, CORD, FLIGHT, 0.14));
}

export const mamori: Spell = {
  attack: (effects, { from, center, walks: [walk], copied }) => {
    if (!walk) return;
    const middle = walk((STUCK[0]!.flight + FLAME) / 2 - LAG);
    STUCK.forEach(({ x, y, z, turn, size, wait, flight }, i) => {
      const at = middle.clone().add(new THREE.Vector3(x, y, z));
      const style = { size, turn };
      const start = copied ? from : onBack(center);
      effects.later(wait, () => {
        effects.pieces.show('talisman', at, { ...style, from: start, span: FLAME - wait, tilt: { from: TUMBLE[i % 2]!, to: FLAT, end: flight / (FLAME - wait) }, rise: flight / (FLAME - wait), fall: 0.02 });
        pull(effects, start, at, THREAD, flight, 0.05);
      });
      effects.later(FLAME, () => effects.pieces.show('talisman', at, { ...style, span: BURNING, tint: CHARRED, tilt: { from: FLAT, to: FLAT - 0.9, end: 1 }, rise: 0.02, fall: 0.8 }));
    });
    effects.later(FLAME, () => {
      const at = above(walk(FLAME), 0.6);
      for (const one of SIGNS) sign(effects, at, one);
      burn(effects, at);
    });
  },
  power: (effects, { center, road, dragons, stands = () => true }) => {
    for (const wave of WAVES) effects.later(wave, () => blow(effects, center));
    grass(effects, center, road, dragons);
    const count = THREE.MathUtils.clamp(Math.trunc(FLYING / 2 / dragons.length), 1, MOST);
    dragons.forEach((dragon, i) => shelter(effects, center, dragon, count, () => stands(i)));
  },
};
