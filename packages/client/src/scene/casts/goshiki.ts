import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { isCalm } from '../motion.ts';
import type { PieceShape } from '../pieces.ts';
import type { SparkLook } from '../sparks.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, MANY, roadPath, sideOf, SIGHT } from './ground.ts';
import type { Road, Spell, Walk } from './spell.ts';

const EMBER = ['#7d2a1c', '#c9543a', '#db7f58'];
const FROST = ['#dcebf0', '#a8cddc', '#7fb0c8'];
const GOLD = ['#f1dfa6', '#dfbc62', '#b8892f'];
const VENOM = ['#8561ad', '#5f3f85', '#a88acb'];
const JADE = ['#bfe0cf', '#74b99b', '#4e9a7c'];
const TINTS = [EMBER, FROST, GOLD, VENOM, JADE] as const;
const DUST = '#d9c6a0';

export const TAILS = [[-1.45, 1.1, -0.8], [-0.7, 1.7, -1.24], [0.05, 1.95, -1.45], [0.95, 1.65, -1.2], [1.44, 0.95, -0.65]] as const;
const UP = new THREE.Vector3(0, 1, 0);
const VIEW = SIGHT.clone().normalize();
const WAIST = 0.4;
const BEHIND = 0.28;
const AIRBORNE = 1.35;
const FLOAT = 0.4;
const NEAR = 1.3;
const LEAN = new THREE.Vector3(0, 0.9, -0.43);

const FLIGHT = 0.22;
const MIXED = 0.06;
const LOB = 110;

const FLAMES = { lag: 0.008, overlap: 0.12, stay: 0.55, rising: -2.3, seats: [[-0.16, 1, 0.02, 0.85], [0.14, 0.95, -0.1, 0.75], [-0.28, 0.62, 0.14, 0.85], [0.3, 0.15, 0.1, 0.8], [-0.3, 0.1, 0.22, 0.85], [0.02, 0.1, 0.34, 0.75], [-0.1, 0.25, -0.3, 0.8], [0.3, 0.3, -0.18, 0.7]] } as const;
const SPIKES = [[0.2, 0, 0.24, 0.5, 1, 0.55, 0.72], [-0.24, 0, 0.2, -0.7, 1, 0.4, 0.62], [0.03, 0, -0.28, 0.2, 1, -0.7, 0.7], [-0.28, 0, -0.14, -0.9, 0.9, -0.3, 0.55], [0.34, 0, -0.06, 0.9, 0.8, -0.1, 0.5], [0, 0, 0.36, 0, 0.8, 0.9, 0.5], [-0.16, 0.75, 0.16, -0.45, 0.9, 0.6, 0.42], [0.1, 1, -0.05, 0.15, 1, -0.25, 0.4]] as const;

interface Hit {
  effects: Effects;
  from: THREE.Vector3;
  walks: readonly Walk[];
}

type Breath = (hit: Hit) => void;

const basis = (x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3): THREE.Quaternion => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));

function facing(shaft: THREE.Vector3): THREE.Quaternion {
  const up = shaft.clone().normalize();
  const side = up.clone().cross(VIEW);
  if (side.lengthSq() < 0.001) side.copy(up).cross(UP).add(new THREE.Vector3(0.001, 0, 0));
  side.normalize();
  return basis(side, up, side.clone().cross(up));
}

export function tailOf(center: THREE.Vector3, target: THREE.Vector3, breath: number): THREE.Vector3 {
  return new THREE.Vector3(...TAILS[breath]!).applyAxisAngle(UP, Math.atan2(target.x - center.x, target.z - center.z)).add(center);
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const onBody = (foot: THREE.Vector3, x: number, high: number, z: number): THREE.Vector3 => new THREE.Vector3(x, 0, z).add(foot).addScaledVector(LEAN, high);
const aheadOf = (walk: Walk, seconds: number): THREE.Vector3 => walk(seconds + 0.3).sub(walk(seconds)).setY(0).normalize();

function settled(walk: Walk, seconds: number): THREE.Vector3 {
  const at = walk(seconds);
  return at.y > AIRBORNE ? above(at, FLOAT) : at.addScaledVector(aheadOf(walk, seconds), -BEHIND);
}

const near = (at: THREE.Vector3): THREE.Vector3 => at.clone().addScaledVector(VIEW, at.y > AIRBORNE ? 0 : NEAR);
const footAt = (walk: Walk, seconds: number): THREE.Vector3 => above(settled(walk, seconds), -WAIST);

function crumbs(effects: Effects, tints: readonly string[], at: THREE.Vector3, count: number, pace: number, size: number, look: SparkLook = 'petal'): void {
  effects.several(count, (share) => effects.sparks.emit({ look, at, velocity: around(share * FULL_TURN + spread(0.5), pace * between(0.4, 1), pace * between(0.5, 1.2)), color: pick(tints), size: size * between(0.7, 1.3), span: between(0.35, 0.5), gravity: 6 }));
}

function lob(effects: Effects, color: string, size: number, from: THREE.Vector3, to: THREE.Vector3, flight: number, gravity = LOB): void {
  const velocity = to.clone().sub(from).divideScalar(flight);
  velocity.y += (gravity * flight) / 2;
  effects.sparks.emit({ look: 'shard', at: from, velocity, color, size, span: flight, gravity });
}

function thrown(effects: Effects, shape: PieceShape, from: THREE.Vector3, to: THREE.Vector3, { size, flight, stay, turn = 0, tilt, fall }: { size: number; flight: number; stay: number; turn?: number; tilt: [number, number]; fall: number }): void {
  const span = flight + stay;
  effects.pieces.show(shape, to, { size, span, from, turn: Math.atan2(to.x - from.x, to.z - from.z) + turn, tilt: { from: tilt[0], to: tilt[1], start: 0, end: flight / span }, rise: flight / span, fall });
}

function zigzag(effects: Effects, from: THREE.Vector3, to: THREE.Vector3, girth: number, rise: number, span: number): void {
  const way = to.clone().sub(from);
  effects.pieces.show('bolt', from, { size: new THREE.Vector3(girth, way.length(), girth), span, way: facing(way), rise: rise / span, fall: 0.35 });
}

function spike(effects: Effects, at: THREE.Vector3, way: THREE.Vector3, size: number, span: number): void {
  const tip = at.clone().addScaledVector(way.clone().normalize(), size);
  effects.crystals[at.y > AIRBORNE ? 'link' : 'sprout']('ice', at, tip, size * 0.2, span);
}

function volute(effects: Effects, at: THREE.Vector3, radius: number, turn: number, width: number, span: number): void {
  const coil = Array.from({ length: 12 }, (_, i) => around(turn + i * 0.62, radius * (1 - 0.068 * i), 0).add(at));
  effects.streams.run('volute', coil, { width, tip: width * 0.35, span, grow: 0.16, fade: 0.25, ragged: 0 });
}

const fire: Breath = ({ effects, from, walks: [walk] }) => {
  crumbs(effects, EMBER, from, 5, 1.2, 0.1);
  const [foot, rest] = [FLIGHT, FLIGHT + (isCalm() ? FLAMES.stay / 2 : FLAMES.stay)].map((seconds) => near(footAt(walk!, seconds)));
  FLAMES.seats.forEach(([x, y, z, size], i) => effects.later(i * FLAMES.lag, () => {
    const start = from.clone().add(new THREE.Vector3(spread(0.25), spread(0.25), spread(0.25)));
    thrown(effects, 'ember', start, onBody(foot!, x, y, z), { size, flight: FLIGHT - i * FLAMES.lag, stay: FLAMES.overlap, turn: spread(0.7), tilt: [FLAMES.rising, -0.25], fall: 0.25 });
    effects.later(FLIGHT - i * FLAMES.lag, () => thrown(effects, 'ember', onBody(foot!, x, y, z), onBody(rest!, x, y, z), { size, flight: FLAMES.stay - 0.04 * (i % 4), stay: 0, turn: spread(0.6), tilt: [-0.1, -0.75], fall: 0.4 }));
  }));
  effects.later(FLIGHT, () => crumbs(effects, EMBER, near(above(footAt(walk!, FLIGHT), 0.8)), 10, 2, 0.1));
  effects.later(FLIGHT + 0.25, () => crumbs(effects, EMBER, near(above(footAt(walk!, FLIGHT + 0.25), 1.1)), 4, 0.9, 0.08));
};

const ice: Breath = ({ effects, from, walks: [walk] }) => {
  const chest = onBody(footAt(walk!, FLIGHT), 0, 0.7, 0.1);
  crumbs(effects, FROST, from, 4, 1.4, 0.09, 'shard');
  for (let i = 0; i < 6; i++) effects.later(i * 0.01, () => lob(effects, FROST[i % 3]!, between(0.2, 0.3), from.clone().add(around(i * 2.4, 0.18, 0)), chest.clone().add(around(i * 2.4, 0.2, 0)), FLIGHT - i * 0.01));
  effects.later(FLIGHT, () => crumbs(effects, FROST, chest, 9, 2.2, 0.1, 'shard'));
  for (const wait of [0, 0.17, 0.34]) effects.later(FLIGHT - 0.02 + wait, () => {
    const foot = footAt(walk!, FLIGHT + wait + 0.12);
    for (const [x, y, z, toX, toY, toZ, size] of SPIKES) spike(effects, onBody(foot, x, y, z), new THREE.Vector3(toX, toY, toZ), size * between(0.85, 1.1), 0.36);
  });
};

const lightning: Breath = ({ effects, from, walks }) => {
  const hats = walks.slice(0, 3).map((walk, hop) => near(onBody(footAt(walk, FLIGHT + hop * 0.09), 0, 1.25, 0)));
  const [first] = hats;
  const crest = above(from.clone().lerp(first!, 0.5), 0.75);
  crumbs(effects, GOLD, from, 3, 1.8, 0.09, 'shard');
  zigzag(effects, from, crest, 1.3, 0.1, 0.3);
  effects.later(0.1, () => zigzag(effects, crest, first!, 1.3, 0.1, 0.3));
  hats.forEach((hat, hop) => effects.later(FLIGHT + hop * 0.09, () => {
    const next = hats[hop + 1];
    if (next) zigzag(effects, hat, next, 1.1, 0.08, 0.3);
    crumbs(effects, GOLD, hat, 4, 2, 0.09, 'shard');
    (hop ? [0.05] : [0, 0.16]).forEach((wait, i) => effects.later(wait, () => {
      const way = new THREE.Vector3((i - 0.5) * 1.2, 0.5, 0.3 - i);
      effects.pieces.show('bolt', near(onBody(footAt(walks[hop]!, FLIGHT + hop * 0.09 + wait + 0.1), 0, 0.5 + 0.5 * i, 0.3)), { size: 0.62, span: 0.26, way: facing(way), rise: 0.2, fall: 0.3 });
    }));
  }));
};

const venom: Breath = ({ effects, from, walks: [walk] }) => {
  const hat = near(onBody(footAt(walk!, FLIGHT), 0, 1.3, 0));
  crumbs(effects, VENOM, from, 4, 1, 0.1, 'drop');
  [[0, 1], [0.03, 0.34], [0.05, 0.24]].forEach(([lag, size]) => effects.later(lag!, () => thrown(effects, 'drop', from, hat, { size: size!, flight: FLIGHT - lag!, stay: 0.01, tilt: [-2.3, -0.5], fall: 0.001 })));
  effects.later(FLIGHT, () => {
    for (let i = 0; i < 5; i++) {
      const way = around(i * 1.26 + spread(0.3), 1, 0.25);
      effects.pieces.show('drop', hat.clone().addScaledVector(way, 0.5), { size: new THREE.Vector3(0.4, 0.62, 0.4), span: 0.42, way: facing(way.clone().negate()), from: hat, rise: 0.4, fall: 0.5 });
    }
    crumbs(effects, VENOM, hat, 14, 2.4, 0.13, 'drop');
  });
  effects.later(FLIGHT + 0.25, () => crumbs(effects, VENOM, near(above(footAt(walk!, FLIGHT + 0.25), 0.8)), 6, 0.7, 0.13, 'drop'));
};

const wind: Breath = ({ effects, from, walks: [walk] }) => {
  const chest = onBody(footAt(walk!, FLIGHT), 0, 0.7, 0.1);
  const way = new THREE.CubicBezierCurve3(from, above(from, 0.8), above(chest, 1.1), chest);
  const side = sideOf(from, chest);
  for (const [shift, width] of [[0, 0.24], [0.26, 0.13], [-0.24, 0.11]] as const) effects.streams.run('volute', way.getPoints(7).map((at, i) => at.addScaledVector(side, shift * Math.sin((i / 7) * Math.PI))), { width: width * 0.5, tip: width, span: 0.34, grow: FLIGHT, fade: 0.14, ragged: 0 });
  effects.later(FLIGHT, () => {
    const ahead = aheadOf(walk!, FLIGHT);
    volute(effects, chest.clone().addScaledVector(ahead, 0.75), 0.62, 0, 0.3, 0.62);
    volute(effects, chest.clone().addScaledVector(ahead, 0.2).add(new THREE.Vector3(0, 0, 0.75)), 0.42, 2.6, 0.2, 0.55);
    crumbs(effects, JADE, chest, 8, 2, 0.1);
    effects.several(4, () => effects.sparks.emit({ look: 'dust', at: chest.clone().add(new THREE.Vector3(spread(0.3), -0.5, spread(0.3))), velocity: ahead.clone().multiplyScalar(-between(1, 2)), color: DUST, size: between(0.4, 0.6), span: 0.45 }));
  });
};

export const breaths = [fire, ice, lightning, venom, wind] as const;

const FEED = 0.2;
const BORN = 0.3;
const WHOLE = 0.75;
const UNDO = 1.15;
const SPREADING = 0.3;
const LOOSE = 0.3;
const DROPPING = 0.24;
const END = 2.35;
const CROSSINGS = { full: 26, crowd: 16 };
const SHORTEST = 1.5;
const LIFTED = new THREE.Vector3(0, 2.2, -0.5);
const WIDE = 0.25;
const DEEP = 0.12;
const THICK = 0.12;

const ROPES = ['ember', null, 'bolt', 'drop', null] as const;
const GIRTHS = { ember: 5, bolt: 4, drop: 3.4 } as const;

interface Link {
  strand: number;
  ends: [THREE.Vector3, THREE.Vector3];
  across: THREE.Vector3;
  born: number;
  gone: number;
}

function plait(road: Road, center: THREE.Vector3, radius: number, crossings: number): Link[] {
  const curves = roadPath(road, center, radius).filter((run) => run.length > 1).map((run) => new THREE.CatmullRomCurve3(run.map((at) => at.clone().setY(Math.max(0, at.y)).add(LIFTED)))).filter((curve) => curve.getLength() > SHORTEST);
  const whole = curves.reduce((sum, curve) => sum + curve.getLength(), 0);
  const links: Link[] = [];
  let before = 0;
  for (const curve of curves) {
    const long = curve.getLength();
    const lace = (2 * long) / Math.max(2, Math.floor((crossings * long) / whole));
    const sideAt = (s: number): THREE.Vector3 => VIEW.clone().cross(curve.getTangentAt(s / long)).normalize();
    const spotAt = (s: number, strand: number, depth: number): THREE.Vector3 => curve.getPointAt(s / long).addScaledVector(sideAt(s), WIDE * Math.sin((s / lace + strand / 5) * FULL_TURN)).addScaledVector(VIEW, depth);
    for (let strand = 0; strand < 5; strand++) for (let s = lace * (0.25 - strand / 5) - lace / 2; s < long; s += lace / 2) {
      const [start, end] = [Math.max(0, s), Math.min(long, s + lace / 2)];
      if (end - start < lace * 0.12) continue;
      const share = (before + (start + end) / 2) / whole;
      links.push({ strand, ends: [spotAt(start, strand, DEEP), spotAt(end, strand, -DEEP)], across: sideAt((start + end) / 2), born: BORN + (WHOLE - BORN) * share, gone: UNDO + SPREADING * Math.abs(2 * share - 1) });
    }
    before += long;
  }
  return links;
}

function loosened(effects: Effects, { strand, ends: [a, b] }: Link): void {
  const shape = ROPES[strand];
  const away = new THREE.Vector3(spread(0.7), -between(0.9, 1.5), spread(0.5));
  if (shape) effects.pieces.show(shape, a.clone().add(away), { size: a.distanceTo(b) * 0.7, span: LOOSE, way: facing(b.clone().sub(a).applyAxisAngle(VIEW, spread(0.9))), from: a, rise: 1, fall: 0.5 });
  else for (let i = 0; i < 2; i++) effects.sparks.emit({ look: strand === 1 ? 'shard' : 'petal', at: i ? a : b, velocity: new THREE.Vector3(spread(1.5), between(0.4, 1.2), spread(1)), color: TINTS[strand]![i]!, size: between(0.11, 0.17), span: LOOSE, gravity: 14 });
}

function strung(effects: Effects, { strand, ends: [a, b], across, born, gone }: Link, tail: THREE.Vector3, isFull: boolean): void {
  const way = b.clone().sub(a);
  const long = way.length();
  const stay = gone - born;
  const shape = ROPES[strand];
  if (shape && (isFull || shape !== 'bolt')) {
    const span = FEED + stay;
    const girth = THICK * GIRTHS[shape];
    return effects.later(born - FEED, () => effects.pieces.show(shape, a.clone().addScaledVector(way, -0.18), { size: new THREE.Vector3(girth, long * 1.42, girth), span, way: facing(way), from: tail, rise: FEED / span, fall: 0.08 }));
  }
  if (strand === 4) effects.later(born - FEED, () => effects.ribbons.trail('breath', tail, a, 0.07, strand, FEED * 1.4));
  else if (!isCalm()) effects.later(born - FEED, () => lob(effects, TINTS[strand]![0]!, 0.22, tail, a, FEED, 20));
  effects.later(born, () => {
    if (strand === 4) return effects.streams.run('volute', [a, a.clone().lerp(b, 0.5), b], { width: THICK * 1.9, span: stay, grow: 0.06, fade: 0.08, ragged: 0 });
    const parts = 2;
    const knots = Array.from({ length: parts + 1 }, (_, i) => a.clone().addScaledVector(way, i / parts).addScaledVector(across, strand === 2 ? (i % 2 ? 0.1 : -0.1) : 0));
    for (const [wait, span] of [[0, stay], [stay * 0.5, stay * 0.58]] as const) effects.later(wait, () => {
      for (let i = 0; i < parts; i++) effects.crystals.link(strand === 1 ? 'ice' : 'storm', knots[i]!.clone().addScaledVector(way, -0.16), knots[i + 1]!.clone().addScaledVector(way, 0.16), strand === 1 ? THICK : THICK * 0.7, span);
    });
  });
}

const MARKS = [
  { ahead: -0.2, high: 0.6, near: 0, way: [-0.85, 0.75, -0.1], size: 0.72 },
  { ahead: 0.42, high: 0.55, near: 0.1, way: [0.6, 0.9, 0.1], size: 0.5 },
  { ahead: -0.05, high: 1.15, near: 0.2, way: [0.35, 0.5, -0.8], size: 0.72 },
  { ahead: -0.05, high: 0.75, near: 0.4, way: [0.25, 1, -0.35], size: 0.55 },
  { ahead: 0.4, high: 0.12, near: 0.4, way: [0, 1, 0], size: 0.42 },
] as const;

function marked(effects: Effects, walk: Walk, links: readonly Link[], isFull: boolean): void {
  const here = walk(UNDO).add(LIFTED);
  const nearest = links.reduce<Link | undefined>((best, link) => (!best || flat(link.ends[0], here) < flat(best.ends[0], here) ? link : best), undefined);
  const gone = nearest?.gone ?? UNDO;
  const source = nearest?.ends[0] ?? here;
  const land = gone + DROPPING;
  const body = settled(walk, (land + END) / 2);
  const ahead = aheadOf(walk, land);
  MARKS.forEach(({ ahead: front, high, near: side, way: [forth, up, back], size }, k) => effects.later(gone + 0.012 * k, () => {
    const spot = onBody(body, 0, high, side).addScaledVector(ahead, front);
    const at = k === 1 ? spot : near(spot);
    const way = new THREE.Vector3(0, up, back).addScaledVector(ahead, forth);
    const start = source.clone().add(new THREE.Vector3(((k * 2 + 1) % 5 - 2) * 0.3, spread(0.3), spread(0.2)));
    const span = END - gone - 0.012 * k;
    const shape = ROPES[k];
    if (shape) effects.pieces.show(shape, at, { size, span, way: facing(way), from: start, rise: DROPPING / span, fall: 0.25 });
    else if (k === 1 && !isCalm()) lob(effects, FROST[1]!, 0.24, start, at, DROPPING, 8);
    else if (k === 4 && !isCalm()) effects.ribbons.curl(start, 0.35, 1, 0.1, DROPPING * 1.3);
    effects.later(DROPPING, () => {
      if (k === 1) for (const [lean, share] of isFull ? [[0, 1], [0.7, 0.7], [-0.7, 0.6]] as const : [[0, 1]] as const) spike(effects, at, way.clone().add(new THREE.Vector3(lean, 0, Math.abs(lean) * 0.5)), size * share, span - DROPPING);
      if (k === 4 && isFull) volute(effects, at, size, 0, 0.2, span - DROPPING);
      else if (k === 4) effects.ribbons.curl(at, size, 1, 0.13, span - DROPPING);
      crumbs(effects, TINTS[k]!, at, isFull ? 3 : 1, 1.7, 0.1, k === 3 ? 'drop' : 'petal');
    });
  }));
}

export const goshiki: Spell = {
  attack: (effects, { from, center, points: [target], walks, breath = 0, mixed = 1, copied }) => {
    for (let i = 0; i < mixed; i++) effects.later(i * MIXED, () => {
      const turn = (breath + i) % breaths.length;
      breaths[turn]!({ effects, from: copied ? from : tailOf(center, target, turn), walks });
    });
  },
  power: (effects, { center, radius, points, walks, road, copied }) => {
    const tails = TAILS.map((_, k) => (copied ? above(center, 1.2) : tailOf(center, points[0] ?? above(center, 1), k)));
    tails.forEach((tail, k) => crumbs(effects, TINTS[k]!, tail, 5, 1.3, 0.11, k === 3 ? 'drop' : 'petal'));
    const isFull = walks.length <= MANY;
    const links = plait(road, center, radius, isFull ? CROSSINGS.full : CROSSINGS.crowd);
    for (const link of links) {
      strung(effects, link, tails[link.strand]!, isFull);
      if (isFull && !isCalm()) effects.later(link.gone, () => loosened(effects, link));
    }
    for (const walk of walks) marked(effects, walk, links, isFull);
  },
};
