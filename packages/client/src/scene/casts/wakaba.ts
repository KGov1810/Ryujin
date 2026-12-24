import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { footOf, QUARTER, roadPath } from './ground.ts';
import type { Cast, Road, Spell } from './spell.ts';

const SEED_FLIGHT = 0.15;
const SPROUT = new THREE.Vector3(0.42, 0, 0.46);
const YOUNG = '#f2ffc0';
const LEAVES = ['#4f9c2a', '#79c92c', '#b9ec4a'];
const SOIL = '#c9b28a';
const HELD = 1.2;

const JUNGLE_CELLS = 8;
const ROOTS = 6;
const DIVE = 0.24;
const PACE = 9;
const SOFTEN = 0.14;
const LONGEST = 0.8;
const VINE_END = 2.45;
const WITHER = 0.4;
const HUMP = 1.75;
const HOME = 0.4;
const BOW = 0.3;
const REACH = 5;
const THICKNESS = [0.6, 0.3] as const;
const THORN_GAP = 0.27;

/** The seed bursts open; the stems it winds around the target are the thorns that last, in scene/zones.ts. */
function germinate(effects: Effects, target: THREE.Vector3): void {
  const foot = footOf(target);
  const seed = foot.clone().add(SPROUT);
  for (const [side, size] of [[-1, 0.62], [1, 0.54]] as const) effects.pieces.show('leaf', seed.clone().setY(0.12), { size, span: HELD, turn: side * QUARTER * 0.8, tint: YOUNG, rise: 0.25, fall: 0.3, sway: 0.08 });
  effects.debris('stone', seed, 6, 1.1, 0.07);
  effects.dust(seed, 0.5, 3, SOIL);
  effects.later(0.12, () => effects.several(8, (share) => effects.sparks.emit({ look: 'petal', at: foot.clone().setY(0.7), velocity: around(share * FULL_TURN, between(1, 1.8), between(1, 2)), color: pick(LEAVES), size: between(0.13, 0.2), span: between(0.7, 0.95), gravity: 4 })));
}

const nearest = (road: Road, center: THREE.Vector3): THREE.Vector3[] =>
  road
    .map(({ at }) => ({ at, away: Math.round(Math.hypot(at.x - center.x, at.z - center.z) * 1000) }))
    .sort((a, b) => a.away - b.away)
    .slice(0, JUNGLE_CELLS)
    .map(({ at }) => at);

function burrow(effects: Effects, at: THREE.Vector3): void {
  effects.debris('stone', at, 4, 1.3, 0.09);
  effects.dust(at, 0.6, 3, SOIL);
  effects.several(3, () => effects.sparks.emit({ look: 'petal', at: at.clone().setY(0.3), velocity: new THREE.Vector3(spread(1.4), between(1.4, 2.4), spread(1.4)), color: pick(LEAVES), size: between(0.15, 0.22), span: 0.85, gravity: 4 }));
}

/** Which way the road runs beside the dragon. */
function axisOf({ center, road }: Cast): THREE.Vector3 {
  const home = footOf(center);
  const steps = roadPath(road, center, REACH).flatMap((run) => run.slice(1).map((to, i) => new THREE.Line3(footOf(run[i]!), footOf(to))));
  const away = (step: THREE.Line3): number => step.closestPointToPoint(home, true, new THREE.Vector3()).distanceTo(home);
  const closest = steps.sort((a, b) => away(a) - away(b))[0];
  return closest ? closest.delta(new THREE.Vector3()).normalize() : new THREE.Vector3(1, 0, 0);
}

/** One arch of a root: it leaves the ground at the first share of the course and dives back at the last. */
function arch(effects: Effects, course: THREE.Curve<THREE.Vector3>, first: number, last: number, start: number, grow: number): void {
  const length = course.getLength() * (last - first);
  const height = THREE.MathUtils.clamp(length * 0.42, 0.45, 0.68);
  const [width, tip] = [first, last].map((share) => THREE.MathUtils.lerp(...THICKNESS, share)) as [number, number];
  const placeAt = (share: number): THREE.Vector3 => course.getPointAt(THREE.MathUtils.lerp(first, last, share));
  const aheadAt = (share: number): THREE.Vector3 => course.getTangentAt(THREE.MathUtils.lerp(first, last, share));
  const crestAt = (share: number): THREE.Vector3 => placeAt(share).setY(height * Math.sin(Math.PI * share));
  const path = [0, 0.25, 0.5, 0.75, 1].map(placeAt);
  effects.later(start, () => effects.streams.run('bark', path, { width, tip, span: VINE_END - start, grow, fade: WITHER, ragged: 0.3, height }));
  for (const [share, side] of [[0.22, 1], [0.42, -1], [0.62, 1], [0.84, -1]] as const) {
    const ahead = aheadAt(share);
    const born = start + grow * share;
    effects.later(born, () => effects.pieces.show('leaf', crestAt(share), { size: between(0.42, 0.56), span: VINE_END - WITHER * share - born, turn: QUARTER - Math.atan2(ahead.z, ahead.x) - side * 0.9, rise: 0.15, fall: 0.2, sway: 0.05 }));
  }
  const count = Math.max(3, Math.round(length / THORN_GAP));
  for (let i = 0; i < count; i++) {
    const share = (i + 0.7) / (count + 0.4);
    const ahead = aheadAt(share);
    const root = crestAt(share);
    const tilt = new THREE.Vector3(-ahead.z, 0, ahead.x).multiplyScalar(i % 2 ? 0.8 : -0.8).addScaledVector(ahead, -0.3).setY(0.55).multiplyScalar(0.38);
    effects.later(start + grow * share, () => effects.crystals.sprout('bone', root, root.clone().add(tilt), THREE.MathUtils.lerp(width, tip, share) * 0.19, VINE_END - WITHER * share - start - grow * share));
  }
}

/** A root runs along the roadside, then bends and plunges into the road, as in the film. */
function root(effects: Effects, home: THREE.Vector3, axis: THREE.Vector3, cell: THREE.Vector3): void {
  const end = footOf(cell);
  const along = end.clone().sub(home).dot(axis);
  const ahead = axis.clone().multiplyScalar(along < 0 ? -1 : 1);
  const across = end.clone().sub(home).addScaledVector(axis, -along);
  const bow = across.clone().normalize().multiplyScalar(BOW);
  const placeAt = (forth: number, over: number): THREE.Vector3 => home.clone().addScaledVector(axis, along * forth).addScaledVector(across, over);
  const course = new THREE.CubicBezierCurve3(home.clone().addScaledVector(ahead, HOME).add(bow), placeAt(0.6, 0).sub(bow), placeAt(1.02, 0.1), end);
  const humps = Math.max(1, Math.round(course.getLength() / HUMP));
  const grow = Math.min(SOFTEN + course.getLength() / humps / PACE, LONGEST / humps);
  for (let hump = 0; hump < humps; hump++) {
    const start = DIVE + hump * grow;
    arch(effects, course, hump / humps, (hump + 1) / humps, start, grow);
    effects.later(start + grow, () => burrow(effects, course.getPointAt((hump + 1) / humps)));
  }
}

export const wakaba: Spell = {
  attack: (effects, { from, points: [target] }) => {
    const seed = footOf(target).add(SPROUT);
    for (const turn of [0, Math.PI]) effects.pieces.show('leaf', seed, { size: 0.34, span: SEED_FLIGHT * 1.2, turn, tint: YOUNG, rise: 0.83, fall: 0.1, from });
    effects.later(SEED_FLIGHT, () => germinate(effects, target));
  },
  power: (effects, cast) => {
    const home = footOf(cast.center);
    const axis = axisOf(cast);
    burrow(effects, home);
    for (const cell of nearest(cast.road, cast.center).slice(-ROOTS)) root(effects, home, axis, cell);
  },
};
