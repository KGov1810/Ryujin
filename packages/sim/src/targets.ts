import type { Enemy } from './battle.ts';
import type { DragonDefinition } from './dragons.ts';
import { enemies } from './enemies.ts';
import { squaredDistance, squaredReach } from './hex.ts';
import type { Point } from './hex.ts';

export interface Candidate {
  enemy: Enemy;
  at: Point;
  remaining: number;
}

export function isWalking({ enemy }: Candidate): boolean {
  return !enemies[enemy.kind].flies;
}

function insideCone(origin: Point, aim: Point, point: Point): boolean {
  const ax = aim.x - origin.x;
  const az = aim.z - origin.z;
  const px = point.x - origin.x;
  const pz = point.z - origin.z;
  const dot = ax * px + az * pz;
  return dot > 0 && 4 * dot * dot >= 3 * (ax * ax + az * az) * (px * px + pz * pz);
}

function insideLine(origin: Point, aim: Point, point: Point, width: number): boolean {
  const ax = aim.x - origin.x;
  const az = aim.z - origin.z;
  const px = point.x - origin.x;
  const pz = point.z - origin.z;
  const cross = Math.trunc((ax * pz - az * px) / 1000);
  return ax * px + az * pz >= 0 && cross * cross <= Math.trunc((ax * ax + az * az) / 1000) * Math.trunc((width * width) / 1000);
}

function nearest(point: Point, candidates: Candidate[]): Candidate | undefined {
  return candidates.reduce<Candidate | undefined>((best, c) => (!best || squaredDistance(point, c.at) < squaredDistance(point, best.at) ? c : best), undefined);
}

export function selectTargets(dragon: DragonDefinition, range: number, origin: Point, candidates: Candidate[]): Candidate[] {
  const reach = squaredReach(range);
  const inRange = candidates.filter((c) => c.enemy.health > 0 && squaredDistance(origin, c.at) <= reach && (!dragon.grounded || isWalking(c)));
  const first = inRange.reduce<Candidate | undefined>((best, c) => (!best || c.remaining < best.remaining ? c : best), undefined);
  if (!first) return [];
  const others = (from: Candidate[], isHit: (candidate: Candidate) => boolean): Candidate[] => [first, ...from.filter((c) => c !== first && c.enemy.health > 0 && isHit(c))];
  if (dragon.around) return others(inRange, () => true);
  if (dragon.cone) return others(inRange, ({ at }) => insideCone(origin, first.at, at));
  if (dragon.line !== undefined) return others(inRange, ({ at }) => insideLine(origin, first.at, at, dragon.line!));
  if (dragon.splash !== undefined) return others(candidates, ({ at }) => squaredDistance(first.at, at) <= dragon.splash! * dragon.splash!);
  if (dragon.bounce) {
    const jump = squaredReach(dragon.bounce);
    const second = nearest(first.at, candidates.filter((c) => c !== first && c.enemy.health > 0 && squaredDistance(first.at, c.at) <= jump));
    return second ? [first, second] : [first];
  }
  return [first];
}
