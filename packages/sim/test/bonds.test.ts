import { describe, expect, it } from 'vitest';
import { canUnleash, dragons, enemies, HEALTH_UNIT, MAX_FUSIONS, step, TICKS_PER_SECOND } from '../src/index.ts';
import type { Battle, Enemy } from '../src/index.ts';
import { advanceTo, beside, field, fusedField, lostBy, put, unleash, wait } from './field.ts';

const { share } = dragons.enishi.binds!;
const BLOW = dragons.enishi.damage * HEALTH_UNIT;
const passed = (wound: number): number => Math.trunc((wound * share) / 100);

function tied(count: number, fusions = 0): Battle {
  const battle = fusedField(fusions, ['colossus', count, 1]);
  advanceTo(battle, 4000);
  wait(battle, 12);
  battle.enemies.forEach((enemy, i) => Object.assign(enemy, { progress: 5000 - i * 200, stunTicks: 1_000_000 }));
  wait(battle, 1, put('enishi', beside(5)));
  battle.dragons[0]!.cooldown = 0;
  return battle;
}

describe('enishi', () => {
  it('ties the four most advanced enemies, and passes a third of a wound to the others', () => {
    const battle = tied(6);
    wait(battle, 1);
    const [first, ...others] = battle.enemies;
    expect(battle.webs.map(({ dragon, enemies }) => [dragon, enemies])).toEqual([['enishi', battle.enemies.slice(0, 4).map(({ id }) => id)]]);
    expect(battle.enemies.map(lostBy)).toEqual([BLOW, 0, 0, 0, 0, 0]);
    battle.dragons[0]!.cooldown = 0;
    wait(battle, 1);
    expect(lostBy(first!)).toBe(2 * BLOW);
    expect(others.map(lostBy)).toEqual([passed(BLOW), passed(BLOW), passed(BLOW), 0, 0]);
  });

  it('ties six enemies once fused', () => {
    const battle = tied(8, MAX_FUSIONS);
    wait(battle, 1);
    expect(battle.webs[0]!.enemies).toHaveLength(6);
  });

  it('serves the whole team, and never passes a wound twice', () => {
    const battle = tied(4);
    wait(battle, 1);
    battle.dragons[0]!.cooldown = 1_000_000;
    const before = battle.enemies.map(lostBy);
    wait(battle, 1, put('hayate', beside(4)));
    battle.dragons[1]!.cooldown = 0;
    wait(battle, 1);
    const dealt = battle.enemies.map((enemy, i) => lostBy(enemy) - before[i]!);
    const [wound] = dealt;
    expect(wound).toBeGreaterThan(0);
    expect(dealt.slice(1)).toEqual(Array(3).fill(passed(wound!)));
    expect(battle.stats.dealt.enishi).toBe(BLOW + 3 * dealt[1]!);
  });

  it('passes only half to a boss, and nothing beyond the life that was left', () => {
    const lossOf = (kind: Enemy['kind'], health: number): number => {
      const battle = tied(2);
      wait(battle, 1);
      const [first, second] = battle.enemies as [Enemy, Enemy];
      second.kind = kind;
      first.health = health;
      battle.dragons[0]!.cooldown = 0;
      wait(battle, 1);
      return lostBy(second);
    };
    expect(lossOf('colossus', 100_000)).toBe(passed(BLOW));
    expect(lossOf('huntsman', 100_000)).toBe(Math.trunc((BLOW * share) / 200));
    expect(lossOf('colossus', 1000)).toBe(passed(1000));
  });

  it('passes two wounds a second at most, whatever the team', () => {
    const battle = tied(2);
    wait(battle, 1);
    const [first, second] = battle.enemies as [Enemy, Enemy];
    battle.dragons[0]!.cooldown = 1_000_000;
    battle.webs[0]!.left = 1_000_000;
    wait(battle, 1, put('hayate', beside(4)));
    const losses: number[] = [];
    for (let tick = 0; tick < TICKS_PER_SECOND; tick++) {
      battle.dragons[1]!.cooldown = 0;
      first.progress = 5000;
      const before = lostBy(second);
      wait(battle, 1);
      if (lostBy(second) > before) losses.push(tick);
    }
    expect(losses).toEqual([0, 10]);
  });

  it('spares a diver under water, unless it is marked', () => {
    const lossOf = (markTicks: number): number => {
      const battle = tied(2);
      wait(battle, 1);
      const [, diver] = battle.enemies as [Enemy, Enemy];
      const { every } = enemies.diver.dive!;
      Object.assign(diver, { kind: 'diver', born: battle.tick + 2 - every, markTicks });
      battle.dragons[0]!.cooldown = 0;
      wait(battle, 1);
      return lostBy(diver);
    };
    expect(lossOf(0)).toBe(0);
    expect(lossOf(100)).toBe(passed(BLOW));
  });

  it('does not pass the burns', () => {
    const battle = tied(2);
    wait(battle, 1);
    const [first, second] = battle.enemies as [Enemy, Enemy];
    battle.dragons[0]!.cooldown = 1_000_000;
    Object.assign(first, { burnTicks: 20, burnDamage: 500, burnedBy: 'enishi' });
    const before = [first, second].map(lostBy);
    wait(battle, 20);
    expect([first, second].map((enemy, i) => lostBy(enemy) - before[i]!)).toEqual([10_000, 0]);
  });

  it('keeps its power when there is a single enemy to tie', () => {
    const battle = tied(2);
    battle.dragons[0]!.cooldown = 1_000_000;
    battle.energy = [400];
    expect(canUnleash(battle, 'enishi')).toBe('ok');
    battle.enemies = battle.enemies.slice(0, 1);
    expect(canUnleash(battle, 'enishi')).toBe('empty');
  });

  it('ties the whole map for six seconds', () => {
    const battle = tied(9);
    battle.dragons[0]!.cooldown = 1_000_000;
    wait(battle, 1, unleash('enishi'));
    expect(battle.webs).toHaveLength(1);
    expect(battle.webs[0]!.enemies).toHaveLength(9);
    wait(battle, 6 * TICKS_PER_SECOND - 2);
    expect(battle.webs).toHaveLength(1);
    wait(battle, 1);
    expect(battle.webs).toHaveLength(0);
  });

  it('cuts its threads when it leaves, or when it stops attacking', () => {
    const battle = tied(5);
    wait(battle, 1, unleash('enishi'));
    expect(battle.webs).toHaveLength(2);
    wait(battle, 1, { type: 'retreat', dragon: 'enishi' });
    expect(battle.webs).toHaveLength(0);
    const held = tied(5);
    wait(held, 1);
    held.dragons[0]!.held = 200;
    wait(held, 2 * TICKS_PER_SECOND);
    expect(held.webs).toHaveLength(0);
  });

  it('ties nobody alone', () => {
    const battle = field(['colossus', 1]);
    advanceTo(battle, 5000);
    wait(battle, 1, put('enishi', beside(5)));
    battle.dragons[0]!.cooldown = 0;
    expect(step(battle, []).some(({ type }) => type === 'attack')).toBe(true);
    expect(battle.webs).toEqual([]);
  });
});
