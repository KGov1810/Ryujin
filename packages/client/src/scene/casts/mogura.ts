import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { isCalm } from '../motion.ts';
import { GULF } from '../reactions.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf, MANY, roadPath, sideOf } from './ground.ts';
import type { Cast, Spell, Walk } from './spell.ts';

const EARTH = 'stone';
const DUST = ['#a58a6c', '#8d7156'];
const GRAVITY = 16;
const TREMOR = 0.5;

const DIG = 0.03;
const HIT = 0.24;
const TRAIL_END = 1.05;

const STEP = 0.25;
const KNOT = 5;
const NEAR = 1.6;
const BACK = 7;
const PUSHED = 0.6;
const LIP = 1.15;
const BREADTH = 1.95;
const OPENS = 0.1;
const OPENED = 0.34;
const CLOSED = 1.45;
const LANES = 5;
const SHALLOW = 0.62;
const ASIDE = [-0.7, 0.75, 0.05];
const OVER = 0.12;
const DIVES = 0.72;
const WORMS = 3;

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

function clods(effects: Effects, at: THREE.Vector3, count: number, pace: number, lift: number, size: number, longest = 1): void {
  if (isCalm()) return;
  effects.several(count, (share) => {
    const angle = share * FULL_TURN + spread(0.4);
    const rise = lift * between(0.6, 1);
    effects.crystals.toss(EARTH, at.clone().add(around(angle, 0.2, 0.1)), around(angle, pace * between(0.4, 1), rise), size * between(0.55, 1.15), Math.min(longest, (2 * rise) / GRAVITY + between(0.1, 0.25)), GRAVITY);
  });
}

function haze(effects: Effects, at: THREE.Vector3, count: number, size: number): void {
  effects.several(count, (share) => effects.sparks.emit({ look: 'dust', at: above(at, 0.12), velocity: around(share * FULL_TURN + spread(0.5), size * 1.3, 0.3), color: pick(DUST), size: size * between(0.7, 1.1), span: between(0.38, 0.52) }));
}

function grass(effects: Effects, at: THREE.Vector3, count: number, reach: number, span: number): void {
  const turn = between(0, FULL_TURN);
  for (let i = 0; i < count; i++) {
    const to = at.clone().add(around(turn + (i / count) * FULL_TURN, reach * between(0.7, 1.1), 0.02));
    effects.pieces.show('tuft', to, { size: between(0.3, 0.42), span, turn: i, rise: 0.25, fall: 0.3, ...(!isCalm() && { from: at }) });
  }
}

export function worm(effects: Effects, at: THREE.Vector3, span = 0.75): void {
  const to = at.clone().add(around(between(0.2, 0.9) * (FULL_TURN / 4), 0.85, 0.06));
  effects.pieces.show('worm', to, { size: 0.65, span, turn: between(0, FULL_TURN), sway: 0.5, rise: 0.4, fall: 0.25, ...(!isCalm() && { from: at }) });
}

export function mound(effects: Effects, at: THREE.Vector3, size: number, span: number, share = 1): void {
  const foot = footOf(at);
  const lean = around(between(-0.5, 0.5), 0.6 * size, 0);
  effects.streams.run('ridge', [foot.clone().sub(lean), foot.clone().add(lean)], { width: 1.5 * size, span, grow: 0.06, fade: 0.28, ragged: 0.8 });
  clods(effects, foot, 9 * share, 2.2 * size, 5, 0.15, span);
  haze(effects, foot, 4 * share, 0.5 * size);
  grass(effects, foot, Math.ceil(3 * share), 0.8 * size, span * 0.9);
}

export function gallery(effects: Effects, path: readonly THREE.Vector3[], width: number, grow: number, span: number): void {
  effects.streams.run('ridge', path, { width, tip: width * 1.15, span, grow, fade: Math.min(0.35, span * 0.4), ragged: 0.7 });
  path.forEach((at, i) => effects.later((i / path.length) * grow, () => {
    clods(effects, at, 2, 1, 2.6, 0.12);
    if (i % 2) effects.pieces.show('tuft', above(at, 0.06), { size: between(0.24, 0.34), span: span - grow, turn: between(0, FULL_TURN), rise: 0.1, fall: 0.4 });
  }));
}

export function winding(from: THREE.Vector3, to: THREE.Vector3, sway: number): THREE.Vector3[] {
  const side = sideOf(from, to);
  const count = Math.max(2, Math.round(flat(from, to) / 0.9));
  return Array.from({ length: count + 1 }, (_, i) => footOf(from).lerp(footOf(to), i / count).addScaledVector(side, sway * Math.sin((i / count) * FULL_TURN)));
}

export function openGround(effects: Effects, at: THREE.Vector3, size: number, span: number): void {
  const foot = footOf(at);
  const half = new THREE.Vector3(0.8 * size, 0, 0);
  effects.streams.run('pit', [foot.clone().sub(half), foot.clone().add(half)], { width: 1.25 * size, span, grow: 0.16, fade: span * 0.4, ragged: 0.8 });
  clods(effects, foot, 8, 1.8 * size, 3.6, 0.13 * size);
  haze(effects, foot, 5, 0.5 * size);
  grass(effects, foot, 3, 0.95 * size, span * 0.8);
}

interface Spot {
  trail: number;
  step: number;
}

function trailsOf({ road, center, radius }: Cast): THREE.Vector3[][] {
  return roadPath(road, center, radius + BACK).filter((run) => run.length > 1).map((run) => {
    const curve = new THREE.CatmullRomCurve3(run);
    return curve.getSpacedPoints(Math.ceil(curve.getLength() / STEP)).map(footOf);
  });
}

function spotOf(trails: readonly THREE.Vector3[][], at: THREE.Vector3): Spot | undefined {
  let [best, near]: [Spot | undefined, number] = [undefined, NEAR];
  trails.forEach((points, trail) => points.forEach((point, step) => {
    const gap = flat(point, at);
    if (gap < near) [best, near] = [{ trail, step }, gap];
  }));
  return best;
}

const knotsOf = (points: readonly THREE.Vector3[], start: number, end: number): THREE.Vector3[] => points.slice(Math.max(0, start), end + 1).filter((_, i, all) => i % KNOT === 0 || i === all.length - 1);

const wasPushed = (walk: Walk, at: THREE.Vector3): boolean => flat(walk(0), at) > PUSHED;
const resists = (walk: Walk, at: THREE.Vector3): boolean => !wasPushed(walk, at) && flat(walk(1), at) > 0.01;

function pits(spots: readonly { spot: Spot; stands: boolean }[]): { trail: number; start: number; end: number }[] {
  const found: { trail: number; start: number; end: number }[] = [];
  let isOpen = false;
  for (const { spot: { trail, step }, stands } of spots.toSorted((a, b) => a.spot.trail - b.spot.trail || a.spot.step - b.spot.step)) {
    const last = found.at(-1);
    if (!stands && isOpen && last?.trail === trail) last.end = step;
    else if (!stands) found.push({ trail, start: step, end: step });
    isOpen = !stands;
  }
  return found;
}

function trench(effects: Effects, path: readonly THREE.Vector3[]): void {
  effects.streams.run('pit', path, { width: BREADTH, span: CLOSED - OPENS, grow: OPENED, fade: 0.6, ragged: 0.35 });
  const count = Math.min(18, path.length * 2);
  effects.several(count, (share) => {
    const i = Math.min(path.length - 2, Math.trunc(share * (path.length - 1)));
    const spot = path[i]!.clone().lerp(path[i + 1]!, between(0, 1));
    const rim = sideOf(path[i]!, path[i + 1]!).multiplyScalar(pick([-1, 1]) * BREADTH * between(0.45, 0.55));
    effects.later(OPENED * share, () => {
      clods(effects, spot, 3, 1.8, 3.8, 0.14);
      effects.pieces.show('tuft', spot.clone().add(rim), { size: between(0.35, 0.5), span: 1, turn: between(0, FULL_TURN), rise: 0.15, fall: 0.35 });
    });
  });
}

export const mogura: Spell = {
  attack: (effects, { from, center, points: [target], walks: [walk = () => target.clone()] }) => {
    const aim = footOf(walk(HIT));
    const paws = footOf(from).lerp(footOf(center), 0.45);
    haze(effects, paws, 4, 0.4);
    effects.later(DIG, () => gallery(effects, winding(paws, aim, 0.3), 0.72, HIT - DIG, TRAIL_END - DIG));
    effects.later(HIT - 0.02, () => mound(effects, aim, 1.05, 0.9));
  },
  power: (effects, cast) => {
    const { center, radius, points, walks } = cast;
    effects.quake(center, radius, TREMOR);
    haze(effects, footOf(center), 8, 0.9);
    const trails = trailsOf(cast);
    const preys = points.flatMap((at, i) => {
      const spot = spotOf(trails, at);
      const walk = walks[i] ?? (() => at.clone());
      return spot ? [{ at, walk, spot, stands: resists(walk, at) }] : [];
    });
    const lip = Math.round(LIP / STEP);
    effects.later(OPENS, () => {
      for (const { trail, start, end } of pits(preys)) trench(effects, knotsOf(trails[trail]!, start - lip, end + lip));
      for (const { at } of preys.filter(({ stands }) => stands).slice(0, LANES)) clods(effects, footOf(at), 6, 1.8, 3.6, 0.14);
    });
    const pushed = preys.filter(({ walk, at }) => wasPushed(walk, at)).map((prey) => ({ ...prey, out: prey.walk(GULF.out) })).toSorted((a, b) => a.spot.trail - b.spot.trail || a.spot.step - b.spot.step);
    const band = Math.ceil(pushed.length / LANES);
    for (let lane = 0; lane * band < pushed.length; lane++) {
      const { spot, out, at } = pushed[lane * band]!;
      const end = spotOf(trails, out);
      const back = end?.trail === spot.trail && end.step < spot.step ? knotsOf(trails[spot.trail]!, end.step, Math.round(THREE.MathUtils.lerp(end.step, spot.step, SHALLOW))).toReversed() : winding(at, out, 0);
      const side = ASIDE[lane % ASIDE.length]!;
      const path = back.map((point, i) => point.addScaledVector(sideOf(back[Math.max(0, i - 1)]!, back[Math.min(back.length - 1, Math.max(1, i))]!), side * Math.cos((Math.PI * i) / (back.length - 1) / 2) ** 0.7 + spread(0.1)).setY(OVER));
      effects.later(DIVES, () => gallery(effects, path, 0.62, GULF.out - DIVES, 0.85));
    }
    const isFull = pushed.length <= MANY;
    const pack = Math.ceil(pushed.length / 20);
    pushed.forEach(({ out }, i) => {
      if (i % pack) return;
      effects.later(GULF.out - 0.02, () => {
        mound(effects, out, 0.85, 1, isFull ? 1 : 0.5);
        if (i % Math.ceil(pushed.length / WORMS) === 0) worm(effects, footOf(out));
      });
    });
  },
};
