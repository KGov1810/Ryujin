import { describe, expect, it } from 'vitest';
import { canUnleash, challengeState, dragons, enemies, HEALTH_UNIT, MAX_FUSIONS, rangeOf, stageOf, TICKS_PER_SECOND } from '../src/index.ts';
import type { Battle, BattleEvent, Enemy, Fighter, PlacedDragon } from '../src/index.ts';
import { advanceTo, beside, field, fusedField, lostBy, put, unleash, wait } from './field.ts';

const dragonIn = (battle: Battle, id: Fighter): PlacedDragon => battle.dragons.find((placed) => placed.id === id)!;

function fell(battle: Battle, count: number): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let i = 0; i < count; i++) {
    battle.enemies = [{ ...battle.enemies[0]!, id: 9000 + i, health: 0, progress: 5000 }, ...battle.enemies];
    events.push(...wait(battle, 1));
  }
  return events;
}

function calm(id: 'tatsuko' | 'ibuki', fusions = 0): Battle {
  const battle = fusedField(fusions, ['soldier', 1]);
  advanceTo(battle, 100);
  battle.enemies[0]!.health = battle.enemies[0]!.maxHealth = 1_000_000_000;
  battle.enemies[0]!.stunTicks = 1_000_000;
  battle.enemies[0]!.kind = 'commodore';
  battle.enemies[0]!.progress = 0;
  wait(battle, 1, put(id, beside(5)));
  return battle;
}

describe('tatsuko', () => {
  const { range, damage, molts } = dragons.tatsuko;

  it('grows after ten and thirty enemies felled within her reach, and reaches farther', () => {
    const battle = calm('tatsuko');
    const seen = [9, 1, 19, 1].map((count) => {
      fell(battle, count);
      return [stageOf(battle, dragonIn(battle, 'tatsuko')), rangeOf(battle, 'tatsuko', beside(5))];
    });
    expect(seen).toEqual([[0, range], [1, molts!.middle.range], [1, molts!.middle.range], [2, molts!.last.range]]);
  });

  it('grows after six and eighteen once fused', () => {
    const battle = calm('tatsuko', MAX_FUSIONS);
    expect([5, 1, 11, 1].map((count) => {
      fell(battle, count);
      return stageOf(battle, dragonIn(battle, 'tatsuko'));
    })).toEqual([0, 1, 1, 2]);
  });

  it('does not count the enemies felled out of her reach', () => {
    const battle = calm('tatsuko');
    for (let i = 0; i < 12; i++) {
      battle.enemies.push({ ...battle.enemies[0]!, id: 9000 + i, health: 0, progress: 12_000 });
      wait(battle, 1);
    }
    expect(dragonIn(battle, 'tatsuko').felled).toBe(0);
  });

  it('strikes harder in each form', () => {
    const lossAt = (felled: number): number => {
      const battle = field(['colossus', 1]);
      const enemy = advanceTo(battle, 5000);
      wait(battle, 1, put('tatsuko', beside(5)));
      Object.assign(battle.dragons[0]!, { felled, cooldown: 0 });
      wait(battle, 1);
      return lostBy(enemy);
    };
    expect([0, 10, 30].map(lossAt)).toEqual([damage, molts!.middle.damage, molts!.last.damage].map((force) => force * HEALTH_UNIT));
  });

  it('takes her last form for ten seconds, without growing for good', () => {
    const battle = calm('tatsuko');
    wait(battle, 1, unleash('tatsuko'));
    expect(stageOf(battle, dragonIn(battle, 'tatsuko'))).toBe(2);
    wait(battle, 10 * TICKS_PER_SECOND - 2);
    expect(stageOf(battle, dragonIn(battle, 'tatsuko'))).toBe(2);
    wait(battle, 1);
    expect(stageOf(battle, dragonIn(battle, 'tatsuko'))).toBe(0);
  });

  it('has no use for her power once grown', () => {
    const battle = calm('tatsuko');
    expect(canUnleash(battle, 'tatsuko')).toBe('ok');
    dragonIn(battle, 'tatsuko').felled = 30;
    expect(canUnleash(battle, 'tatsuko')).toBe('useless');
  });

  it('is small again when she comes back', () => {
    const battle = calm('tatsuko');
    fell(battle, 12);
    wait(battle, 1, { type: 'retreat', dragon: 'tatsuko' });
    wait(battle, 1, put('tatsuko', beside(5)));
    expect(stageOf(battle, dragonIn(battle, 'tatsuko'))).toBe(0);
  });
});

describe('ibuki', () => {
  const wounded = (fusions = 0, lives = 10): Battle => Object.assign(calm('ibuki', fusions), { lives });

  it('gives a life back every twenty enemies, five at most', () => {
    const battle = wounded();
    expect(fell(battle, 19).some(({ type }) => type === 'mend')).toBe(false);
    expect(fell(battle, 1).filter(({ type }) => type === 'mend')).toEqual([{ type: 'mend', dragon: 'ibuki' }]);
    expect(battle.lives).toBe(11);
    fell(battle, 200);
    expect(battle.lives).toBe(15);
  });

  it('gives one every twelve once fused', () => {
    const battle = wounded(MAX_FUSIONS);
    fell(battle, 24);
    expect(battle.lives).toBe(12);
  });

  it('keeps its five lives in mind when it leaves and comes back', () => {
    const battle = wounded();
    fell(battle, 100);
    wait(battle, 1, { type: 'retreat', dragon: 'ibuki' });
    wait(battle, 1, put('ibuki', beside(5)));
    fell(battle, 60);
    expect(battle.lives).toBe(15);
  });

  it('never goes past the lives of the start, and loses nothing for it', () => {
    const battle = wounded(0, 20);
    fell(battle, 40);
    expect([battle.lives, battle.mended]).toEqual([20, {}]);
    battle.lives = 3;
    fell(battle, 100);
    expect(battle.lives).toBe(8);
  });

  it('does not bring a fallen sanctuary back', () => {
    const battle = wounded(0, 1);
    fell(battle, 19);
    const leaker: Enemy = { ...battle.enemies.at(-1)!, id: 1, kind: 'soldier', progress: 13_000 - 10, stunTicks: 0, health: 100 };
    battle.enemies = [{ ...leaker, id: 2, health: 0, progress: 5000 }, leaker];
    const events = wait(battle, 1);
    expect(events.some(({ type }) => type === 'leak')).toBe(true);
    expect([battle.lives, battle.status]).toEqual([0, 'lost']);
  });

  it('does not win back the challenge of an untouched sanctuary', () => {
    const battle = wounded(0, 19);
    fell(battle, 20);
    expect(battle.lives).toBe(20);
    expect(challengeState(battle, 'untouched')).toBe('failed');
  });

  it('keeps everyone but the boss from hurting the sanctuary for five seconds', () => {
    const battle = wounded(0, 20);
    const reach = (kind: Enemy['kind']): BattleEvent | undefined => {
      battle.enemies.unshift({ ...battle.enemies.at(-1)!, id: 5, kind, progress: 13_000 - 1, stunTicks: 0, health: 1_000_000 });
      return wait(battle, 1).find(({ type }) => type === 'leak');
    };
    battle.enemies.push({ ...battle.enemies[0]!, id: 6, kind: 'soldier' });
    wait(battle, 1, unleash('ibuki'));
    expect(reach('colossus')).toEqual({ type: 'leak', enemy: 5, isWarded: true });
    expect(battle.lives).toBe(20);
    wait(battle, 5 * TICKS_PER_SECOND - 3);
    expect(reach('soldier')).toMatchObject({ isWarded: true });
    expect(battle.ward).toBe(0);
    expect(reach('soldier')).toMatchObject({ isWarded: false });
    expect(battle.lives).toBe(19);
    battle.ward = 50;
    reach('huntsman');
    expect(battle.lives).toBe(Math.max(0, 19 - enemies.huntsman.damage));
  });

  it('keeps his barrier when only the boss is left', () => {
    const battle = wounded(0, 20);
    expect(canUnleash(battle, 'ibuki')).toBe('empty');
    battle.enemies.push({ ...battle.enemies[0]!, id: 6, kind: 'berserker' });
    expect(canUnleash(battle, 'ibuki')).toBe('ok');
  });
});
