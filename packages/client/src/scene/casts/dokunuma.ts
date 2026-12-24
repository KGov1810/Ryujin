import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { footOf, roadPath, splash, toss } from './ground.ts';
import type { Cast, Spell } from './spell.ts';

const SPIT = '#a844c8';
const DROPS = ['#e9a6ff', '#b04fd0', '#6d2a92', '#c9f04a'];
const SPIT_FLIGHT = 0.13;
const GROUND = -0.1;
const LIME = '#c9f74a';
const FUMES = ['#a844c8', '#8c4fb0', '#a9d64a'];
const CAPS = ['toadstool', 'mushroom', 'mushroom'] as const;
const BUBBLE = '#c8ff6a';
const SKIN = '#a8ef2c';
const BIG_BUBBLE = 0.6;

const SPLAT_STROKES = [[[0.1, 0.92], [2.9, 0.66]], [[0.75, 0.6], [3.7, 0.9]], [[1.5, 0.85], [4.4, 0.58]], [[2.15, 0.62], [5.1, 0.88]], [[5.75, 0.7]]] as const;

const ZONE = 0.94;
const DRAWN = 0.66;
const THICKNESS = 0.88;
const SLAM = 0.1;
const HEAD = 0.3;
const DRYING = 0.45;
const CAP_END = 2.25;
const ROAD_AWAY = 2;
const NEAREST = 1;
const FARTHEST = 2.6;
const BUBBLES = 22;
const CROWDING = 1.3;
const SPLATTED = 11;
const END = 2.45;
const FITTINGS = 5;

interface Course {
  leaves?: readonly [parent: number, share: number];
  wait?: number;
  grow: number;
  end: number;
  width: readonly [start: number, tip: number];
  path: readonly (readonly [along: number, back: number])[];
}

const DELTA: readonly Course[] = [
  { grow: 0.8, end: 2.4, width: [1.1, 0.8], path: [[-0.1, 0.1], [-0.35, -0.75], [-1.1, -1.5], [-2.3, -2.12], [-3.6, -1.85], [-4.7, -2.1], [-5.75, -1.85]] },
  { grow: 0.84, end: 2.42, width: [1.1, 0.8], path: [[0.15, 0.1], [0.55, -0.7], [1.2, -1.55], [2.4, -1.95], [3.5, -2.2], [4.6, -1.85], [5.8, -2.15]] },
  { leaves: [0, 0.25], grow: 0.4, end: 2.42, width: [0.8, 0.8], path: [[-0.95, -1.4], [-0.35, -2.15], [0.55, -2.4], [1.6, -1.95]] },
  { leaves: [2, 0.3], grow: 0.45, end: 2.3, width: [0.6, 0.4], path: [[-0.3, -2.2], [-0.55, -3.05], [0.05, -3.8], [-0.15, -4.75]] },
  { leaves: [0, 0.5], grow: 0.45, end: 2.28, width: [0.75, 0.42], path: [[-2.5, -2.1], [-2.75, -3], [-3.65, -3.45], [-3.85, -4.4]] },
  { leaves: [4, 0.4], grow: 0.32, end: 2.2, width: [0.42, 0.32], path: [[-2.95, -3.2], [-2.35, -3.75], [-2.45, -4.45]] },
  { leaves: [0, 0.66], grow: 0.45, end: 2.28, width: [0.68, 0.4], path: [[-3.4, -1.85], [-3.6, -0.95], [-4.45, -0.45], [-4.5, 0.55]] },
  { leaves: [6, 0.4], grow: 0.32, end: 2.2, width: [0.42, 0.3], path: [[-3.75, -0.8], [-3.1, -0.15], [-3.2, 0.6]] },
  { leaves: [1, 0.5], grow: 0.45, end: 2.3, width: [0.75, 0.42], path: [[2.5, -1.95], [2.6, -2.95], [3.5, -3.55], [3.55, -4.6]] },
  { leaves: [8, 0.4], grow: 0.32, end: 2.2, width: [0.42, 0.32], path: [[2.65, -3.1], [1.95, -3.65], [1.95, -4.35]] },
  { leaves: [1, 0.74], grow: 0.42, end: 2.3, width: [0.68, 0.4], path: [[3.9, -2.05], [4, -1.1], [4.95, -0.6], [4.9, 0.35]] },
  { leaves: [10, 0.4], grow: 0.3, end: 2.2, width: [0.42, 0.3], path: [[4.15, -0.95], [3.45, -0.4], [3.5, 0.25]] },
  { wait: 0.07, grow: 0.6, end: 2.3, width: [0.72, 0.4], path: [[0.15, 0.1], [1.2, 0.75], [1.75, 2], [3, 2.7], [3.6, 4.1]] },
  { leaves: [12, 0.5], grow: 0.3, end: 2.2, width: [0.42, 0.28], path: [[1.95, 2.15], [1.5, 3.15], [1.8, 4.3]] },
  { wait: 0.11, grow: 0.5, end: 2.28, width: [0.68, 0.36], path: [[-0.1, 0.1], [-1.45, 0.6], [-2.3, 1.85], [-2.05, 3.4]] },
  { leaves: [0, 0.84], grow: 0.32, end: 2.2, width: [0.48, 0.32], path: [[-4.6, -2.1], [-5.2, -2.85], [-5.1, -3.6]] },
  { leaves: [1, 0.85], grow: 0.32, end: 2.2, width: [0.48, 0.32], path: [[4.75, -1.95], [5.2, -2.8], [5, -3.6]] },
];

const CAPS_AT = [[3, 0.97, 0, 0.74], [4, 0.97, 0, 0.84], [5, 0.95, 0.05, 0.66], [6, 0.97, 0, 1.15], [7, 0.95, 0, 0.8], [8, 0.97, 0, 0.8], [9, 0.95, 0, 0.66], [10, 0.97, 0, 1.1], [11, 0.95, 0, 0.75], [12, 0.97, 0, 1.1], [13, 0.95, 0, 0.8], [14, 0.96, 0, 1], [15, 0.95, 0, 0.72], [16, 0.95, 0, 0.72], [4, 0.42, 0.32, 0.62], [8, 0.42, 0.34, 0.66], [6, 0.4, -0.3, 0.6], [12, 0.5, 0.32, 0.6], [4, 0.8, -0.26, 0.5], [8, 0.8, 0.26, 0.5], [6, 0.82, 0.24, 0.5], [12, 0.82, 0.25, 0.5], [10, 0.8, -0.24, 0.5]] as const;

interface Layout {
  size: number;
  place: (along: number, back: number) => THREE.Vector3;
}

interface Laid {
  path: THREE.Vector3[];
  width: number;
}

const lengthOf = (path: readonly THREE.Vector3[]): number => path.slice(1).reduce((sum, at, i) => sum + at.distanceTo(path[i]!), 0);
const arrival = (share: number): number => 1 - Math.sqrt(1 - share);

function walk(path: readonly THREE.Vector3[], distance: number): { at: THREE.Vector3; bearing: number } {
  let left = distance;
  for (let i = 1; i < path.length; i++) {
    const [from, to] = [path[i - 1]!, path[i]!];
    const step = from.distanceTo(to);
    if (step > 0 && (left <= step || i === path.length - 1)) return { at: from.clone().lerp(to, Math.min(1, left / step)), bearing: Math.atan2(to.z - from.z, to.x - from.x) };
    left -= step;
  }
  return { at: path[0]!.clone(), bearing: 0 };
}

function offPath(path: readonly THREE.Vector3[], at: THREE.Vector3): number {
  return Math.min(...path.map((from, i) => new THREE.Line3(from, path[i + 1] ?? from).closestPointToPoint(at, true, new THREE.Vector3()).distanceTo(at)));
}

function pour(effects: Effects, laid: Laid[], path: THREE.Vector3[], width: number, tip: number, start: number, grow: number, end: number): void {
  laid.push({ path, width });
  effects.later(start, () => effects.streams.run('mud', path, { width, tip, span: end - start, grow, fade: DRYING, ragged: 0.45 }));
}

function mushroom(effects: Effects, at: THREE.Vector3, size: number, start: number, shape: (typeof CAPS)[number]): void {
  effects.later(start, () => {
    const foot = at.clone().setY(GROUND);
    const span = CAP_END - start + between(-0.1, 0.1);
    effects.pieces.show(shape, foot, { size, span, rise: 0.25 / span, fall: 0.45 / span, turn: spread(0.6), sway: 0.05 });
    effects.several(4, (share) => effects.sparks.emit({ look: 'drop', at: foot.clone().setY(size * 0.8), velocity: around(share * FULL_TURN + spread(0.5), between(0.4, 0.9), between(0.3, 0.9)), color: LIME, size: 0.06, span: between(0.6, 0.9) }));
  });
}

function layOut({ center, radius, road }: Cast): Layout {
  const home = footOf(center);
  const closest = roadPath(road, center, radius).flatMap((run) => run.slice(1).map((to, i) => {
    const [from, end] = [footOf(run[i]!), footOf(to)];
    return { at: new THREE.Line3(from, end).closestPointToPoint(home, true, new THREE.Vector3()), ahead: end.sub(from).normalize() };
  })).sort((a, b) => a.at.distanceTo(home) - b.at.distanceTo(home))[0];
  const ahead = closest?.ahead ?? new THREE.Vector3(1, 0, 0);
  const back = new THREE.Vector3(ahead.z, 0, -ahead.x);
  const gap = closest ? home.clone().sub(closest.at).dot(back) : 0;
  if (gap < 0) back.negate();
  const placeAt = (size: number): Layout['place'] => {
    const shift = closest ? THREE.MathUtils.clamp(Math.abs(gap), NEAREST, FARTHEST) - ROAD_AWAY * size : 0;
    return (along, away) => home.clone().addScaledVector(ahead, along * size).addScaledVector(back, away * size - shift * THREE.MathUtils.clamp(-away / ROAD_AWAY, 0, 1));
  };
  const spots = DELTA.flatMap(({ path }) => path);
  let size = DRAWN;
  for (let i = 0; i < FITTINGS; i++) size *= (radius * ZONE) / Math.max(...spots.map((spot) => placeAt(size)(...spot).distanceTo(home)));
  return { size, place: placeAt(size) };
}

function flood(effects: Effects, laid: Laid[], cast: Cast): void {
  const { size: scale, place } = layOut(cast);
  const thickness = THICKNESS * (scale / DRAWN);
  const growth = Math.sqrt(scale / DRAWN);
  const home = footOf(cast.center);
  const starts: number[] = [];
  const reached = (stream: number, share: number): number => starts[stream]! + DELTA[stream]!.grow * arrival(share);
  for (const { leaves, wait = 0, grow, end, width: [width, tip], path } of DELTA) {
    const start = leaves ? reached(...leaves) : SLAM + wait;
    starts.push(start);
    pour(effects, laid, path.map(([along, back]) => place(along, back)), width * thickness, tip * thickness, start, grow, end);
  }
  CAPS_AT.forEach(([stream, share, side, size], i) => {
    const { path } = laid[stream]!;
    const { at, bearing } = walk(path, lengthOf(path) * share);
    at.add(around(bearing + FULL_TURN / 4, side * scale, 0));
    mushroom(effects, at, size * growth * (at.distanceTo(home) < CROWDING ? 0.6 : 0.95), reached(stream, Math.min(share, 0.93)) + 0.07 * (i % 5), CAPS[i % CAPS.length]!);
  });
}

function fester(effects: Effects, laid: readonly Laid[]): void {
  effects.several(BUBBLES, (share) => {
    const { path, width } = laid[Math.trunc(share * laid.length)]!;
    const at = walk(path, lengthOf(path) * between(0.25, 0.9)).at.add(around(between(0, FULL_TURN), width * 0.3, 0)).setY(0);
    const size = width > 0.6 && Math.random() < 0.6 ? between(0.6, 0.8) : between(0.28, 0.45);
    const span = between(0.5, 0.75);
    effects.later(0.6 + ((share * 7) % 1) * 0.95, () => {
      effects.pieces.show('bubble', at, { size, span, rise: 0.7, fall: 0.1, tint: BUBBLE });
      if (size >= BIG_BUBBLE) effects.sparks.emit({ look: 'bubble', at: at.clone().setY(size / 2), color: SKIN, size: size * 0.36, span });
    });
  });
  effects.several(14, (share) => effects.later(0.5 + share * 1.1, () => {
    const at = walk(laid[Math.trunc(Math.random() * laid.length)]!.path, between(0, 2)).at.setY(0.3);
    effects.sparks.emit({ look: 'smoke', at, velocity: new THREE.Vector3(spread(0.3), between(0.35, 0.7), spread(0.3)), color: pick(FUMES), size: between(0.45, 0.7), span: between(0.7, 0.9) });
  }));
}

export const dokunuma: Spell = {
  attack: (effects, { from, points: [target] }) => {
    const ground = footOf(target);
    for (const [size, lag] of [[0.55, 0], [0.3, 0.14], [0.2, 0.26]] as const) toss(effects, SPIT, size, from.clone().lerp(target, 0.25 - lag), target, SPIT_FLIGHT);
    effects.later(SPIT_FLIGHT, () => {
      const turn = between(0, FULL_TURN);
      const run = (path: THREE.Vector3[], width: number, tip: number): void => effects.streams.run('mud', path, { width, tip, span: between(0.85, 1), grow: 0.1, fade: 0.3, ragged: 0.2 });
      run([ground.clone().add(around(turn, 0.5, 0)), ground.clone().add(around(turn + Math.PI, 0.5, 0))], 1.05, 1.05);
      for (const [first, second] of SPLAT_STROKES) {
        const end = ([bearing, length]: readonly [number, number]): THREE.Vector3 => ground.clone().add(around(turn + bearing, length, 0));
        run([end(first), ground.clone(), ...(second ? [end(second)] : [])], 0.36, 0.36);
      }
      splash(effects, DROPS, target, 9, 2.6);
      for (const [size, wait] of [[0.62, 0.04], [0.45, 0.16], [0.36, 0.3]] as const) {
        const at = ground.clone().add(around(between(0, FULL_TURN), between(0.25, 0.7), 0));
        effects.later(wait, () => effects.pieces.show('bubble', at, { size, span: 0.45, rise: 0.7, fall: 0.1, tint: BUBBLE }));
      }
      effects.several(2, () => effects.sparks.emit({ look: 'smoke', at: target.clone().setY(target.y + 0.5), velocity: new THREE.Vector3(spread(0.5), between(0.5, 1), spread(0.5)), color: '#b7e84a', size: between(0.3, 0.45), span: 0.6 }));
    });
  },
  power: (effects, cast) => {
    const laid: Laid[] = [];
    splash(effects, DROPS, cast.center.clone().setY(0.6), 14, 3.4);
    flood(effects, laid, cast);
    effects.later(SLAM, () => splash(effects, DROPS, footOf(cast.center).setY(0.3), 16, 5));
    fester(effects, laid);
    const bare = cast.points.map(footOf).filter((at) => laid.every(({ path, width }) => offPath(path, at) > width / 2));
    for (const at of bare.slice(0, SPLATTED)) {
      const turn = between(0, FULL_TURN);
      for (const [bearing, length] of [[0, 0.62], [1.4, 0.45]] as const) {
        const reach = around(turn + bearing, length, 0);
        pour(effects, [], [at.clone().sub(reach), at, at.clone().add(reach)], 0.6, 0.45, HEAD + at.distanceTo(footOf(cast.center)) * 0.05, 0.2, END);
      }
    }
  },
};
