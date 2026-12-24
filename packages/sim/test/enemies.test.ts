import { describe, expect, it } from 'vitest';
import { createBattle, dragons, enemies, forestEdge, fromOffset, HEALTH_UNIT, step } from '../src/index.ts';
import type { Battle, DragonId, EnemyKind, Level, WaveGroup } from '../src/index.ts';

const group = (enemy: EnemyKind, count = 1): WaveGroup => ({ enemy, count, every: 1 });
const level = (groups: WaveGroup[], health = 1000): Level => ({ ...forestEdge, startEnergy: 99, waves: [{ delay: 1, health, groups }] });

function damageOfFirstHit(enemy: EnemyKind, dragon: DragonId): number {
  const battle = createBattle({ ...level([group(enemy)]), path: [fromOffset(3, 2), fromOffset(4, 2), fromOffset(5, 2)] }, 1);
  step(battle, [{ type: 'place', dragon, hex: fromOffset(3, 3) }]);
  while (battle.enemies.every((e) => e.health === e.maxHealth)) step(battle, []);
  return battle.enemies[0]!.maxHealth - battle.enemies[0]!.health;
}

function wounded(groups: WaveGroup[]): Battle {
  const battle = createBattle(level(groups), 1);
  while (battle.spawned < battle.spawns.length) step(battle, []);
  for (const enemy of battle.enemies) enemy.health = Math.trunc(enemy.maxHealth / 2);
  return battle;
}

describe('shield bearers', () => {
  it('take half of the damage', () => {
    expect(damageOfFirstHit('soldier', 'hibana')).toBe(dragons.hibana.damage * HEALTH_UNIT);
    expect(damageOfFirstHit('bearer', 'hibana')).toBe((dragons.hibana.damage * HEALTH_UNIT) / 2);
  });

  it('burn like the others', () => {
    const battle = wounded([group('bearer')]);
    const [bearer] = battle.enemies;
    Object.assign(bearer!, { burnTicks: 10, burnDamage: 100, burnedBy: 'okibi' });
    const before = bearer!.health;
    for (let i = 0; i < 10; i++) step(battle, []);
    expect(before - bearer!.health).toBe(1000);
  });
});

describe('healers', () => {
  it('heal the enemies around them but not themselves', () => {
    const battle = wounded([group('healer'), group('soldier')]);
    const healths = () => Object.fromEntries(battle.enemies.map((e) => [e.kind, e.health]));
    const before = healths();
    for (let i = 0; i < enemies.healer.heal!.every; i++) step(battle, []);
    const soldier = battle.enemies.find((e) => e.kind === 'soldier')!;
    expect(healths()['soldier']! - before['soldier']!).toBe((soldier.maxHealth * enemies.healer.heal!.percent) / 100);
    expect(healths()['healer']).toBe(before['healer']);
  });

  it('never heal above full health', () => {
    const battle = wounded([group('healer'), group('soldier')]);
    const soldier = battle.enemies.find((e) => e.kind === 'soldier')!;
    soldier.health = soldier.maxHealth - 1;
    for (let i = 0; i < 80; i++) step(battle, []);
    expect(soldier.health).toBe(soldier.maxHealth);
  });

  it('do not reach the far ones', () => {
    const battle = wounded([group('healer'), group('soldier')]);
    const soldier = battle.enemies.find((e) => e.kind === 'soldier')!;
    soldier.progress = 8000;
    const before = soldier.health;
    for (let i = 0; i < enemies.healer.heal!.every; i++) step(battle, []);
    expect(soldier.health).toBe(before);
  });
});

describe('colossi', () => {
  it('cost five lives when they get through', () => {
    const battle = createBattle(level([group('colossus')]), 1);
    while (battle.stats.leaks.colossus === 0) step(battle, []);
    expect(battle.lives).toBe(forestEdge.lives - 5);
  });

  it('are slower and much tougher than soldiers', () => {
    expect(enemies.colossus.speed).toBeLessThan(enemies.soldier.speed);
    expect(enemies.colossus.health).toBe(6 * enemies.soldier.health);
  });
});
