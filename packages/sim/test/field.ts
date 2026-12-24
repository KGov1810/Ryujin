import { createBattle, dragonIds, forestEdge, fromOffset, sameRank, step } from '../src/index.ts';
import type { Battle, BattleEvent, Command, DragonId, Enemy, EnemyKind, Hex, Level } from '../src/index.ts';

export const COLUMNS = 14;
export const row = Array.from({ length: COLUMNS }, (_, column) => fromOffset(column, 2));
export const beside = (column: number): Hex => fromOffset(column, 1);
export const HARDY = 4000;

export function road(groups: [EnemyKind, number, number?][], health = HARDY): Level {
  return { ...forestEdge, columns: COLUMNS, rows: 5, path: row, obstacles: [], startEnergy: 400, waves: [{ delay: 1, health, groups: groups.map(([enemy, count, every = 6]) => ({ enemy, count, every })) }] };
}

export function fusedField(fusions: number, ...groups: [EnemyKind, number, number?][]): Battle {
  return createBattle(road(groups), 3, sameRank(dragonIds, 1), sameRank(dragonIds, fusions));
}

export const field = (...groups: [EnemyKind, number, number?][]): Battle => fusedField(0, ...groups);

export function wait(battle: Battle, ticks: number, ...commands: Command[]): BattleEvent[] {
  const events = [...step(battle, commands)];
  for (let i = 1; i < ticks; i++) events.push(...step(battle, []));
  return events;
}

export function advanceTo(battle: Battle, progress: number): Enemy {
  while (!battle.enemies.some((enemy) => enemy.progress >= progress)) step(battle, []);
  return battle.enemies[0]!;
}

export const put = (dragon: DragonId, hex: Hex): Command => ({ type: 'place', dragon, hex });
export const unleash = (dragon: DragonId): Command => ({ type: 'power', dragon });
export const lostBy = (enemy: Enemy): number => enemy.maxHealth - enemy.health;
