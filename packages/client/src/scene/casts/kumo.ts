import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { isCalm } from '../motion.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf, lying, roadPath } from './ground.ts';
import type { Road, Spell } from './spell.ts';

const SILK = ['#f4f2fb', '#dcd8ea', '#c3bed8'];
const DRAWN = 3.5;

export type Spot = readonly [along: number, across: number];

export const FLIGHT = 0.4;
export const STEP = 0.26;
export const SEAM = [[0.06, 1.2], [-0.05, -1.34]] as const satisfies readonly Spot[];
const CROSSING = 0.1;
const START = 0.05;
const MOUTH = new THREE.Vector3(0, 1.15, 1.5);
const SLANT = 0.07;

const HIT = 0.2;
const CHEST = 0.55;
const FEET = 0.4;
const LEAN = 0.45;
const BACK = 0.24;
const AIRBORNE = 1;
const AFLOAT = new THREE.Vector3(0, 0.1, -0.3);
const WRAPS = [[0.6, 0.085, 0.4, 9.2], [0.3, 0.075, 2.6, 8.6], [0.88, 0.075, 4.4, 8.6], [0.45, 0.07, 1.4, 8], [1, 0.055, 5.5, 7.4], [0.72, 0.065, 3.4, 7]] as const;
const SNUG = 0.31;
const BULK = 1.5;
const PACE = 0.025;
const HELD = 0.62;
const BREAK = HIT + HELD * 0.8;

export const slantOf = ({ x, z }: THREE.Vector3): number => SLANT * Math.sin(x * 5.1 + z * 3.7) + (Math.sin(x * 2.3 - z * 4.9) > 0 ? Math.PI : 0);

export const spotOn = (at: THREE.Vector3, heading: number, [along, across]: Spot): THREE.Vector3 => at.clone().add(new THREE.Vector3(along * Math.cos(heading) - across * Math.sin(heading), 0, along * Math.sin(heading) + across * Math.cos(heading)));

function scraps(effects: Effects, at: THREE.Vector3, count: number, pace: number, size: number): void {
  effects.several(count, (share) => effects.sparks.emit({ look: 'petal', at, velocity: around(share * FULL_TURN + spread(0.5), pace * between(0.4, 1.1), between(0.8, 2)), color: pick(SILK), size: size * between(0.7, 1.2), span: between(0.35, 0.55), gravity: 6 }));
}

export function closeWeb(effects: Effects, at: THREE.Vector3): void {
  const foot = above(footOf(at), 0.15);
  scraps(effects, foot, 14, 2.2, 0.12);
}

export function spin(effects: Effects, lips: THREE.Vector3, cell: THREE.Vector3): void {
  effects.ribbons.cut('cobweb', lips, cell, 0.09, 0.3, (FLIGHT - CROSSING) * DRAWN);
  effects.later(FLIGHT, () => scraps(effects, above(cell, 0.1), 6, 1.6, 0.1));
}

function headings(road: Road, center: THREE.Vector3): (at: THREE.Vector3) => number {
  const cells = roadPath(road, center, Infinity).flatMap((run) => run.map((at, i) => {
    const [before, after] = [run[i - 1] ?? at, run[i + 1] ?? at];
    return { at, way: Math.atan2(after.z - before.z, after.x - before.x) };
  }));
  return (at) => cells.reduce((best, cell) => (cell.at.distanceToSquared(at) < best.at.distanceToSquared(at) ? cell : best), cells[0] ?? { at, way: 0 }).way;
}

export const kumo: Spell = {
  attack: (effects, { from, points: [target], walks: [walk = () => target.clone()], girth = 1 }) => {
    const pace = walk(HIT + HELD).sub(walk(HIT)).setY(0).divideScalar(HELD);
    const shift = target.y > AIRBORNE ? AFLOAT : pace.clone().normalize().multiplyScalar(-BACK);
    const heartAt = (seconds: number): THREE.Vector3 => walk(HIT).addScaledVector(pace, seconds - HIT).setY(target.y - FEET).add(shift);
    effects.ribbons.cut('cobweb', from, above(heartAt(HIT), CHEST * girth), 0.085, 0.16, HIT * DRAWN);
    WRAPS.forEach(([height, width, turn, arc], i) => effects.later(HIT + i * PACE, () => {
      const at = heartAt(HIT + i * PACE).add(new THREE.Vector3(0, height * Math.cos(LEAN), -height * Math.sin(LEAN)).multiplyScalar(girth));
      effects.ribbons.wrap(at, pace, SNUG * girth * (girth > 1 ? BULK : 1), width * girth, turn, arc, HELD + i * PACE);
    }));
    effects.later(HIT, () => scraps(effects, above(heartAt(HIT), CHEST * girth), 9, 1.6, 0.08));
    effects.later(BREAK, () => scraps(effects, above(heartAt(BREAK), CHEST * girth), 16, 1.5, 0.1));
  },
  power: (effects, { center, points, road }) => {
    if (isCalm() || points.length === 0) return;
    const wayAt = headings(road, center);
    const toward = footOf(points[0]!).sub(footOf(center)).normalize();
    let last = center.clone().addScaledVector(toward, MOUTH.z).setY(center.y + MOUTH.y);
    let left = START;
    points.forEach((point, i) => {
      const heading = wayAt(point) + slantOf(point);
      const ends = SEAM.map((spot) => lying(effects, spotOn(point, heading, spot), 0.12));
      const [near, far] = ends.sort((a, b) => a.distanceTo(last) - b.distanceTo(last)) as [THREE.Vector3, THREE.Vector3];
      const landing = i * STEP + FLIGHT - CROSSING;
      const [from, start] = [last, left];
      effects.later(start, () => effects.ribbons.cut('cobweb', from, near, 0.11, i % 2 ? 0.25 : -0.25, (landing - start) * DRAWN));
      effects.later(landing, () => {
        scraps(effects, near, 5, 1.2, 0.11);
        effects.ribbons.cut('cobweb', near, far, 0.11, 0.06, CROSSING * DRAWN);
      });
      effects.later(landing + CROSSING, () => scraps(effects, far, 5, 1.2, 0.11));
      last = far;
      left = landing + CROSSING;
    });
  },
};
