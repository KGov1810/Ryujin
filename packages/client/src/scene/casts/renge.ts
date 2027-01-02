import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { isCalm } from '../motion.ts';
import type { PieceStyle } from '../pieces.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, CHEST, sideOf } from './ground.ts';
import type { Road, Spell, Walk } from './spell.ts';

const GOLD = ['#ffdb62', '#f0bf45', '#d99f26'];
const GLOW = '#f2c95a';
const STAMEN = new THREE.Color(1.2, 1.35, 0.2);
const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);

const SHUT = 0.22;
const BURST = 0.46;
const GONE = 1.05;
const BEHIND = 0.33;
const BUD = { petals: 6, root: 0.46, long: 1.55, wide: 0.92, closed: 0.26, loose: -1.35, lean: -0.22 };
const OUTER = { petals: 6, root: 0.26, long: 1.15, wide: 1.15, closed: 0.1, open: -1.12, turn: 0 };
const INNER = { petals: 4, root: 0.16, long: 0.85, wide: 1.1, closed: 0, open: -0.65, turn: 0.5 };
const SEAT = 0.22;
const SETTLED = new THREE.Vector3(0, -0.4, 0.1);
const AIRBORNE = { above: 1, seat: new THREE.Vector3(0, -0.5, -0.4) };

const START = 0.26;
const OPENING = 0.4;
const LATE = 0.05;
const SWING = 0.34;
const POLLEN = 0.72;
const WAKE = 1.4;
const CLOSING = 1.62;
const END = 2.1;
const STAGGER = 0.1;
const LEAN = 0.06;
const RAISED = 0.12;
const FLATTEST = 0.9;
const ROWS = [
  { count: 5, root: 0.33, closed: -0.04, turn: 0.3, long: 1, rest: 0 },
  { count: 4, root: 0.2, closed: -0.04, turn: 0.95, long: 0.82, rest: 0.4 },
] as const;
const MOST_PIECES = 144;
const FULL = { petals: 9, stamens: 13, allies: 5, climbing: 40, flung: 20 };
const REACH = { free: 1.5, least: 0.78, road: 0.5, gap: 0.08 };

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

function petal(effects: Effects, foot: THREE.Vector3, lean: number, angle: number, root: number, style: PieceStyle): void {
  const leaning = new THREE.Quaternion().setFromAxisAngle(RIGHT, lean);
  const way = leaning.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP, -angle - Math.PI / 2));
  effects.pieces.show('petal', around(angle, root, 0).applyQuaternion(leaning).add(foot), { ...style, way });
}

const shape = (long: number, wide: number): THREE.Vector3 => new THREE.Vector3(long * wide, long, long);

function grains(effects: Effects, at: THREE.Vector3, count: number, pace: number, lift: number): void {
  effects.several(count, (share) => effects.sparks.emit({ look: 'drop', at: around(share * FULL_TURN + spread(0.4), between(0.15, 0.5), spread(0.15)).add(at), velocity: around(share * FULL_TURN + spread(0.4), pace * between(0.4, 1), lift * between(0.5, 1)), color: pick(GOLD), size: between(0.07, 0.12), span: between(0.4, 0.6), gravity: 6 }));
}

function bodyOf(walk: Walk): THREE.Vector3 {
  const at = walk((SHUT + BURST) / 2);
  if (at.y > AIRBORNE.above) return at.add(AIRBORNE.seat);
  const way = walk(BURST + 0.2).sub(at).setY(0).normalize();
  return at.addScaledVector(way, -BEHIND).add(SETTLED);
}

function throwBud(effects: Effects, from: THREE.Vector3, foot: THREE.Vector3): void {
  const { petals, root, long, wide, closed, loose, lean } = BUD;
  const side = sideOf(from, foot);
  for (let i = 0; i < petals; i++) {
    const wait = 0.012 * ((i * 2) % petals);
    const span = BURST - wait + 0.02;
    const start = from.clone().addScaledVector(side, 0.45 * Math.sin(i * 2.4));
    effects.later(wait, () => petal(effects, foot, lean, (i / petals) * FULL_TURN, root, { size: shape(long, wide), span, from: start, tilt: { from: loose, to: closed + 0.06 * (i % 2), start: 0.1, end: (SHUT - wait) / span }, rise: (SHUT - 0.03 - wait) / span, fall: 0.01 }));
  }
}

function burstBud(effects: Effects, foot: THREE.Vector3): void {
  for (const { petals, root, long, wide, closed, open, turn } of [OUTER, INNER]) for (let i = 0; i < petals; i++) {
    const span = GONE - BURST - 0.02 * ((i * 4) % 5);
    petal(effects, above(foot, SEAT), 0, turn + (i / petals) * FULL_TURN, root, { size: shape(long * (1 - 0.07 * (i % 3)), wide), span, tilt: { from: closed, to: open - 0.1 * (i % 2), start: 0, end: 0.16 / span }, rise: 0.001, fall: 0.5 });
  }
}

function reachOf(ally: THREE.Vector3, dragons: readonly THREE.Vector3[], road: Road): number {
  const others = dragons.map((dragon) => flat(dragon, ally)).filter((gap) => gap > 0);
  return Math.max(REACH.least, Math.min(REACH.free, ...others.map((gap) => gap / 2 - REACH.gap), ...road.map(({ at }) => flat(at, ally) - REACH.road)));
}

const openingOf = (reach: number, root: number, tall: number): number => Math.asin(Math.min(FLATTEST, (reach - root) / tall));

function bloom(effects: Effects, ally: THREE.Vector3, reach: number, petals: number, stamens: number): void {
  const tall = 0.75 + 0.3 * reach;
  let rank = 0;
  for (const { count, root, closed, turn, long, rest } of ROWS) for (let i = 0; i < count && rank < petals; i++) {
    const wait = 0.02 * i;
    const late = OPENING + LATE * rank++ - wait;
    const span = END - wait - 0.03 * ((i * 2) % 5);
    const open = openingOf(reach, root, tall) - rest;
    effects.later(wait, () => petal(effects, ally, LEAN, turn + ((i + spread(0.12)) / count) * FULL_TURN, root, { size: shape(tall * long, 1.08), span, tilt: { from: closed, to: -open, start: late / span, end: (late + SWING) / span }, rise: 0.3 / span, fall: (END - CLOSING) / span }));
  }
  const ajar = -0.62 * openingOf(reach, ROWS[0].root, tall);
  for (let i = 0; i < stamens; i++) effects.later(OPENING + 0.15, () => {
    petal(effects, ally, LEAN, ((i + spread(0.25)) / stamens) * FULL_TURN, 0.3, { size: new THREE.Vector3(0.17, tall * between(0.38, 0.5), 0.2), span: CLOSING - OPENING, tint: STAMEN, tilt: { from: 0, to: ajar, start: 0, end: 0.35 }, rise: 0.3, fall: 0.25 });
  });
}

function wake(effects: Effects, ally: THREE.Vector3, share: number): void {
  const climbing = Math.ceil(FULL.climbing * share);
  for (let i = 0; i < climbing; i++) effects.later(POLLEN + (0.5 * i) / climbing, () => {
    const angle = i * 2.4;
    effects.sparks.emit({ look: 'drop', at: around(angle, between(0.45, 0.65), 0.15).add(ally), velocity: around(angle + 2, 0.5, between(1.8, 2.6)), color: pick(GOLD), size: between(0.09, 0.15), span: between(0.5, 0.65) });
  });
  effects.later(WAKE, () => grains(effects, above(ally, 1.3), Math.ceil(FULL.flung * share), 2.2, 2.6));
}

export const renge: Spell = {
  attack: (effects, { from, walks: [walk] }) => {
    if (!walk) return;
    const foot = bodyOf(walk);
    grains(effects, from, 7, 1.4, 1.4);
    throwBud(effects, from, foot);
    effects.later(BURST, () => {
      burstBud(effects, foot);
      grains(effects, above(foot, CHEST), 22, 3.2, 3);
      effects.several(3, (share) => effects.sparks.emit({ look: 'smoke', at: above(foot, CHEST), velocity: around(share * FULL_TURN, 0.9, 0.5), color: GLOW, size: 0.5, span: 0.4 }));
    });
  },
  power: (effects, { center, dragons, road }) => {
    grains(effects, above(center, CHEST), 12, 1.8, 2.8);
    const others = dragons.filter((dragon) => flat(dragon, center) > 0.1);
    const allies = others.length > 0 ? others : [center];
    const each = Math.trunc(MOST_PIECES / allies.length);
    const petals = Math.min(FULL.petals, each);
    allies.forEach((ally, i) => effects.later(START + STAGGER * (i / allies.length), () => {
      bloom(effects, above(ally, RAISED), reachOf(ally, dragons, road), petals, Math.min(FULL.stamens, each - petals));
      if (!isCalm()) wake(effects, ally, Math.min(1, FULL.allies / allies.length));
    }));
  },
};
