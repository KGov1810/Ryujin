import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { footOf, roadPath } from './ground.ts';
import type { Cast, Spell } from './spell.ts';

const GROUND = -0.1;
const SOUL = '#2fe08a';
const SOULS = [SOUL, '#1fce6b', '#a8ffd0'];
const MIST = ['#3fae82', '#7fe0b4'];
const SOIL = '#6b4c30';

const GRASP = 0.14;
const GRIP = 0.3;
const HELD = 0.95;
const HAND = 1.9;
const BURIED = -0.32;

const SIZE = 0.66;
const ROAD_AWAY = 2;
const NEAREST = 1.2;
const FARTHEST = 2.6;
const REACH = 5;
const GRAVE = 1.05;
const WAKE = 0.5;
const STEP = 0.06;
const RISE = 0.34;
const STRIDE = 0.24;
const STRIDES = 4;
const GROWN = 0.3;
const DEEP = -1.2;
const BURN = 0.42;
const END = 2.4;
const TALL = 1.35;
const FACING = 0.8;

// grave and where its dead walks to; the dragon is at 0, 0, the road runs along -2 and the enemies come from the left
const GRAVES = [
  { grave: [2.1, 1.05], goal: [0.35, -0.95] },
  { grave: [3.9, 0.35], goal: [1.8, -1.0] },
  { grave: [4.85, -1.1], goal: [2.9, -1.75] },
  { grave: [4.9, -2.95], goal: [2.1, -2.6] },
  { grave: [3.95, -4.1], goal: [0.75, -2.7] },
  { grave: [2.35, -4.65], goal: [-0.6, -2.9] },
] as const;

/** A soul flame: green tongues that lick upwards one after the other. */
function flame(effects: Effects, at: THREE.Vector3, tongues: number, wait = 0.06): void {
  effects.several(tongues, (share) => effects.later(share * tongues * wait, () => effects.sparks.emit({ look: 'drop', at: at.clone().add(new THREE.Vector3(spread(0.1), 0.05, 0)), velocity: new THREE.Vector3(spread(0.25), between(1.5, 2.2), 0), color: pick(SOULS), size: between(0.12, 0.2), span: between(0.25, 0.35) })));
}

function mist(effects: Effects, at: THREE.Vector3, size: number, span: number): void {
  effects.sparks.emit({ look: 'smoke', at: at.clone().setY(at.y + 0.2), velocity: new THREE.Vector3(spread(0.3), 0.2, spread(0.2)), color: pick(MIST), size, span });
}

function grasp(effects: Effects, from: THREE.Vector3, target: THREE.Vector3): void {
  const foot = footOf(target);
  effects.several(5, (share) => effects.later(share * GRASP, () => flame(effects, footOf(from).lerp(foot, 0.3 + share * 0.7), 2)));
  effects.later(GRASP, () => {
    effects.rings.mark('crater', foot, { radius: 1.25, span: HELD + 0.15, ground: GROUND });
    const at = foot.clone().setY(BURIED);
    const size = new THREE.Vector3(HAND, HAND + Math.max(0, target.y - 0.4), HAND);
    effects.pieces.show('palm', at, { size, span: GRIP, rise: 0.5, fall: 0, from: at.clone().setY(-HAND) });
    effects.later(GRIP, () => effects.pieces.show('hand', at, { size, span: HELD - GRIP, rise: 0, fall: 0.3 }));
    effects.debris('stone', foot, 6, 1.6, 0.11);
    effects.dust(foot, 0.7, 2, SOIL);
  });
  effects.several(3, (share) => effects.later(0.45 + share * 0.3, () => flame(effects, foot.clone().add(around(share * FULL_TURN, 0.6, 0.1)), 3)));
}

/** Where the drawing goes: its road lies on the stretch of road closest to the dragon. */
function layOut({ center, road }: Cast): (along: number, back: number) => THREE.Vector3 {
  const home = footOf(center);
  const closest = roadPath(road, center, REACH).flatMap((run) => run.slice(1).map((to, i) => {
    const [from, end] = [footOf(run[i]!), footOf(to)];
    return { at: new THREE.Line3(from, end).closestPointToPoint(home, true, new THREE.Vector3()), ahead: end.sub(from).normalize() };
  })).sort((a, b) => a.at.distanceTo(home) - b.at.distanceTo(home))[0];
  const ahead = closest?.ahead ?? new THREE.Vector3(1, 0, 0);
  const back = new THREE.Vector3(ahead.z, 0, -ahead.x);
  const gap = closest ? home.clone().sub(closest.at).dot(back) : ROAD_AWAY * SIZE;
  if (gap < 0) back.negate();
  const shift = THREE.MathUtils.clamp(Math.abs(gap), NEAREST, FARTHEST) - ROAD_AWAY * SIZE;
  return (along, away) => home.clone().addScaledVector(ahead, along * SIZE).addScaledVector(back, away * SIZE - shift * THREE.MathUtils.clamp(-away / ROAD_AWAY, 0, 1));
}

/** A dead comes out of its grave, then marches in small hops: each one takes over from the last where it stands. */
function rise(effects: Effects, grave: THREE.Vector3, goal: THREE.Vector3, wait: number): void {
  const foot = grave.clone().add(new THREE.Vector3(0, 0, 0.45));
  const walk = goal.clone().sub(foot);
  const turn = Math.atan2(walk.x, Math.abs(walk.x) * FACING);
  const march = (at: THREE.Vector3, from: THREE.Vector3, flight: number, span: number, fall = 0): void => effects.pieces.show('skeleton', at, { size: TALL, span, rise: flight / span, fall, from, turn });
  effects.later(wait, () => {
    march(foot, foot.clone().setY(DEEP), RISE, RISE + STRIDE * GROWN);
    effects.debris('stone', foot, 3, 1, 0.08);
  });
  for (let step = 0; step < STRIDES; step++) {
    const [from, at] = [step, step + 1].map((count) => foot.clone().addScaledVector(walk, count / STRIDES));
    const start = wait + RISE + step * STRIDE;
    const isThere = step === STRIDES - 1;
    effects.later(start, () => {
      march(at!, from!, STRIDE, isThere ? END - start : STRIDE * (1 + GROWN), isThere ? 0.3 : 0);
      mist(effects, from!, 0.4, 0.5);
    });
  }
  effects.later(END - BURN, () => effects.sparks.emit({ look: 'wisp', at: goal.clone().setY(TALL * 0.8), velocity: new THREE.Vector3(0, 1.1, 0), color: SOUL, size: 0.3, span: BURN }));
}

export const gaikotsu: Spell = {
  attack: (effects, { from, points: [target] }) => grasp(effects, from, target),
  power: (effects, cast) => {
    const place = layOut(cast);
    GRAVES.forEach(({ grave, goal }, i) => {
      const at = place(grave[0], grave[1]).setY(GROUND);
      const start = 0.08 + i * STEP;
      effects.later(start, () => {
        effects.rings.mark('crater', at, { radius: 0.85, span: END - start, ground: GROUND });
        effects.pieces.show('grave', at, { size: GRAVE * between(0.92, 1.08), span: END - start - i * 0.03, rise: 0.12, fall: 0.15, turn: spread(0.25), from: at.clone().setY(-1) });
        effects.dust(at, 0.7, 3, SOIL);
      });
      effects.later(start + 0.22, () => flame(effects, at.clone().add(new THREE.Vector3(0, 0.1, 0.45)), 7));
      effects.later(start + 0.2, () => effects.pieces.show('palm', at.clone().add(new THREE.Vector3(0.1, 0, 0.6)), { size: 0.7, span: WAKE - 0.05, rise: 0.4, fall: 0.35, sway: 0.15, turn: spread(0.6) }));
      rise(effects, footOf(at), footOf(place(goal[0], goal[1])), start + WAKE);
      effects.several(3, (share) => effects.later(start + 0.2 + share * 1.2, () => mist(effects, at.clone().add(around(between(0, FULL_TURN), 0.4, 0)), 0.6, 0.9)));
    });
  },
};
