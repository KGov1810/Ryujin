import { describe, expect, it } from 'vitest';
import { challengeState, createBattle, enemies, enemyPosition, forestEdge, hexDistance, isStruck, LIGHTNING, paceOf, parseTerrain, squaredDistance, step, storm, toPlane } from '../src/index.ts';
import type { Battle, BattleEvent, Level } from '../src/index.ts';
import { advanceTo, beside, field, HARDY, lostBy, put, road, row, wait } from './field.ts';

describe('the lightning', () => {
  const rods = [2, 5, 8, 11].map(beside);
  const level: Level = { ...forestEdge, rods };

  it('strikes the rods one after the other, for eight seconds each', () => {
    rods.forEach((rod, turn) => {
      const struck = Array.from({ length: LIGHTNING.first + 2 * rods.length * LIGHTNING.every }, (_, tick) => isStruck(level, rod, tick));
      expect(struck.indexOf(true)).toBe(LIGHTNING.first + turn * LIGHTNING.every);
      const cycle = struck.slice(LIGHTNING.first + turn * LIGHTNING.every, LIGHTNING.first + (turn + rods.length) * LIGHTNING.every);
      expect(cycle.filter(Boolean)).toHaveLength(LIGHTNING.ticks);
      expect(cycle.slice(0, LIGHTNING.ticks)).not.toContain(false);
    });
    expect(isStruck(level, beside(3), LIGHTNING.first)).toBe(false);
    expect(isStruck(forestEdge, beside(2), LIGHTNING.first)).toBe(false);
  });

  it('makes the dragon on a struck cell twice as fast', () => {
    const battle = createBattle({ ...road([['colossus', 12, 30]]), rods }, 1);
    step(battle, [put('hibana', rods[0]!), put('okibi', beside(3))]);
    while (battle.tick < LIGHTNING.first) step(battle, []);
    expect(battle.dragons.map((placed) => paceOf(battle, placed))).toEqual([200, 100]);
    while (isStruck(battle.level, rods[0]!, battle.tick)) step(battle, []);
    expect(battle.dragons.map((placed) => paceOf(battle, placed))).toEqual([100, 100]);
  });

  it('gives twice as many attacks', () => {
    const shotsAt = (rod: boolean): number => {
      const battle = createBattle({ ...road([['colossus', 20, 30]]), ...(rod ? { rods: [beside(4), beside(12)] } : {}) }, 1);
      step(battle, [put('okibi', beside(4))]);
      while (battle.tick < LIGHTNING.first) step(battle, []);
      return wait(battle, LIGHTNING.every).filter(({ type }) => type === 'attack').length;
    };
    expect(shotsAt(true)).toBeGreaterThanOrEqual(1.6 * shotsAt(false));
  });
});

describe('balloons', () => {
  const { every, most } = enemies.balloon.drops!;

  it('fly straight on and drop four soldiers on the nearest cell of the road', () => {
    const battle = field(['balloon', 1]);
    const balloon = advanceTo(battle, 1);
    const drops: Extract<BattleEvent, { type: 'drop' }>[] = [];
    while (battle.enemies.includes(balloon)) {
      const dropped = step(battle, []).filter((event) => event.type === 'drop');
      for (const drop of dropped) {
        const soldier = battle.enemies.find(({ id }) => id === drop.enemy)!;
        expect(soldier).toMatchObject({ kind: 'soldier', route: 'path', health: enemies.soldier.health * HARDY });
        const landing = squaredDistance(drop.from, enemyPosition(battle.level, soldier.progress));
        expect(landing).toBe(Math.min(...row.map((hex) => squaredDistance(drop.from, toPlane(hex)))));
        expect((battle.tick - balloon.born) % every).toBe(0);
      }
      drops.push(...dropped);
    }
    expect(drops).toHaveLength(most);
    expect(new Set(drops.map(({ enemy }) => enemy)).size).toBe(most);
  });

  it('stop dropping soldiers once they are down', () => {
    const battle = field(['balloon', 1]);
    const balloon = advanceTo(battle, 1);
    wait(battle, every);
    expect(balloon.dropped).toBe(1);
    balloon.health = 0;
    expect(wait(battle, 2 * every).some(({ type }) => type === 'drop')).toBe(false);
  });

  it('keep the battle going until their soldiers are beaten', () => {
    const battle = field(['balloon', 1]);
    const balloon = advanceTo(battle, 1);
    wait(battle, every);
    balloon.health = 0;
    step(battle, []);
    expect(battle.status).toBe('running');
    for (const enemy of battle.enemies) enemy.health = 0;
    step(battle, []);
    expect(battle.status).toBe('won');
  });

  it('fail the challenge of the den as soon as one of them goes through', () => {
    const battle = field(['balloon', 1]);
    expect(challengeState(battle, 'cloudless')).toBe('open');
    while (battle.stats.leaks.balloon === 0) step(battle, []);
    expect(challengeState(battle, 'cloudless')).toBe('failed');
  });
});

describe('the commodore', () => {
  const crossing = (battle: Battle): number => {
    const boss = advanceTo(battle, 1);
    const start = battle.tick;
    while (boss.progress < 9000) step(battle, []);
    return battle.tick - start;
  };

  it('is stopped by nothing on the ground', () => {
    const guarded = field(['commodore', 1]);
    step(guarded, [put('ishigaki', row[4]!), put('wakaba', beside(5))]);
    expect(crossing(guarded)).toBe(crossing(field(['commodore', 1])));
  });

  it('can be hit by the dragons that reach the sky', () => {
    const battle = field(['commodore', 1]);
    step(battle, [put('hibana', beside(3))]);
    crossing(battle);
    expect(lostBy(battle.enemies[0]!)).toBeGreaterThan(0);
  });

  it('ends the battle when he reaches the sanctuary', () => {
    const battle = field(['commodore', 1]);
    while (battle.status === 'running') step(battle, []);
    expect(battle.status).toBe('lost');
  });
});

describe('the terrains of the storm', () => {
  it('all have four rods set back from the road', () => {
    expect(storm).toHaveLength(27);
    for (const { rows } of storm) {
      const { rods, path } = parseTerrain(rows);
      expect(rods).toHaveLength(4);
      for (const rod of rods) expect(Math.min(...path.map((hex) => hexDistance(hex, rod)))).toBe(2);
    }
  });
});
