import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, spread } from './chance.ts';
import { above, footOf, sideOf, SIGHT, splash } from './ground.ts';
import type { Cast, Road, Spell, Walk } from './spell.ts';

const HONEY = ['#fbec8a', '#f2e25a', '#d8b43a'];
const LIGHT = '#6e6424';
const HAZE = '#f7ea78';
const LAMP = { back: 1, up: 1.15, side: 0.3 };

const LAUNCH = 0.04;
const FLIGHT = 0.18;
const PULL = 280;
const TAIL = 3;
const LAG = 0.022;
const OUT = 4;
const SPIRAL = 0.2;
const CIRCLING = 0.34;

const DARK = 0.33;
const NIGHT = 2.35;
const PULSES = [[0.4, 0.9], [0.72, 0.35], [1.02, 0]] as const;
const SWARM = 52;
const EACH = 10;
const FEWEST = 24;
const BORN = 0.42;
const LEAVES = 1.02;
const JOURNEY = 0.5;
const CLEARING = 1.05;
const TRIES = 8;
const NEXT = 1.9;

const FLAP = 0.5;
const LIFT = 0.3;
const STEEP = 0.5;
const THREAD = 0.022;
const TRACE = 0.5;
const ARC = 1.878;
const BULGE = 0.656;
const HEART = 0.406;

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

function lampOf(center: THREE.Vector3, target: THREE.Vector3): THREE.Vector3 {
  const ahead = footOf(target).sub(footOf(center));
  if (ahead.lengthSq() === 0) ahead.z = 1;
  ahead.normalize();
  return center.clone().addScaledVector(ahead, -LAMP.back).add(new THREE.Vector3(ahead.z * LAMP.side, LAMP.up, -ahead.x * LAMP.side));
}

function shine(effects: Effects, at: THREE.Vector3, size: number, span: number): void {
  const behind = at.clone().addScaledVector(SIGHT, -0.3);
  effects.sparks.emit({ look: 'smoke', at: behind, color: HAZE, size: size * 0.8, span });
  effects.sparks.emit({ look: 'sun', at: behind, color: LIGHT, size: size * 0.45, span });
}

function halo(effects: Effects, look: 'sun' | 'smoke', from: THREE.Vector3, to: THREE.Vector3, size: number, span: number): void {
  const way = to.clone().sub(from);
  const lift = Math.max(0, LIFT * flat(from, to) - STEEP * Math.abs(way.y));
  const velocity = way.clone().setY(0.4 * way.y + 4 * lift).divideScalar(span);
  effects.sparks.emit({ look, at: from.clone().addScaledVector(SIGHT, -0.15), velocity, color: look === 'sun' ? LIGHT : HAZE, size, span, gravity: (8 * lift - 1.2 * way.y) / span ** 2 });
}

function fly(effects: Effects, from: THREE.Vector3, to: THREE.Vector3, size: number, span: number, fall = 0.06): void {
  effects.pieces.show('firefly', to, { size, span, from, rise: 1, fall, turn: Math.atan2(to.x - from.x, to.z - from.z), sway: FLAP });
}

function thread(effects: Effects, from: THREE.Vector3, to: THREE.Vector3): void {
  const length = from.distanceTo(to);
  const radius = length / ARC;
  const out = sideOf(to, from);
  const middle = from.clone().lerp(to, 0.5);
  const tilt = Math.asin(length > 0 ? (to.y - from.y) / length : 0);
  effects.ribbons.blade('sun', middle.addScaledVector(out, radius * HEART), { radius, tilt, turn: Math.atan2(out.z, out.x) }, THREAD, TRACE);
}

function curve(effects: Effects, from: THREE.Vector3, to: THREE.Vector3, size: number): void {
  const crest = from.clone().lerp(to, 0.5).addScaledVector(sideOf(to, from), (from.distanceTo(to) / ARC) * BULGE);
  fly(effects, from, crest, size, JOURNEY / 2);
  halo(effects, 'smoke', from, crest, size * 0.7, JOURNEY / 2);
  effects.later(JOURNEY / 2, () => {
    fly(effects, crest, to, size, JOURNEY / 2, 0.3);
    halo(effects, 'smoke', crest, to, size * 0.7, JOURNEY / 2);
  });
  effects.later(JOURNEY / 2, () => thread(effects, from, to));
}

function drop(effects: Effects, from: THREE.Vector3, target: THREE.Vector3): void {
  const velocity = target.clone().sub(from).divideScalar(FLIGHT);
  velocity.y += (PULL * FLIGHT) / 2;
  effects.several(TAIL, (share) => effects.later(LAUNCH + share * TAIL * LAG, () => effects.sparks.emit({ look: 'drop', at: from, velocity, color: HONEY[share * TAIL]!, size: 0.3 * (1 - share) ** 1.4, span: FLIGHT, gravity: PULL })));
}

function burst(effects: Effects, walk: Walk): void {
  const target = walk(LAUNCH + FLIGHT);
  shine(effects, target.clone().addScaledVector(SIGHT, 0.4), 0.8, 0.3);
  splash(effects, HONEY, target, 7, 2.4);
  effects.several(OUT, (share) => {
    const angle = share * FULL_TURN + spread(0.4);
    const ring = (turn: number, reach: number, seconds: number): THREE.Vector3 => above(walk(LAUNCH + FLIGHT + seconds), 0.5).add(around(angle + turn, reach, spread(0.15)));
    const [near, far] = [ring(0.5, between(0.5, 0.7), SPIRAL), ring(1.9, between(0.95, 1.15), SPIRAL + CIRCLING)];
    fly(effects, target, near, 0.4, SPIRAL);
    effects.later(SPIRAL, () => {
      fly(effects, near, far, 0.4, CIRCLING, 0.3);
      halo(effects, 'smoke', near, far, 0.36, CIRCLING);
      thread(effects, near, far);
    });
  });
}

function grassBeside(road: Road, dragons: readonly THREE.Vector3[], at: THREE.Vector3, side: number): THREE.Vector3 {
  const [here] = [...road].sort((a, b) => flat(a.at, at) - flat(b.at, at));
  const next = here && road.find((cell) => Math.abs(here.order - cell.order) === 1 && flat(cell.at, here.at) < NEXT);
  const across = next ? sideOf(here.at, next.at) : new THREE.Vector3(0, 0, 1);
  const along = new THREE.Vector3(across.z, 0, -across.x);
  const taken = [...road.map((cell) => cell.at), ...dragons];
  let home = footOf(at);
  for (let i = 0; i < TRIES; i++) {
    home = footOf(here?.at ?? at).addScaledVector(across, side * between(1.2, 2.5)).addScaledVector(along, spread(1.4)).setY(0.2);
    if (taken.every((spot) => flat(spot, home) > CLEARING)) break;
  }
  return home;
}

function rise(effects: Effects, { road, dragons }: Cast, walk: Walk): void {
  const born = BORN + between(0, 0.5);
  const leaves = LEAVES + between(0, 0.42);
  const home = grassBeside(road, dragons, walk(born), Math.random() < 0.5 ? 1 : -1);
  const perch = home.clone().add(new THREE.Vector3(spread(0.35), between(0.55, 1.25), spread(0.3)));
  const size = between(0.3, 0.4);
  const goal = above(walk(leaves + JOURNEY), 0.7).add(around(between(0, FULL_TURN), 0.25, spread(0.2)));
  effects.later(born, () => {
    fly(effects, home, perch, size, leaves - born);
    halo(effects, 'smoke', home, perch, size * 1.2, leaves - born);
    halo(effects, 'sun', home, perch, size * 1.4, leaves - born);
  });
  effects.later(leaves, () => curve(effects, perch, goal, size));
}

export const hotaru: Spell = {
  attack: (effects, { center, points, walks }) => points.forEach((target, i) => {
    const lamp = lampOf(center, target);
    shine(effects, lamp, 0.8, 0.22);
    drop(effects, lamp, target);
    effects.later(LAUNCH + FLIGHT, () => burst(effects, walks[i]!));
  }),
  power: (effects, cast) => {
    const { center, points, walks } = cast;
    const lamp = lampOf(center, points[0] ?? center);
    effects.dim(DARK, NIGHT);
    shine(effects, above(lamp, PULSES[0][1]), 0.7, PULSES[0][0]);
    for (const [pulse, raised] of PULSES) effects.later(pulse, () => shine(effects, above(lamp, raised), 1.3, 0.4));
    if (points.length === 0) return;
    let index = 0;
    effects.several(THREE.MathUtils.clamp(points.length * EACH, FEWEST, SWARM), () => rise(effects, cast, walks[index++ % points.length]!));
  },
};
