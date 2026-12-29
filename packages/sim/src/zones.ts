import type { Battle, PlacedDragon } from './battle.ts';
import type { Growth, PowerDefinition } from './dragons.ts';
import type { Fighter } from './fighters.ts';
import { squaredDistance, squaredReach, toPlane } from './hex.ts';
import type { Point } from './hex.ts';
import { castRangeOf } from './reach.ts';
import { roadCells } from './routes.ts';
import { isWalking, livingEnemies } from './targets.ts';
import type { Candidate } from './targets.ts';
import { damageOf, hurt, throughArmor } from './wounds.ts';

export interface Zone {
  id: number;
  kind: 'thorns' | 'lava' | 'wall';
  dragon: Fighter;
  at: Point;
  radius: number;
  left: number;
  age: number;
  every: number;
  damage: number;
}

function zoneOf(battle: Battle, { id }: PlacedDragon, at: Point): Zone {
  battle.grown += 1;
  return { id: battle.grown, kind: 'thorns', dragon: id, at, radius: 0, left: 0, age: 0, every: 1, damage: 0 };
}

export function grow(battle: Battle, placed: PlacedDragon, at: Point, { kind = 'thorns', radius, ticks, every, damage }: Growth): void {
  battle.zones.push({ ...zoneOf(battle, placed, at), kind, radius, left: ticks, every, damage: damageOf(battle, placed, damage) });
}

export function coverRoad(battle: Battle, placed: PlacedDragon, power: PowerDefinition): void {
  const { cells, inReach, growth } = power.thorns!;
  const reach = inReach ? squaredReach(castRangeOf(battle.level, power, placed.hex)) : Infinity;
  for (const cell of nearestRoad(battle, placed, cells, reach)) grow(battle, placed, cell, growth);
}

export function raiseWall(battle: Battle, placed: PlacedDragon, power: PowerDefinition): void {
  const reach = squaredReach(castRangeOf(battle.level, power, placed.hex));
  battle.zones.push({ ...zoneOf(battle, placed, toPlane(placed.hex)), kind: 'wall', radius: Math.trunc(Math.sqrt(reach)), left: power.wall! });
}

function nearestRoad(battle: Battle, { hex }: PlacedDragon, count: number, reach = Infinity): Point[] {
  const origin = toPlane(hex);
  return roadCells(battle.level)
    .map(toPlane)
    .map((at, order) => ({ at, order, distance: squaredDistance(origin, at) }))
    .filter(({ distance }) => distance <= reach)
    .sort((a, b) => a.distance - b.distance || a.order - b.order)
    .slice(0, count)
    .map(({ at }) => at);
}

export function isInside(zone: Zone, at: Point): boolean {
  return squaredDistance(zone.at, at) <= zone.radius * zone.radius;
}

export function tendZones(battle: Battle): void {
  if (battle.zones.length === 0) return;
  let candidates: Candidate[] | undefined;
  for (const zone of battle.zones) {
    zone.left -= 1;
    zone.age += 1;
    if (zone.kind === 'wall' || zone.age % zone.every !== 0) continue;
    candidates ??= livingEnemies(battle).filter(isWalking);
    for (const { enemy, at } of candidates) {
      if (isInside(zone, at)) hurt(battle, zone.dragon, enemy, throughArmor(battle, zone.dragon, enemy, zone.damage));
    }
  }
  battle.zones = battle.zones.filter(({ left }) => left > 0);
}
