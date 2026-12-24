import { describe, expect, it } from 'vitest';
import { careful, dragons, HEALTH_UNIT, recordPlan, rehearse, sameRank, step, trainingLevel } from '../src/index.ts';
import type { DragonId } from '../src/index.ts';
import { advanceTo, beside, field, put, wait } from './field.ts';

const LONE = 3000;

function facing(dragon: DragonId) {
  const battle = field(['colossus', 1]);
  const enemy = advanceTo(battle, LONE);
  wait(battle, 1, put(dragon, beside(3)));
  battle.dragons[0]!.cooldown = 0;
  return { battle, enemy };
}

describe('the damage credited to a dragon', () => {
  it('is the health that its enemies lost', () => {
    const { battle, enemy } = facing('hibana');
    wait(battle, 1);
    expect(battle.stats.dealt).toEqual({ hibana: enemy.maxHealth - enemy.health });
    expect(battle.stats.dealt.hibana).toBe(dragons.hibana.damage * HEALTH_UNIT);
  });

  it('stops at the health that was left', () => {
    const { battle, enemy } = facing('hibana');
    enemy.health = 5;
    wait(battle, 1);
    expect(battle.stats.dealt).toEqual({ hibana: 5 });
  });

  it('includes burns, poison and thorns', () => {
    for (const dragon of ['okibi', 'dokunuma', 'wakaba'] as const) {
      const { battle, enemy } = facing(dragon);
      wait(battle, 1);
      battle.dragons[0]!.cooldown = 1_000_000;
      const first = battle.stats.dealt[dragon] ?? 0;
      wait(battle, 30);
      expect(battle.stats.dealt[dragon]).toBeGreaterThan(first);
      expect(battle.stats.dealt[dragon]).toBe(enemy.maxHealth - enemy.health);
    }
  });
});

describe('a rehearsal', () => {
  const level = trainingLevel('siege', 8, 5);
  const team: DragonId[] = ['okibi', 'shizuku', 'hibana'];
  const { battle, recording } = recordPlan(level, 4, careful(level, 4, team), { powers: true, ranks: sameRank(team, 8) });

  it('lasts no longer than the battle, against enemies that do not die', () => {
    const rehearsal = rehearse(battle, 4, recording, {});
    expect(rehearsal.tick).toBeLessThanOrEqual(battle.tick);
    expect(rehearsal.tick).toBeGreaterThan(battle.tick / 2);
    expect(Object.values(rehearsal.kills).every((count) => count === 0)).toBe(true);
    expect(rehearsal.stats.placed).toEqual(battle.stats.placed);
  });

  it('always gives the same damage, and leaves the battle as it was', () => {
    const before = JSON.stringify(battle.stats);
    expect(rehearse(battle, 4, recording, {}).stats.dealt).toEqual(rehearse(battle, 4, recording, {}).stats.dealt);
    expect(JSON.stringify(battle.stats)).toBe(before);
    step(battle, []);
    expect(JSON.stringify(battle.stats)).toBe(before);
  });
});
