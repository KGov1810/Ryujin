import { createBattle, enemyPosition, forestEdge, sameRank, step, TICKS_PER_SECOND } from '@ryujin/sim';
import type { Battle, EnemyKind } from '@ryujin/sim';
import { expect, it } from 'vitest';
import { toWorld } from '../src/scene/units.ts';
import { walkOf } from '../src/scene/walk.ts';

function meet(kind: EnemyKind): Battle {
  const battle = createBattle(forestEdge, 1, sameRank(['okibi'], 1));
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

it('waits for an enemy who cannot move, or who is gone', () => {
  const battle = meet('soldier');
  const enemy = battle.enemies[0]!;
  const at = toWorld(enemyPosition(battle.level, enemy.progress, enemy.route), 0.4);
  enemy.stunTicks = 20;
  expect(walkOf(battle, enemy.id, at, 1)(1)).toEqual(at);
  expect(walkOf(battle, 9999, at, 1)(1)).toEqual(at);
});
