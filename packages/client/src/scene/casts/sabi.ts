import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf, MANY, QUARTER, sideOf } from './ground.ts';
import type { Cast, Road, Spell } from './spell.ts';

const CHIPS = ['obsidian', 'stone'] as const;
const VERDIGRIS = '#6f9483';
const DUST = ['#805a42', '#6b4935', '#5a3b2b'];
const CLAWS = [[0.24, 0.055, 0], [0, 0.085, 0.02], [-0.24, 0.05, 0.04]] as const;
const RAKE = 0.85;
const BOW = 0.4;
const SHADED = '#a8988f';
const EMBER = '#ffdca0';

const HIT = 0.05;
const TORN_FLIGHT = 0.45;
const TORN_SPAN = 1.15;

const SLAM = 0.62;
const END = 2.42;
const PACE = 5.5;
const QUICKEST = 0.22;
const SLOWEST = 0.85;
const FADE = 0.5;
const VEINS = 40;
const DRAWN = 26;
const PAWS = [[-0.55, 1.15], [0.55, 1.15], [-2.5, 0.95], [2.5, 0.95]] as const;
const STAIN = [[-1, 1.25], [-0.45, 1.2], [0.1, 1.35], [0.55, 1.2], [1.1, 1.2]] as const;
const FORKS = [[0.5, 1], [0.75, -1], [0.25, -1]] as const;
const SPILLS = [[-0.28, 3.3], [0.34, 3.1]] as const;

const SLABS = 8;
const SHEETS = 4;
const VERGE = 1.35;
const BODY = 1.5;
const APART = 0.95;
const SEARCH = 6;

interface Vein {
  path: THREE.Vector3[];
  start: number;
  grow: number;
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const bearingOf = (from: THREE.Vector3, to: THREE.Vector3): number => Math.atan2(to.z - from.z, to.x - from.x);
const curled = (size: number): THREE.Vector3 => new THREE.Vector3(size, size * 0.6, size);

function grassNear(ideal: THREE.Vector3, road: Road, home: THREE.Vector3, taken: readonly THREE.Vector3[] = []): THREE.Vector3 {
  for (let away = 0; away < SEARCH; away += 0.3) {
    for (let turn = 0; turn < FULL_TURN; turn += FULL_TURN / 12) {
      const at = ideal.clone().add(around(turn, away, 0));
      if (flat(at, home) > BODY && road.every((cell) => flat(at, cell.at) > VERGE) && taken.every((other) => flat(at, other) > APART)) return at;
    }
  }
  return ideal;
}

function chips(effects: Effects, at: THREE.Vector3, count: number, pace: number, size: number): void {
  effects.several(count, (share) => {
    const turn = share * FULL_TURN + spread(0.6);
    effects.crystals.toss(pick(CHIPS), at.clone().add(around(turn, 0.15, 0)), around(turn, pace * between(0.4, 1), between(1.2, 3)), size * between(0.6, 1.2), between(0.5, 0.65));
  });
}

function haze(effects: Effects, at: THREE.Vector3, count: number, size: number, pace: number): void {
  effects.several(count, (share) => {
    const way = around(share * FULL_TURN + spread(0.4), 1, 0);
    effects.sparks.emit({ look: 'dust', at: at.clone().addScaledVector(way, size * 0.3), velocity: way.multiplyScalar(pace * between(0.6, 1.1)).setY(0.12), color: pick(DUST), size: size * between(0.8, 1.2), span: between(0.45, 0.6) });
  });
}

function tear(effects: Effects, center: THREE.Vector3, target: THREE.Vector3, road: Road): void {
  const away = bearingOf(center, target);
  const aside = away + QUARTER;
  for (const [along, width, lag] of CLAWS) effects.later(lag, () => {
    const middle = above(target, 0.5).add(around(away, along, 0));
    effects.ribbons.cut('rust', middle.clone().add(around(aside, -RAKE, 0.15)), middle.clone().add(around(aside, RAKE, -0.15)), width, -BOW, 0.32);
  });
  effects.later(HIT, () => {
    const fallen = grassNear(footOf(target).add(around(aside - 0.4, 1.5, 0)), road, center).setY(0.16);
    effects.pieces.show('plate', fallen, { size: curled(0.85), span: TORN_SPAN, rise: TORN_FLIGHT / TORN_SPAN, fall: 0.16, from: above(target, 0.4), turn: between(0, FULL_TURN) });
    effects.several(3, () => effects.sparks.emit({ look: 'shard', at: above(target, 0.3), velocity: around(aside + spread(0.8), between(2, 4.4), between(0.8, 2.8)), color: EMBER, size: 0.09, span: between(0.2, 0.34), gravity: 8 }));
    effects.several(4, (share) => effects.sparks.emit({ look: 'petal', at: above(target, 0.3), velocity: around(share * FULL_TURN + spread(0.6), between(0.6, 1.4), between(1, 2.4)), color: VERDIGRIS, size: 0.07, span: between(0.45, 0.6), gravity: 8 }));
    chips(effects, above(target, 0.3), 6, 1.7, 0.07);
    haze(effects, target, 3, 0.6, 0.7);
  });
}

function crawl(from: THREE.Vector3, to: THREE.Vector3, steps: number): THREE.Vector3[] {
  const side = sideOf(from, to);
  const sway = Math.min(0.4, flat(from, to) * 0.13);
  const [slow, quick] = [between(0, FULL_TURN), between(0, FULL_TURN)];
  return Array.from({ length: steps + 1 }, (_, i) => {
    const share = i / steps;
    return from.clone().lerp(to, share).addScaledVector(side, sway * Math.sin(Math.PI * share) * (0.7 * Math.sin(share * 5.2 + slow) + 0.4 * Math.sin(share * 11 + quick)));
  });
}

function eat(effects: Effects, veins: Vein[], vein: Vein, width: number, tip: number): void {
  veins.push(vein);
  const { path, start, grow } = vein;
  effects.later(start, () => effects.streams.run('rust', path, { width, tip, span: END - start, grow, fade: FADE, ragged: 0.9 }));
}

function shed(effects: Effects, at: THREE.Vector3, count: number): void {
  const turn = between(0, FULL_TURN);
  for (let i = 0; i < count; i++) {
    const way = turn + (i * FULL_TURN) / count;
    const from = at.clone().add(around(way, 0.2, between(0.6, 1)));
    effects.pieces.show('plate', footOf(at).add(around(way, between(0.6, 0.85), 0.16)), { size: curled(between(0.45, 0.62)), span: 0.85, rise: 0.36, fall: 0.25, from, turn: between(0, FULL_TURN) });
  }
  chips(effects, above(at, 0.7), 2, 1, 0.06);
  haze(effects, above(at, 0.3), 2, 0.55, 0.5);
}

function corrode(effects: Effects, { center, points, walks }: Cast, front: number): Vein[] {
  const home = footOf(center);
  const paws = PAWS.map(([turn, away]) => home.clone().add(around(front + turn, away, 0)));
  const veins: Vein[] = [];
  const isFull = points.length <= MANY;
  const girth = isFull ? 1 : 0.7;
  points.slice(0, VEINS).forEach((point, i) => {
    const paw = paws.reduce((near, other) => (flat(other, point) < flat(near, point) ? other : near));
    const grow = THREE.MathUtils.clamp(flat(paw, point) / PACE, QUICKEST, SLOWEST);
    const bitten = SLAM + grow + 0.08;
    eat(effects, veins, { path: crawl(paw, footOf(walks[i]!(SLAM + grow)), isFull ? 4 : 3), start: SLAM, grow }, between(1, 1.35) * girth, between(0.75, 0.95) * girth);
    effects.later(bitten, () => shed(effects, walks[i]!(bitten), isFull ? 3 : 1));
  });
  if (!isFull) return veins;
  const trunks = [...veins];
  eat(effects, veins, { path: STAIN.map(([turn, away]) => home.clone().add(around(front + turn, away, 0))), start: SLAM, grow: 0.16 }, 1.3, 1.3);
  SPILLS.forEach(([turn, away], i) => eat(effects, veins, { path: crawl(paws[i]!, home.clone().add(around(front + turn, away, 0)), 3), start: SLAM, grow: 0.55 }, 0.95, 0.6));
  for (const [share, side] of FORKS) for (const { path, start, grow } of trunks) {
    if (veins.length >= DRAWN) return veins;
    const knot = path[Math.round(share * (path.length - 1))]!;
    const tip = knot.clone().add(around(bearingOf(path[0]!, path.at(-1)!) + side * between(0.7, 1.1), between(0.6, 1), 0));
    eat(effects, veins, { path: crawl(knot, tip, 2), start: start + grow * (1 - Math.sqrt(1 - share)), grow: 0.35 }, 0.9, 0.6);
  }
  return veins;
}

function slam(effects: Effects, { center, radius, road }: Cast, front: number): void {
  const home = footOf(center);
  effects.quake(center, radius, 0.4);
  haze(effects, home.clone().add(around(front, 0.5, 0.2)), 11, 1, 2.2);
  haze(effects, home.clone().add(around(front, 0.7, 0.15)), 10, 0.9, 1);
  chips(effects, home.clone().add(around(front, 0.9, 0.2)), 26, 3.6, 0.11);
  const taken: THREE.Vector3[] = [];
  for (let i = 0; i < SLABS; i++) {
    const side = i % 2 ? 1 : -1;
    const turn = front + side * (1.6 + 0.25 * Math.trunc(i / 2));
    const at = grassNear(home.clone().add(around(turn, 1.95 + 0.3 * (i % 3), 0)), road, home, taken);
    taken.push(at);
    const span = END - SLAM - 0.03 * i;
    const from = home.clone().add(around(turn, 0.8, 0.2));
    effects.pieces.show('slab', at.clone().setY(0.12), { size: 0.62 + 0.08 * (i % 3), tint: SHADED, span, rise: 0.24, fall: 0.12, from, turn: between(0, FULL_TURN) });
    if (i < SHEETS) effects.pieces.show('plate', at.clone().add(around(turn, 0.3, 0.2)), { size: curled(0.6), span, rise: 0.27, fall: 0.12, from: above(from, 0.3), turn: between(0, FULL_TURN) });
  }
}

function crumble(effects: Effects, veins: readonly Vein[]): void {
  if (veins.length > 0) effects.several(36, (share) => effects.later(END - FADE + between(0, 0.12), () => {
    const at = pick(veins[Math.trunc(share * veins.length)]!.path).clone().add(new THREE.Vector3(spread(0.35), 0.1, spread(0.35)));
    effects.crystals.toss(pick(CHIPS), at, new THREE.Vector3(between(0.2, 0.7), between(0.6, 1.1), spread(0.3)), between(0.04, 0.07), 0.38, 3);
  }));
}

export const sabi: Spell = {
  attack: (effects, { center, points, road }) => points.forEach((target) => tear(effects, center, target, road)),
  power: (effects, cast) => {
    const front = bearingOf(cast.center, cast.points[0] ?? cast.place);
    haze(effects, footOf(cast.center), 6, 0.7, 0.8);
    effects.later(SLAM, () => slam(effects, cast, front));
    crumble(effects, corrode(effects, cast, front));
  },
};
