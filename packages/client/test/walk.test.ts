import { createBattle, enemyPosition, forestEdge, sameRank, step, TICKS_PER_SECOND } from '@ryujin/sim';
import type { Battle, EnemyKind } from '@ryujin/sim';
import { expect, it } from 'vitest';
import { toWorld } from '../src/scene/units.ts';
import { walkOf } from '../src/scene/walk.ts';

function meet(kind: EnemyKind, level = forestEdge): Battle {
  const battle = createBattle(level, 1, sameRank(['okibi'], 1));
  for (const spawn of battle.spawns) Object.assign(spawn, { kind, route: kind === 'glider' ? 'air' : 'path' });
  while ((battle.enemies[0]?.progress ?? 0) < 3000) step(battle, []);
  return battle;
}

it.each([['soldier', 1], ['soldier', 2], ['runner', 1], ['runner', 2], ['glider', 2], ['colossus', 1]] as const)('knows where a %s will be at speed ×%i', (kind, speed) => {
  const battle = meet(kind);
  const { id, progress, route } = battle.enemies[0]!;
  const walk = walkOf(battle, id, toWorld(enemyPosition(battle.level, progress, route), 0.4), speed);
  for (const seconds of [0, 0.5, 1.5]) {
    const later = structuredClone({ ...battle, level: undefined }) as unknown as Battle;
    later.level = battle.level;
    for (let tick = 0; tick < seconds * speed * TICKS_PER_SECOND; tick++) step(later, []);
    const enemy = later.enemies.find((other) => other.id === id)!;
    expect(walk(seconds).distanceTo(toWorld(enemyPosition(later.level, enemy.progress, enemy.route), 0.4))).toBeLessThan(0.05);
  }
});

it.each([['soldier', 1], ['runner', 2]] as const)('knows that a %s walks slowly in the mud', (kind, speed) => {
  const battle = meet(kind, { ...forestEdge, mud: forestEdge.path.slice(2, 8) });
  const { id, progress, route } = battle.enemies[0]!;
  const walk = walkOf(battle, id, toWorld(enemyPosition(battle.level, progress, route), 0.4), speed);
  for (let tick = 0; tick < 1.5 * speed * TICKS_PER_SECOND; tick++) step(battle, []);
  const enemy = battle.enemies.find((other) => other.id === id)!;
  expect(enemy.progress - progress).toBeLessThan(2500);
  expect(walk(1.5).distanceTo(toWorld(enemyPosition(battle.level, enemy.progress, enemy.route), 0.4))).toBeLessThan(0.05);
});

it.each([0, 20])('starts from where a pushed enemy is now, with %i ticks of stun', (stunTicks) => {
  const battle = meet('soldier');
  const enemy = battle.enemies[0]!;
  const before = toWorld(enemyPosition(battle.level, enemy.progress, enemy.route), 0.4);
  Object.assign(enemy, { stunTicks, progress: enemy.progress - 2000 });
  expect(walkOf(battle, enemy.id, before, 1)(0)).toEqual(toWorld(enemyPosition(battle.level, enemy.progress, enemy.route), 0.4));
});

it('waits for an enemy who cannot move, or who is gone', () => {
  const battle = meet('soldier');
  const enemy = battle.enemies[0]!;
  const at = toWorld(enemyPosition(battle.level, enemy.progress, enemy.route), 0.4);
  enemy.stunTicks = 20;
  expect(walkOf(battle, enemy.id, at, 1)(1)).toEqual(at);
  expect(walkOf(battle, enemy.id, at, 2)(1)).not.toEqual(at);
  expect(walkOf(battle, enemy.id, at, 2)(1)).toEqual(walkOf({ ...battle, enemies: [{ ...enemy, stunTicks: 0 }] }, enemy.id, at, 2)(0.5));
  Object.assign(enemy, { stunTicks: 0, barred: 20 });
  expect(walkOf(battle, enemy.id, at, 1)(1)).toEqual(at);
  expect(walkOf(battle, 9999, at, 1)(1)).toEqual(at);
});
