import type { Battle, Enemy } from './battle.ts';
import type { DragonDefinition } from './dragons.ts';
import { enemies } from './enemies.ts';
import { squaredDistance, squaredReach } from './hex.ts';
import type { Point } from './hex.ts';
import { enemyPosition, routeLengths } from './routes.ts';

export interface Candidate {
  enemy: Enemy;
  at: Point;
  remaining: number;
}

export function isDiving({ kind, born, markTicks = 0 }: Pick<Enemy, 'kind' | 'born'> & Partial<Pick<Enemy, 'markTicks'>>, tick: number): boolean {
  const { dive } = enemies[kind];
  return dive !== undefined && markTicks === 0 && (tick - born) % dive.every >= dive.every - dive.ticks;
}

export function livingEnemies(battle: Battle, isSeeingUnderWater = false): Candidate[] {
  const routes = routeLengths(battle.level);
  const candidates: Candidate[] = [];
  for (const enemy of battle.enemies) {
    if (enemy.health <= 0 || (!isSeeingUnderWater && isDiving(enemy, battle.tick))) continue;
    candidates.push({ enemy, at: enemyPosition(battle.level, enemy.progress, enemy.route), remaining: routes[enemy.route].length - enemy.progress });
  }
  return candidates;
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

function nearest(point: Point, candidates: readonly Candidate[]): Candidate | undefined {
  return candidates.reduce<Candidate | undefined>((best, c) => (!best || squaredDistance(point, c.at) < squaredDistance(point, best.at) ? c : best), undefined);
}

export const byAdvance = (a: Candidate, b: Candidate): number => a.remaining - b.remaining || a.enemy.id - b.enemy.id;

export const byMight = (a: Candidate, b: Candidate): number => b.enemy.health - a.enemy.health || byAdvance(a, b);

const isMightier = (a: Candidate, b: Candidate): boolean => byMight(a, b) < 0;

export function densestGroup(centers: readonly Candidate[], candidates: readonly Candidate[], radius: number): Candidate[] {
  let best: Candidate[] = [];
  for (const center of [...centers].sort(byAdvance)) {
    const group = candidates.filter(({ at }) => squaredDistance(center.at, at) <= radius * radius);
    if (group.length > best.length) best = group;
  }
  return best.sort(byAdvance);
}

function chain(first: Candidate, candidates: readonly Candidate[], bounce: number, jumps: number): Candidate[] {
  const hit = [first];
  const jump = squaredReach(bounce);
  while (hit.length <= jumps) {
    const from = hit[hit.length - 1]!;
    const next = nearest(from.at, candidates.filter((c) => !hit.includes(c) && c.enemy.health > 0 && squaredDistance(from.at, c.at) <= jump));
    if (!next) break;
    hit.push(next);
  }
  return hit;
}

export function selectTargets(dragon: Pick<DragonDefinition, 'grounded' | 'aloft' | 'around' | 'cone' | 'line' | 'splash' | 'bounce' | 'jumps' | 'heads' | 'barrage' | 'mightiest'>, range: number, origin: Point, candidates: Candidate[]): Candidate[] {
  const reach = squaredReach(range);
  const inRange = candidates.filter((c) => c.enemy.health > 0 && squaredDistance(origin, c.at) <= reach && (!dragon.grounded || isWalking(c)));
  const flying = dragon.aloft ? inRange.filter((c) => !isWalking(c)) : [];
  const isBetter = dragon.mightiest ? isMightier : (c: Candidate, best: Candidate): boolean => c.remaining < best.remaining;
  const first = (flying.length > 0 ? flying : inRange).reduce<Candidate | undefined>((best, c) => (!best || isBetter(c, best) ? c : best), undefined);
  if (!first) return [];
  const others = (from: Candidate[], isHit: (candidate: Candidate) => boolean): Candidate[] => [first, ...from.filter((c) => c !== first && c.enemy.health > 0 && isHit(c))];
  if (dragon.around) return others(inRange, () => true);
  if (dragon.cone) return others(inRange, ({ at }) => insideCone(origin, first.at, at));
  if (dragon.line !== undefined) return others(inRange, ({ at }) => insideLine(origin, first.at, at, dragon.line!));
  if (dragon.splash !== undefined) return others(candidates, ({ at }) => squaredDistance(first.at, at) <= dragon.splash! * dragon.splash!);
  if (dragon.bounce) return chain(first, candidates, dragon.bounce, dragon.jumps ?? 1);
  if (dragon.heads) return inRange.sort(byAdvance).slice(0, dragon.heads);
  if (dragon.barrage) {
    const group = densestGroup(inRange, candidates.filter(({ enemy }) => enemy.health > 0), dragon.barrage.radius);
    return Array.from({ length: dragon.barrage.strikes }, (_, i) => group[i % group.length]!);
  }
  return [first];
}
