import { describe, expect, it } from 'vitest';
import { careful, createBattle, dragonIds, dragons, enemies, forestEdge, fusedDragon, HEALTH_UNIT, MAX_FUSIONS, PACE, paceOf, recordPlan, replay, sameRank, strengthen } from '../src/index.ts';
import type { Battle, DragonId, Enemy, EnemyKind } from '../src/index.ts';
import { advanceTo, beside, fusedField, lostBy, put, road, row, unleash, wait } from './field.ts';

const STAGES = [0, 2, 3, MAX_FUSIONS];
const LONE = 3000;

const atEachStage = <T>(measure: (fusions: number) => T): T[] => STAGES.map(measure);

function strike(battle: Battle, dragon: DragonId, attacks = 0): Enemy {
  const enemy = advanceTo(battle, LONE);
  wait(battle, 1, put(dragon, beside(3)));
  battle.dragons[0]!.cooldown = 0;
  battle.dragons[0]!.attacks = attacks;
  wait(battle, 1);
  return enemy;
}

function strikeLone(fusions: number, dragon: DragonId, attacks = 0, kind: EnemyKind = 'soldier'): Enemy {
  return strike(fusedField(fusions, [kind, 1]), dragon, attacks);
}

function pushedBy(fusions: number, dragon: DragonId, attacks: number, kind: EnemyKind = 'soldier'): number {
  const battle = fusedField(fusions, [kind, 1]);
  const enemy = advanceTo(battle, 7000);
  wait(battle, 1, put(dragon, beside(7)));
  battle.dragons[0]!.cooldown = 0;
  battle.dragons[0]!.attacks = attacks;
  const from = enemy.progress;
  wait(battle, 1);
  return from + enemies[kind].speed - enemy.progress;
}

describe('a fused dragon', () => {
  it('keeps its price, its reach, its power, and its pace except for Iai', () => {
    for (const id of dragonIds.filter((dragon) => dragon !== 'iai')) {
      for (let fusions = 0; fusions <= MAX_FUSIONS; fusions++) {
        const { cost, range, cooldown, damage, power } = fusedDragon(id, fusions);
        expect({ cost, range, cooldown, damage, power }).toEqual({ cost: dragons[id].cost, range: dragons[id].range, cooldown: dragons[id].cooldown, damage: dragons[id].damage, power: dragons[id].power });
      }
    }
  });

  it('is the plain dragon without fusions', () => {
    for (const id of dragonIds) expect(fusedDragon(id, 0)).toEqual(dragons[id]);
  });

  it('has a stronger ability for twenty-nine dragons only', () => {
    const stronger = dragonIds.filter((id) => JSON.stringify(fusedDragon(id, MAX_FUSIONS)) !== JSON.stringify(dragons[id]));
    expect(stronger).toEqual(['shizuku', 'ishigaki', 'hayate', 'tsubame', 'kinoko', 'kiba', 'tsurara', 'tsukikage', 'sabi', 'hotaru', 'kumo', 'renge', 'shikkoku', 'kodama', 'kitsunebi', 'tatsuko', 'ibuki', 'mogura', 'taiko', 'mamori', 'gaikotsu', 'kagami', 'goshiki', 'iai', 'kogane', 'kurayami', 'enishi', 'toki', 'suzaku']);
  });
});

describe('the ability grows with the fusions', () => {
  it('holds up to four walkers with Ishigaki', () => {
    const held = atEachStage((fusions) => {
      const battle = fusedField(fusions, ['soldier', 6, 10]);
      wait(battle, 260, put('ishigaki', row[4]!));
      return battle.enemies.filter(({ heldBy }) => heldBy === 'ishigaki').length;
    });
    expect(held).toEqual([2, 2, 3, 4]);
  });

  it('slows down by up to forty percent with Shizuku', () => {
    expect(atEachStage((fusions) => strikeLone(fusions, 'shizuku').slowPercent)).toEqual([25, 31, 34, 40]);
  });

  it('pushes up to two cells back with Hayate, half for a colossus, never the boss', () => {
    expect(atEachStage((fusions) => pushedBy(fusions, 'hayate', 4))).toEqual([1000, 1400, 1600, 2000]);
    expect(pushedBy(MAX_FUSIONS, 'hayate', 4, 'colossus')).toBe(1000);
    expect(pushedBy(MAX_FUSIONS, 'hayate', 4, 'huntsman')).toBe(0);
  });

  it('freezes for up to a second and a half with Tsurara', () => {
    expect(atEachStage((fusions) => strikeLone(fusions, 'tsurara', 3).stunTicks)).toEqual([20, 24, 26, 30]);
  });

  it('quickens the others by up to twenty-five percent with Tsukikage', () => {
    const paces = atEachStage((fusions) => {
      const battle = fusedField(fusions, ['soldier', 1]);
      wait(battle, 1, put('okibi', beside(4)), put('tsukikage', beside(5)));
      return paceOf(battle, battle.dragons[0]!) - PACE;
    });
    expect(paces).toEqual([15, 19, 21, 25]);
  });

  it('finishes an enemy left under up to eighteen percent with Shikkoku', () => {
    const survives = (fusions: number, percent: number): boolean => {
      const battle = fusedField(fusions, ['colossus', 1]);
      const enemy = advanceTo(battle, LONE);
      enemy.health = Math.trunc((enemy.maxHealth * percent) / 100) + (dragons.shikkoku.damage * HEALTH_UNIT * (100 + 10 * fusions)) / 100;
      wait(battle, 12, put('shikkoku', beside(3)));
      return battle.enemies.length === 1;
    };
    expect(atEachStage((fusions) => [survives(fusions, 13), survives(fusions, 17), survives(fusions, 19)])).toEqual([
      [true, true, true],
      [false, true, true],
      [false, true, true],
      [false, false, true],
    ]);
  });

  it('earns two more energy per kill with Kodama, after the fifth fusion', () => {
    const earned = atEachStage((fusions) => {
      const battle = fusedField(fusions, ['soldier', 1]);
      const enemy = advanceTo(battle, LONE);
      wait(battle, 1, put('kodama', beside(3)));
      enemy.health = 0;
      const energy = battle.energy[0]!;
      wait(battle, 1);
      return battle.energy[0]! - energy;
    });
    expect(earned).toEqual([2, 2, 2, 3]);
  });

  it('raises a fallen hunter for up to ten seconds with Gaikotsu, and his legion no longer', () => {
    const lasting = atEachStage((fusions) => {
      const battle = fusedField(fusions, ['soldier', 3, 10]);
      const enemy = advanceTo(battle, LONE);
      wait(battle, 1, put('gaikotsu', beside(3)));
      enemy.health = 0;
      wait(battle, 1);
      battle.fallen = [{ kind: 'soldier', route: 'path', progress: LONE }];
      const single = battle.ghosts[0]!.left;
      wait(battle, 1, unleash('gaikotsu'));
      return [single, battle.ghosts.find((ghost) => !ghost.single)!.left + 1];
    });
    expect(lasting).toEqual([[120, 200], [152, 200], [168, 200], [200, 200]]);
  });

  it('drags everyone up to five cells back with Kurayami', () => {
    expect(atEachStage((fusions) => pushedBy(fusions, 'kurayami', 19))).toEqual([3000, 3800, 4200, 5000]);
  });
});

describe('every fusion adds ten percent of damage', () => {
  const stronger = (damage: number): number[] => STAGES.map((fusions) => (damage * HEALTH_UNIT * (100 + 10 * fusions)) / 100);

  it('to an attack', () => {
    expect(atEachStage((fusions) => lostBy(strikeLone(fusions, 'tsukikage')))).toEqual(stronger(dragons.tsukikage.damage));
  });

  it('to a burn', () => {
    expect(atEachStage((fusions) => strikeLone(fusions, 'okibi').burnDamage)).toEqual(stronger(dragons.okibi.burn!.damage));
  });

  it('to a poison', () => {
    expect(atEachStage((fusions) => strikeLone(fusions, 'dokunuma').poisonDamage)).toEqual(stronger(dragons.dokunuma.poison!.damage));
  });

  it('to the thorns', () => {
    const thorns = atEachStage((fusions) => {
      const battle = fusedField(fusions, ['soldier', 1]);
      strike(battle, 'wakaba');
      return battle.zones[0]!.damage;
    });
    expect(thorns).toEqual(stronger(dragons.wakaba.thorns!.damage));
  });

  it('to the lava', () => {
    const lava = atEachStage((fusions) => {
      const battle = fusedField(fusions, ['soldier', 1]);
      advanceTo(battle, LONE);
      wait(battle, 1, put('kazan', beside(3)));
      wait(battle, 1, unleash('kazan'));
      return battle.zones[0]!.damage;
    });
    expect(lava).toEqual(stronger(dragons.kazan.power.thorns!.growth.damage));
  });

  it('to the rhythm', () => {
    expect(atEachStage((fusions) => lostBy(strikeLone(fusions, 'kazan', 5)))).toEqual(stronger(dragons.kazan.rhythm!.damage!));
  });

  it('to the haunting', () => {
    const haunting = atEachStage((fusions) => {
      const battle = fusedField(fusions, ['soldier', 2]);
      const enemy = advanceTo(battle, LONE);
      wait(battle, 1, put('gaikotsu', beside(3)));
      enemy.health = 0;
      wait(battle, 1);
      return battle.ghosts[0]!.damage;
    });
    expect(haunting).toEqual(stronger(dragons.gaikotsu.haunting!.damage));
  });

  it('to the power', () => {
    const power = atEachStage((fusions) => {
      const battle = fusedField(fusions, ['colossus', 1]);
      const enemy = advanceTo(battle, 1500);
      wait(battle, 1, put('hibana', beside(12)));
      wait(battle, 1, unleash('hibana'));
      return lostBy(enemy);
    });
    expect(power).toEqual(stronger(dragons.hibana.power.damage));
  });

  it('only to the fused dragon, on top of its level, truncated', () => {
    const hit = (fusions: Partial<Record<DragonId, number>>): number => lostBy(strike(createBattle(road([['soldier', 1]]), 3, sameRank(['nichirin'], 38), fusions), 'nichirin'));
    const plain = strengthen(dragons.nichirin.damage * HEALTH_UNIT, 38);
    expect(hit({ okibi: 5 })).toBe(plain);
    expect(plain % 10).not.toBe(0);
    expect(hit({ nichirin: 1 })).toBe(Math.trunc((plain * 110) / 100));
  });
});

describe('a battle with fusions', () => {
  const team: DragonId[] = ['okibi', 'shizuku', 'hibana'];
  const ranks = sameRank(team, 9);
  const play = (fusions: number) => recordPlan(forestEdge, 4, careful(forestEdge, 4), { powers: true, ranks, fusions: sameRank(team, fusions) });

  it('replays the same with the same fusions only', () => {
    const { battle, recording } = play(3);
    expect(replay(forestEdge, 4, ranks, recording, sameRank(team, 3)).fingerprint).toBe(battle.fingerprint);
    expect(replay(forestEdge, 4, ranks, recording).fingerprint).not.toBe(battle.fingerprint);
  });

  it('is the same as before when nobody is fused', () => {
    expect(play(0).battle.fingerprint).toBe(recordPlan(forestEdge, 4, careful(forestEdge, 4), { powers: true, ranks }).battle.fingerprint);
  });

  it('only handles whole numbers', () => {
    const battle = createBattle(road([['soldier', 8], ['bearer', 4], ['colossus', 2]], 900), 5, sameRank(dragonIds, 17), sameRank(dragonIds, 3));
    wait(battle, 1, ...dragonIds.filter((id) => !dragons[id].holds).slice(0, 12).map((id, i) => put(id, beside(i + 1))), put('ishigaki', row[6]!));
    for (let i = 0; i < 400; i++) {
      wait(battle, 1);
      expect(battle.enemies.every(({ health, progress }) => Number.isSafeInteger(health) && Number.isSafeInteger(progress))).toBe(true);
    }
  });
});
