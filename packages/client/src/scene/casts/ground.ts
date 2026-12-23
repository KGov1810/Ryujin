import * as THREE from 'three';
import type { CrystalElement } from '../crystals.ts';
import { tints } from '../effects.ts';
import type { Effects, Liquid } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import type { Road } from './spell.ts';

export interface Circle {
  count: number;
  away: number;
  height: number;
  width: number;
  lean: number;
  span: number;
}

export const footOf = (at: THREE.Vector3): THREE.Vector3 => at.clone().setY(0);

export function raise(effects: Effects, element: CrystalElement, center: THREE.Vector3, { count, away, height, width, lean, span }: Circle): void {
  const start = Math.random();
  for (let i = 0; i < count; i++) {
    const angle = ((i + start + spread(0.15)) / count) * FULL_TURN;
    const tall = height * between(0.85, 1.15);
    const foot = center.clone().add(around(angle, away, -tall * 0.25));
    effects.crystals.sprout(element, foot, foot.clone().add(around(angle, tall * lean, tall * 1.25)), width, span);
  }
}

export const CALL = 0.1;
export const TRAIL_ARRIVAL = 1.5;
export const within = (center: THREE.Vector3, radius: number, rise: number): THREE.Vector3 => center.clone().add(around(between(0, FULL_TURN), radius * Math.sqrt(Math.random()), rise));
export const sideOf = (from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3 => new THREE.Vector3(from.z - to.z, 0, to.x - from.x).normalize();

export function toss(effects: Effects, color: string, size: number, from: THREE.Vector3, to: THREE.Vector3, flight: number): void {
  const gravity = 40;
  const velocity = to.clone().sub(from).divideScalar(flight);
  velocity.y += (gravity * flight) / 2;
  effects.sparks.emit({ look: 'drop', at: from, velocity, color, size, span: flight, gravity });
}

export function splash(effects: Effects, liquid: Liquid, at: THREE.Vector3, count: number, pace: number): void {
  effects.several(count, (share) => effects.sparks.emit({ look: 'drop', at, velocity: around(share * FULL_TURN, pace * between(0.7, 1.2), between(1.6, 3)), color: pick(tints[liquid].drops), size: between(0.09, 0.15), span: 0.45, gravity: 9 }));
}

export const MANY = 14;
export const SIGHT = new THREE.Vector3(0, 0.88, 0.48);
export const QUARTER = FULL_TURN / 4;

export function splinter(effects: Effects, at: THREE.Vector3, count: number, colors: readonly string[], size: number): void {
  effects.several(count, () => effects.sparks.emit({ look: 'shard', at, velocity: new THREE.Vector3(spread(2.4), between(1, 2.8), spread(2.4)), color: pick(colors), size, span: 0.4, gravity: 6 }));
}

export const CHEST = 0.5;
export const BULGE = 0.25;
export const above = (at: THREE.Vector3, height: number): THREE.Vector3 => at.clone().setY(at.y + height);

export function cut(effects: Effects, element: 'moon' | 'shadow', at: THREE.Vector3, radius: number, turn: number, width: number, span: number): void {
  effects.ribbons.blade(element, at.clone().sub(around(turn, radius * BULGE, 0)), { radius, tilt: 0, turn }, width, span);
}

export function glint(effects: Effects, count: number, colors: readonly string[], at: THREE.Vector3, pace: number, size: number): void {
  effects.several(count, () => effects.sparks.emit({ look: 'shard', at, velocity: new THREE.Vector3(spread(pace), between(0.8, 2.2), spread(pace)), color: pick(colors), size, span: 0.42, gravity: 3 }));
}

const NEIGHBOUR = 1.9;
const gap = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

export function roadPath(road: Road, from: THREE.Vector3, reach: number): THREE.Vector3[][] {
  type Cell = Road[number];
  const follows = (cell: Cell, next: Cell | undefined): boolean => next !== undefined && Math.round(cell.order - next.order) === 1 && gap(cell.at, next.at) < NEIGHBOUR;
  const nexts = new Map(road.map((cell, i) => [cell, [road[i + 1], road[i - 1], ...road].find((next) => follows(cell, next))]));
  const near = road.filter(({ at }) => gap(at, from) <= reach);
  const followed = new Set(near.map((cell) => nexts.get(cell)));
  const walked = new Set<Cell>();
  return near.filter((cell) => !followed.has(cell)).sort((a, b) => b.order - a.order).map((start) => {
    const run: THREE.Vector3[] = [];
    for (let cell: Cell | undefined = start; cell && gap(cell.at, from) <= reach; cell = nexts.get(cell)) {
      run.push(cell.at.clone());
      if (walked.has(cell)) break;
      walked.add(cell);
    }
    return run;
  });
}
