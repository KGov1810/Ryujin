import type { Battle, Enemy, PlacedDragon } from './battle.ts';
import type { Haunting } from './dragons.ts';
import { enemies } from './enemies.ts';
import type { EnemyKind } from './enemies.ts';
import type { Fighter } from './fighters.ts';
import { definitionOf } from './fusions.ts';
import { squaredDistance, squaredReach, toPlane } from './hex.ts';
import type { Point } from './hex.ts';
import { rangeOf } from './reach.ts';
import { enemyPosition } from './routes.ts';
import type { Route } from './routes.ts';
import { livingEnemies } from './targets.ts';
import type { Candidate } from './targets.ts';
import { damageOf, hurt, throughArmor } from './wounds.ts';

const MEMORY = 10;

export interface Fallen {
  kind: EnemyKind;
  route: Route;
  progress: number;
}

export interface Ghost extends Fallen {
  id: number;
  dragon: Fighter;
  single: boolean;
  left: number;
  age: number;
  every: number;
  radius: number;
  damage: number;
}

function raise(battle: Battle, placed: PlacedDragon, fallen: Fallen, { ticks, every, radius, damage }: Haunting, single: boolean): void {
  battle.grown += 1;
  battle.ghosts.push({ ...fallen, id: battle.grown, dragon: placed.id, single, left: ticks, age: 0, every, radius, damage: damageOf(battle, placed, damage) });
}

export function raiseFallen(battle: Battle, placed: PlacedDragon, ticks: number, haunting: Haunting, prolongs = false): void {
  if (prolongs) for (const ghost of battle.ghosts) if (!ghost.single && ghost.dragon === placed.id) ghost.left += ticks;
  for (const fallen of battle.fallen) raise(battle, placed, fallen, { ...haunting, ticks }, false);
  battle.fallen = [];
}

export function bury(battle: Battle, enemy: Enemy, at: Point): void {
  const { heavy, steady } = enemies[enemy.kind];
  if (heavy || steady || !battle.haunted) return;
  const fallen: Fallen = { kind: enemy.kind, route: enemy.route, progress: enemy.progress };
  const isBusy = (dragon: Fighter): boolean => battle.ghosts.some((ghost) => ghost.single && ghost.dragon === dragon);
  const placed = battle.dragons.find(({ id, hex, held }) => definitionOf(battle, id).haunting && held === 0 && !isBusy(id) && squaredDistance(toPlane(hex), at) <= squaredReach(rangeOf(battle, id, hex)));
  if (placed) {
    raise(battle, placed, fallen, definitionOf(battle, placed.id).haunting!, true);
    return;
  }
  battle.fallen = [...battle.fallen, fallen].slice(-MEMORY);
}

export function tendGhosts(battle: Battle): void {
  if (battle.ghosts.length === 0) return;
  let candidates: Candidate[] | undefined;
  for (const ghost of battle.ghosts) {
    const { every, radius } = ghost;
    ghost.left -= 1;
    ghost.age += 1;
    ghost.progress = Math.max(0, ghost.progress - enemies[ghost.kind].speed);
    if (ghost.age % every !== 0) continue;
    candidates ??= livingEnemies(battle);
    const at = enemyPosition(battle.level, ghost.progress, ghost.route);
    for (const candidate of candidates) {
      if (squaredDistance(at, candidate.at) <= radius * radius) hurt(battle, ghost.dragon, candidate.enemy, throughArmor(battle, ghost.dragon, candidate.enemy, ghost.damage));
    }
  }
  battle.ghosts = battle.ghosts.filter(({ left, progress }) => left > 0 && progress > 0);
}
