import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { footOf, MANY, QUARTER, roadPath } from './ground.ts';
import type { Cast, Spell } from './spell.ts';

const LAVA = ['#ffc83c', '#ff8e14', '#ff5a10', '#d8330a'];
const CRUST = ['#4a3d3b', '#5c4d49', '#3c3130'];
const SOOT = '#4d4340';
const ASH = '#8d817b';
const GLOW = '#ff7a20';
const GROUND = -0.1;
const SLAB = 1.9;

const FLIGHT = 0.19;
const BOMB = 0.6;
const SHELL = 5;
const TRAIL = 4;
const HARDENED = 1.3;
const SLABS = 10;
// bearing and length of each arm; one stroke through the middle draws two of them
const SPLASH = [[[0.1, 1.1], [2.75, 0.74]], [[0.95, 0.7], [3.75, 1.02]], [[1.75, 0.96], [4.55, 0.76]], [[5.35, 1.05]]] as const;
const GOLDEN_ANGLE = 2.4;

const PUDDLES = 6;
const CRACKS = ['#ffb02e', '#c22c04'] as const;

const SIZE = 0.62;
const ROAD_AWAY = 2;
const NEAREST = 1;
const FARTHEST = 2.6;
const IN_FRONT = 1.2;
const CONE = { away: 2.35, radius: 2, wide: 1.6, tall: 1.52, start: 0.12, end: 2.45, rise: 0.28, sink: 0.5 };
const TURNS = [0, 0.6, -0.6, 1.2, -1.2, 1.7, -1.7];
const ERUPTION = 0.36;
const POURING = 0.3;
const FLOWING = 0.75;
const FLANK_END = 1.98;
const END = 2.45;
const RAFTS = 16;

interface River {
  crater: number;
  foot: number;
  width: number;
  path: readonly (readonly [along: number, back: number])[];
}

// the dragon is at 0, 0 and the road runs along -2; crater and foot are bearings around the volcano
const RIVERS: readonly River[] = [
  { crater: -2.75, foot: -2.7, width: 0.84, path: [[-2.7, 1.1], [-3, -0.4], [-2.95, -1.5], [-3.6, -2]] },
  { crater: -0.35, foot: -0.42, width: 0.84, path: [[2.8, 1], [3.15, -0.4], [3, -1.5], [3.7, -1.95]] },
  { crater: -2.05, foot: -2.15, width: 1, path: [[-1.55, 0.75], [-1.35, -0.6], [-1.15, -1.6], [-0.3, -2.2]] },
  { crater: -1.09, foot: -1, width: 1, path: [[1.6, 0.8], [1.45, -0.5], [1.6, -1.55], [1, -2.15]] },
];

type Place = (along: number, back: number) => THREE.Vector3;

const gap = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Where a thrown piece is, as in scene/pieces.ts. */
function flown(from: THREE.Vector3, to: THREE.Vector3, share: number): THREE.Vector3 {
  const left = 1 - share * (0.4 + 0.6 * share);
  const lift = Math.max(0, 0.3 * gap(from, to) - 0.5 * Math.abs(from.y - to.y));
  const at = to.clone().lerp(from, left);
  return at.setY(at.y + lift * 4 * left * (1 - left));
}

function slab(effects: Effects, at: THREE.Vector3, width: number, span: number, from?: THREE.Vector3): void {
  effects.pieces.show('column', at, { size: new THREE.Vector3(width * SLAB, between(0.16, 0.24), width * SLAB * between(0.75, 1)), span, turn: between(0, FULL_TURN), tint: pick(CRUST), rise: 0.2, fall: 0.3, ...(from && { from }) });
}

function spatter(effects: Effects, at: THREE.Vector3, count: number, pace: number, size: number): void {
  effects.several(count, (share) => effects.sparks.emit({ look: 'drop', at, velocity: around((share + spread(0.05)) * FULL_TURN, pace * between(0.6, 1.2), between(2, 3.8)), color: pick(LAVA), size: size * between(0.6, 1.2), span: between(0.4, 0.55), gravity: 11 }));
}

function hurl(effects: Effects, from: THREE.Vector3, to: THREE.Vector3): void {
  const span = FLIGHT + 0.03;
  const flight = { span, rise: FLIGHT / span, fall: 0.05 };
  effects.pieces.show('sun', to, { ...flight, size: BOMB, from });
  for (let i = 0; i < SHELL; i++) {
    const shift = around((i / SHELL) * FULL_TURN, BOMB * 0.3, i % 2 ? 0.02 : 0.26);
    effects.pieces.show('block', to.clone().add(shift), { ...flight, size: new THREE.Vector3(0.34, 0.24, 0.3), turn: i * GOLDEN_ANGLE, tint: CRUST[i % CRUST.length]!, from: from.clone().add(shift) });
  }
  for (let step = 1; step <= TRAIL; step++) {
    const at = (share: number): THREE.Vector3 => flown(from, to, Math.max(0, share)).add(new THREE.Vector3(0, BOMB / 2, 0));
    const share = step / TRAIL;
    effects.later(FLIGHT * (share - 0.5 / TRAIL), () => {
      effects.ribbons.beam('magma', at(share - 0.5), at(share), 0.24, 0.14);
      effects.sparks.emit({ look: 'flame', at: at(share - 0.2), size: 0.26, span: 0.26 });
      effects.sparks.emit({ look: 'dust', at: at(share - 0.35), velocity: new THREE.Vector3(0, 0.5, 0), color: SOOT, size: 0.34, span: 0.6 });
    });
  }
}

function splash(effects: Effects, target: THREE.Vector3): void {
  const ground = footOf(target);
  const turn = between(0, FULL_TURN);
  const pour = (path: THREE.Vector3[], width: number): void => effects.streams.run('lava', path, { width, span: HARDENED, grow: 0.1, fade: 0.3, ragged: 0.35 });
  const end = ([bearing, length]: readonly [number, number]): THREE.Vector3 => ground.clone().add(around(turn + bearing, length, 0));
  pour([end([0.4, 0.55]), end([3.54, 0.5])], 1.3);
  for (const [first, second] of SPLASH) pour([end(first), ground.clone(), ...(second ? [end(second)] : [])], 0.34);
  spatter(effects, ground.clone().setY(0.25), 10, 2.4, 0.13);
  effects.debris('obsidian', ground, 6, 1.5, 0.09);
  effects.dust(ground, 0.8, 4, SOOT);
  effects.sparks.emit({ look: 'sun', at: ground.clone().setY(0.5), color: GLOW, size: 0.95, span: 0.4 });
  effects.several(4, () => effects.sparks.emit({ look: 'flame', at: ground.clone().add(new THREE.Vector3(spread(0.35), 0.35, spread(0.25))), velocity: new THREE.Vector3(0, between(0.7, 1.3), 0), size: between(0.22, 0.32), span: between(0.4, 0.6) }));
  for (let i = 0; i < SLABS; i++) {
    const at = ground.clone().add(around(turn + i * GOLDEN_ANGLE, 0.8 * Math.sqrt((i + 0.5) / SLABS), GROUND));
    effects.later(0.12 + 0.025 * i, () => slab(effects, at, between(0.19, 0.28), HARDENED - 0.17 - 0.025 * i));
  }
}

function erupt(effects: Effects, target: THREE.Vector3, crowd: number, rank: number): void {
  const ground = footOf(target);
  const share = (total: number, most: number): number => Math.min(most, Math.floor(total / crowd));
  effects.rings.mark('rupture', ground, { radius: 1, span: 1.1, fill: CRACKS });
  if (rank < PUDDLES) {
    const reach = around(between(0, FULL_TURN), 0.3, 0);
    effects.streams.run('lava', [ground.clone().sub(reach), ground.clone().add(reach)], { width: 0.8, span: 1.1, grow: 0.12, fade: 0.3, ragged: 0.8 });
  }
  effects.several(Math.max(1, share(16, 6)), (part) => effects.sparks.emit({ look: 'flame', at: ground.clone().setY(0.1 + part * 0.4), velocity: new THREE.Vector3(spread(0.25), between(2.4, 4.6), spread(0.25)), size: between(0.22, 0.34), span: between(0.35, 0.55), gravity: 3 }));
  spatter(effects, ground.clone().setY(0.3), Math.max(1, share(20, 8)), 1.4, 0.13);
  effects.debris('obsidian', ground, share(22, 7), 1.3, 0.1);
  for (let i = 0; i < share(16, 5); i++) slab(effects, ground.clone().add(around(rank + i * GOLDEN_ANGLE, between(0.35, 0.75), GROUND)), between(0.14, 0.22), between(0.85, 1.05));
}

/** Where the drawing goes: its road lies on the nearest stretch, one that leaves the volcano behind the dragon when there is a choice. */
function layOut({ center, radius, road }: Cast): Place {
  const home = footOf(center);
  const cost = ({ at }: { at: THREE.Vector3 }): number => at.distanceTo(home) + (at.z < home.z ? IN_FRONT : 0);
  const closest = roadPath(road, center, radius).flatMap((run) => run.slice(1).map((to, i) => {
    const [from, end] = [footOf(run[i]!), footOf(to)];
    return { at: new THREE.Line3(from, end).closestPointToPoint(home, true, new THREE.Vector3()), ahead: end.sub(from).normalize() };
  })).sort((a, b) => cost(a) - cost(b))[0];
  const ahead = closest?.ahead ?? new THREE.Vector3(1, 0, 0);
  const back = new THREE.Vector3(ahead.z, 0, -ahead.x);
  const away = closest ? home.clone().sub(closest.at).dot(back) : ROAD_AWAY * SIZE;
  if (away < 0) back.negate();
  const shift = THREE.MathUtils.clamp(Math.abs(away), NEAREST, FARTHEST) - ROAD_AWAY * SIZE;
  return (along, behind) => home.clone().addScaledVector(ahead, along * SIZE).addScaledVector(back, behind * SIZE - shift * THREE.MathUtils.clamp(-behind / ROAD_AWAY, 0, 1));
}

/** Turns what lies behind the dragon around it, so that the volcano spares the other dragons and the road. */
function swing(place: Place, { center, dragons, road }: Cast): Place {
  const turned = (turn: number): Place => (along, back) => {
    const angle = turn * THREE.MathUtils.clamp((back + 0.5) / 2, 0, 1);
    return place(along * Math.cos(angle) - back * Math.sin(angle), along * Math.sin(angle) + back * Math.cos(angle));
  };
  const cost = (turn: number): number => {
    const cone = turned(turn)(0, CONE.away);
    const crowding = dragons.filter((dragon) => gap(dragon, center) > 0.1).reduce((sum, dragon) => sum + Math.max(0, 1.9 - gap(dragon, cone)) * 9, 0);
    const hiding = road.reduce((sum, { at }) => sum + Math.max(0, 1.2 - gap(at, cone)), 0);
    return Math.abs(turn) * 0.45 + crowding + hiding + Math.max(0, cone.z - center.z) * 1.5;
  };
  return turned([...TURNS].sort((a, b) => cost(a) - cost(b))[0]!);
}

/** The height of the side of the volcano, as sculpted in scripts/pieces.py. */
function slopeAt(away: number): number {
  const wide = Math.max(0, (away * SIZE) / CONE.wide - 0.23) / 0.68;
  return 0.95 * CONE.tall * Math.max(0, 1 - wide ** (1 / 1.6));
}

function volcano(effects: Effects, at: THREE.Vector3, turn: number): void {
  const span = CONE.end - CONE.start;
  effects.rings.mark('rupture', at, { radius: 1.7, span: 1, fill: CRACKS });
  effects.later(CONE.start, () => {
    effects.pieces.show('volcano', at.clone().setY(GROUND), { size: new THREE.Vector3(CONE.wide, CONE.tall, CONE.wide), span, turn, rise: CONE.rise / span, fall: CONE.sink / span });
    effects.debris('obsidian', at, 14, 1.9, 0.12);
    effects.debris('stone', at, 8, 1.7, 0.1);
    effects.dust(at, 1.5, 10, SOOT);
  });
  const crater = at.clone().setY(CONE.tall * 0.95);
  effects.several(34, (share) => effects.later(ERUPTION + share * 0.95, () => effects.sparks.emit({ look: 'drop', at: crater, velocity: around(between(0, FULL_TURN), between(0.4, 1.6), between(2, 4)), color: pick(LAVA), size: between(0.07, 0.15), span: between(0.6, 0.85), gravity: 7.5 })));
  effects.several(22, (share) => effects.later(ERUPTION + share * 0.8, () => effects.sparks.emit({ look: 'flame', at: crater, velocity: new THREE.Vector3(spread(0.35), between(1.4, 2.6), spread(0.35)), size: between(0.2, 0.34), span: between(0.3, 0.45) })));
  effects.several(14, (share) => effects.later(ERUPTION + 0.05 + share, () => effects.sparks.emit({ look: 'dust', at: crater.clone().setY(crater.y + 0.4), velocity: new THREE.Vector3(spread(0.3), between(0.9, 1.4), -0.3), color: SOOT, size: between(0.4, 0.62), span: between(0.8, 1.1) })));
  effects.several(8, (share) => effects.later(CONE.end - CONE.sink - 0.05, () => effects.sparks.emit({ look: 'dust', at: at.clone().add(around(share * FULL_TURN, 1, 0.2)), velocity: around(share * FULL_TURN, 0.8, 0.2), color: ASH, size: between(0.6, 0.9), span: 0.6 })));
}

function river(effects: Effects, place: Place, { crater, foot, width, path }: River): THREE.Vector3[] {
  const beside = (bearing: number, away: number): THREE.Vector3 => place(Math.cos(bearing) * away, CONE.away + Math.sin(bearing) * away);
  const flank = [0.42, 0.62, 0.95, 1.35, 1.9].map((away, i) => beside(THREE.MathUtils.lerp(crater, foot, i / 4), away).setY(slopeAt(away)));
  const ground = [beside(foot, 1.3), ...path.map((spot) => place(...spot))];
  effects.later(ERUPTION, () => effects.streams.run('lava', flank, { width: 0.34, tip: 0.6, span: FLANK_END - ERUPTION, grow: POURING, fade: 0.2, ragged: 0.4 }));
  effects.later(ERUPTION + POURING * 0.6, () => effects.streams.run('lava', ground, { width: 0.62, tip: width, span: END - ERUPTION - POURING * 0.6, grow: FLOWING, fade: 0.3, ragged: 0.4 }));
  return ground;
}

/** What floats on the rivers and what rises from them. */
function simmer(effects: Effects, rivers: readonly THREE.Vector3[][]): void {
  const curves = rivers.map((path) => new THREE.CatmullRomCurve3(path));
  for (let i = 0; i < RAFTS; i++) {
    const curve = curves[i % curves.length]!;
    const share = 0.4 + 0.55 * (((i / curves.length) * 0.618) % 1);
    const at = curve.getPoint(share).add(around(between(0, FULL_TURN), 0.2, 0.02));
    const start = ERUPTION + POURING * 0.6 + FLOWING * (1 - Math.sqrt(1 - share)) + 0.12;
    effects.later(start, () => slab(effects, at, between(0.12, 0.2), 2.3 - start, at.clone().sub(curve.getTangent(share).multiplyScalar(0.3))));
  }
  const over = (): THREE.Vector3 => pick(curves).getPoint(between(0.35, 1)).add(new THREE.Vector3(spread(0.3), 0.15, spread(0.3)));
  effects.several(22, (share) => effects.later(0.8 + share * 0.85, () => effects.sparks.emit({ look: 'shard', at: over(), velocity: new THREE.Vector3(spread(0.3), between(0.8, 1.6), spread(0.3)), color: pick(LAVA), size: 0.05, span: between(0.5, 0.8) })));
  effects.several(8, (share) => effects.later(0.9 + share * 0.8, () => effects.sparks.emit({ look: 'flame', at: over(), velocity: new THREE.Vector3(0, between(0.5, 0.9), 0), size: between(0.18, 0.28), span: between(0.4, 0.6) })));
  effects.several(12, (share) => effects.later(1.45 + share * 0.45, () => effects.sparks.emit({ look: 'dust', at: over(), velocity: new THREE.Vector3(spread(0.2), 0.5, spread(0.2)), color: ASH, size: between(0.35, 0.55), span: 0.6 })));
}

export const kazan: Spell = {
  attack: (effects, { from, points, special }) => {
    if (special) {
      const hit = points.slice(0, MANY);
      hit.forEach((point, i) => effects.later(between(0, 0.1), () => erupt(effects, point, hit.length, i)));
      return;
    }
    hurl(effects, from, footOf(points[0]));
    effects.later(FLIGHT, () => splash(effects, points[0]));
  },
  power: (effects, cast) => {
    const place = swing(layOut(cast), cast);
    const cone = place(0, CONE.away);
    const front = place(0, 0).sub(cone);
    effects.quake(cast.center, cast.radius, 0.5);
    volcano(effects, cone, QUARTER - Math.atan2(front.z, front.x));
    simmer(effects, RIVERS.map((course) => river(effects, place, course)));
  },
};
