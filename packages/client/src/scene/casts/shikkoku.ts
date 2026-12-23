import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { CHEST, MANY, QUARTER, above, cut, footOf } from './ground.ts';
import type { Cast, Spell } from './spell.ts';

const INK = '#0d0a10';
const RED = '#e0203c';
const SHREDS = [INK, INK, INK, RED];
const HAZE = '#2a1826';

const CLAW_GAP = 0.6;
const CLAW_WAIT = 0.07;
const CLAW_SPAN = 0.72;

const SEATS = [0, 1.4, -1.4];
const BEHIND = -1;
const REAPER = 3.3;
const HALF_WIDTH = 1.6;
const REAPER_END = 1.9;
const SCYTHE = 2.9;
const GRIP = new THREE.Vector3(0, 1, 0.4);
const AIM = 0.6;
const RAISED = 0.18;
const REAP = 0.48;
const SWING = 0.2;
const FRAME = 0.04;
const FIRST = -1.8;
const SWEEP = 3.4;
const STROKE = [0, 0.16, 0.33, 0.5, 0.67, 0.84, 1];
// the hairs of one brush: distance to its middle, width, start, how long it lasts after the first one
const HAIRS = [[-0.24, 0.32, 0.05, 0.16], [0, 0.42, 0, 0.3], [0.25, 0.3, 0.1, 0]] as const;

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

function claws(effects: Effects, center: THREE.Vector3, target: THREE.Vector3): void {
  const away = Math.atan2(target.z - center.z, target.x - center.x);
  const place = (ahead: number, side: number): THREE.Vector3 => footOf(target).add(around(away, ahead, 0)).add(around(away - QUARTER, side, 0));
  [0, 1, 2].forEach((claw) => effects.later(claw * CLAW_WAIT, () => {
    const shift = (claw - 1) * CLAW_GAP;
    const path = [place(-0.95, shift - 0.2), place(-0.25, shift * 1.05 + 0.12), place(0.5, shift * 1.15 + 0.12), place(1.55, shift * 1.3 - 0.35)];
    effects.streams.run('ink', path, { width: 0.44, tip: 0.3, span: CLAW_SPAN + claw * 0.09, grow: 0.09, fade: 0.32, ragged: 0.2, height: 0.12 });
    effects.debris('obsidian', path[2]!, 4, 1.4, 0.055);
    effects.several(3, () => effects.sparks.emit({ look: 'petal', at: path[2]!.clone().setY(0.3), velocity: new THREE.Vector3(spread(1.6), between(0.8, 2), spread(1.6)), color: RED, size: between(0.07, 0.12), span: 0.5, gravity: 5 }));
    effects.later(0.45, () => effects.sparks.emit({ look: 'smoke', at: path[1]!.clone().setY(0.2), velocity: new THREE.Vector3(spread(0.3), 0.8, 0), color: HAZE, size: 0.35, span: 0.5 }));
  }));
}

/** The reaper stands behind the dragon, where it hides the least of the road. */
function seatOf({ center, road }: Cast): THREE.Vector3 {
  const hidden = (x: number): number => road.filter(({ at }) => Math.abs(at.x - center.x - x) < HALF_WIDTH && at.z < center.z + BEHIND && at.z > center.z + BEHIND - REAPER * 1.1).length;
  const [x] = SEATS.toSorted((a, b) => hidden(a) - hidden(b));
  return footOf(center).add(new THREE.Vector3(x, 0, BEHIND));
}

function aimOf({ road }: Cast, grip: THREE.Vector3): number {
  const nearest = road.map(({ at }) => at).sort((a, b) => flat(a, grip) - flat(b, grip))[0];
  if (!nearest || flat(nearest, grip) < 0.1) return 0;
  const angle = Math.atan2(nearest.x - grip.x, nearest.z - grip.z);
  return THREE.MathUtils.clamp(angle, -AIM, AIM);
}

function reap(effects: Effects, grip: THREE.Vector3, aim: number): void {
  const first = FIRST + aim;
  const hold = (start: number, end: number, turn: number, sway: number, rise = 0, fall = 0): void => effects.later(start, () => effects.pieces.show('scythe', grip, { size: SCYTHE, span: end - start, turn, sway, rise, fall }));
  hold(RAISED, REAP + FRAME, first + 0.35, -0.35, 0.4);
  hold(REAP, REAP + SWING + FRAME, first, SWEEP);
  hold(REAP + SWING, 1.6, first + SWEEP, 0.2, 0, 0.3);
  effects.later(REAP + SWING * 0.2, () => {
    for (const [shift, width, start, late] of HAIRS) {
      const path = STROKE.map((share) => {
        const along = start + (1 - start) * share;
        return footOf(grip).add(around(QUARTER - (first + 0.3 + (SWEEP - 0.4) * along), 3 + shift * (1 - along * 0.35) - 0.5 * Math.sin(Math.PI * along), 0));
      });
      effects.streams.run('ink', path, { width, tip: width * 0.6, span: 0.9 + late, grow: SWING * 0.9, fade: 0.4, ragged: 0.2 });
    }
  });
}

function fly(effects: Effects, from: THREE.Vector3, bearing: number, height: number): void {
  const span = between(1.1, 1.35);
  effects.pieces.show('crow', from.clone().add(around(bearing, between(2.6, 3.6), height)), { size: between(0.85, 1.15), span, from: from.clone().add(around(bearing, 0.2, 0.4)), turn: QUARTER - bearing, rise: 0.92, fall: 0.12, sway: 0.55 });
}

function harvest(effects: Effects, points: readonly THREE.Vector3[], grip: THREE.Vector3, aim: number): void {
  points.forEach((point, i) => {
    const isFull = points.length <= MANY;
    const turn = Math.atan2(point.x - grip.x, point.z - grip.z);
    effects.several(2, () => effects.sparks.emit({ look: 'dust', at: above(point, 0.5), velocity: new THREE.Vector3(spread(0.2), 0.25, 0), color: HAZE, size: between(0.5, 0.65), span: 0.9 }));
    effects.later(REAP + SWING * THREE.MathUtils.clamp((turn - aim - FIRST) / SWEEP, 0, 1), () => {
      if (isFull) cut(effects, 'shadow', above(point, CHEST), 0.85, -0.35, 0.1, 0.45);
      effects.several(isFull ? 7 : 4, () => effects.sparks.emit({ look: 'petal', at: above(point, between(0.2, 1)), velocity: new THREE.Vector3(spread(1.6), between(0.6, 1.8), spread(1)), color: pick(SHREDS), size: between(0.09, 0.17), span: between(0.6, 0.9), gravity: 1.5 }));
      for (let crow = 0; crow < (isFull ? 3 : 1); crow++) fly(effects, point, -(0.65 + crow * 0.75 + (i % 4) * 0.13), 1.6 + crow * 0.4);
    });
  });
}

export const shikkoku: Spell = {
  attack: (effects, { center, points: [target] }) => claws(effects, center, target),
  power: (effects, cast) => {
    const seat = seatOf(cast);
    const grip = seat.clone().add(GRIP);
    const aim = aimOf(cast, grip);
    effects.pieces.show('reaper', seat, { size: REAPER, span: REAPER_END, rise: 0.17, fall: 0.2, sway: 0.03 });
    effects.several(8, (share) => effects.sparks.emit({ look: 'dust', at: seat.clone().add(around(share * FULL_TURN, 1.1, 0.2)), velocity: around(share * FULL_TURN, 0.9, 0.5), color: HAZE, size: between(0.6, 0.9), span: 0.8 }));
    reap(effects, grip, aim);
    harvest(effects, cast.points, grip, aim);
    effects.later(REAPER_END - 0.4, () => effects.several(8, () => effects.sparks.emit({ look: 'smoke', at: seat.clone().add(new THREE.Vector3(spread(1.2), between(0.3, 1.8), 0)), velocity: new THREE.Vector3(spread(0.4), between(0.5, 1), 0), color: HAZE, size: between(0.4, 0.6), span: 0.6 })));
  },
};
