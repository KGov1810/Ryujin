import { describe, expect, it } from 'vitest';
import { canPlace, canUnleash, createBattle, dragonIds, dragons, enemies, enemyPosition, fromOffset, HEALTH_UNIT, MAX_FUSIONS, POISON_LIMIT, sameRank, step, TICKS_PER_SECOND } from '../src/index.ts';
import type { DragonId, EnemyKind, PowerCheck } from '../src/index.ts';
import { advanceTo, beside, COLUMNS, field, fusedField, lostBy, put, road, row, unleash, wait } from './field.ts';

describe('a team', () => {
  it('is the only one allowed on the field', () => {
    const battle = createBattle(road([['soldier', 1]]), 1, sameRank(['hayate'], 1));
    expect(canPlace(battle, 'hayate', beside(3))).toBe('ok');
    expect(canPlace(battle, 'okibi', beside(3))).toBe('blocked');
  });

  it('starts with the three first dragons', () => {
    const battle = createBattle(road([['soldier', 1]]), 1);
    expect(dragonIds.filter((id) => canPlace(battle, id, beside(3)) === 'ok')).toEqual(['okibi', 'shizuku', 'hibana']);
  });
});

it('always gives enough energy to place the cheapest dragon of the team', () => {
  const level = { ...road([['soldier', 1]]), startEnergy: 5 };
  expect(createBattle(level, 1, sameRank(['nichirin', 'kurayami'], 1)).energy).toEqual([18]);
  expect(createBattle(level, 1, sameRank(['nichirin', 'okibi'], 1)).energy).toEqual([5]);
});

describe('ishigaki', () => {
  it('stands on the road only, away from both ends', () => {
    const battle = field(['soldier', 1]);
    expect(canPlace(battle, 'ishigaki', row[5]!)).toBe('ok');
    expect(canPlace(battle, 'ishigaki', beside(5))).toBe('blocked');
    expect(canPlace(battle, 'ishigaki', row[0]!)).toBe('blocked');
    expect(canPlace(battle, 'ishigaki', row[COLUMNS - 1]!)).toBe('blocked');
  });

  it('holds two walkers and lets the others through', () => {
    const battle = field(['soldier', 4, 20]);
    wait(battle, 260, put('ishigaki', row[4]!));
    expect(battle.enemies.filter(({ heldBy }) => heldBy === 'ishigaki')).toHaveLength(2);
    expect(battle.enemies.filter(({ progress }) => progress > 4500)).toHaveLength(2);
  });

  it('is filled by one colossus', () => {
    const battle = field(['colossus', 1], ['soldier', 1, 1]);
    wait(battle, 260, put('ishigaki', row[4]!));
    const held = battle.enemies.filter(({ heldBy }) => heldBy);
    expect(held.reduce((sum, { kind }) => sum + (kind === 'colossus' ? 2 : 1), 0)).toBeLessThanOrEqual(2);
  });

  it('never stops a glider nor the boss', () => {
    const battle = field(['glider', 1], ['huntsman', 1]);
    wait(battle, 420, put('ishigaki', row[4]!));
    expect(battle.enemies.every(({ heldBy }) => heldBy === null)).toBe(true);
    expect(battle.enemies.every(({ progress }) => progress > 4500)).toBe(true);
  });

  it('frees the road when he leaves', () => {
    const battle = field(['soldier', 1]);
    wait(battle, 200, put('ishigaki', row[4]!));
    const { progress } = battle.enemies[0]!;
    wait(battle, 40, { type: 'retreat', dragon: 'ishigaki' });
    expect(battle.enemies[0]!.progress).toBeGreaterThan(progress + 1000);
  });

  it('walls the road for four seconds', () => {
    const battle = field(['runner', 1], ['glider', 1]);
    wait(battle, 1, put('ishigaki', row[8]!));
    advanceTo(battle, 6600);
    const runner = battle.enemies.find(({ kind }) => kind === 'runner')!;
    const from = runner.progress;
    wait(battle, 79, unleash('ishigaki'));
    expect(runner.progress).toBe(from);
    wait(battle, 5);
    expect(runner.progress).toBeGreaterThan(from);
  });

  it('keeps its wall for an enemy that it can stop', () => {
    const facing = (kind: EnemyKind, swayed = 0): PowerCheck => {
      const battle = field([kind, 1]);
      wait(battle, 1, put('ishigaki', row[8]!));
      Object.assign(advanceTo(battle, 6600), { swayed });
      return canUnleash(battle, 'ishigaki');
    };
    expect([facing('soldier'), facing('colossus', 1)]).toEqual(['ok', 'ok']);
    expect([facing('soldier', 2), facing('berserker'), facing('huntsman'), facing('glider')]).toEqual(Array(4).fill('empty'));
  });
});

describe('wakaba', () => {
  it('grows thorns that wound whoever walks on them', () => {
    const battle = field(['soldier', 1]);
    wait(battle, 90, put('wakaba', beside(2)));
    expect(battle.zones.some(({ kind }) => kind === 'thorns')).toBe(true);
    expect(lostBy(battle.enemies[0]!)).toBeGreaterThan(0);
  });

  it('leaves gliders alone', () => {
    const battle = field(['glider', 1]);
    wait(battle, 200, put('wakaba', beside(2)));
    expect(battle.zones).toHaveLength(0);
    expect(lostBy(battle.enemies[0]!)).toBe(0);
  });

  it('covers eight cells with the jungle, for six seconds', () => {
    const battle = field(['soldier', 1]);
    wait(battle, 1, put('wakaba', beside(5)));
    advanceTo(battle, 3500);
    const before = battle.zones.length;
    wait(battle, 1, unleash('wakaba'));
    expect(battle.zones.length - before).toBe(8);
    wait(battle, 6 * TICKS_PER_SECOND);
    expect(battle.zones.filter(({ every, left }) => left > 60 && every > 0)).toHaveLength(0);
  });
});

describe('hayate', () => {
  it('pushes the target one cell back every fifth attack', () => {
    const battle = field(['soldier', 1]);
    wait(battle, 1, put('hayate', beside(4)));
    const steps: number[] = [];
    let last = 0;
    for (let i = 0; i < 220; i++) {
      step(battle, []);
      const { progress } = battle.enemies[0] ?? { progress: last };
      if (progress < last) steps.push(last - progress);
      last = progress;
    }
    expect(steps.length).toBe(Math.trunc(battle.dragons[0]!.attacks / 5));
    expect(steps[0]).toBe(1000 - enemies.soldier.speed);
  });

  it('moves a colossus half as far and never the boss', () => {
    const pushed = (kind: EnemyKind): number => {
      const battle = field([kind, 1]);
      wait(battle, 1, put('hayate', beside(5)));
      const enemy = advanceTo(battle, 4500);
      const from = enemy.progress;
      wait(battle, 1, unleash('hayate'));
      return from - enemy.progress;
    };
    expect(pushed('soldier')).toBeGreaterThan(2900);
    expect(pushed('colossus')).toBeGreaterThan(1400);
    expect(pushed('colossus')).toBeLessThan(1600);
    expect(pushed('huntsman')).toBeLessThan(0);
  });
});

describe('tsurara', () => {
  it('freezes the target on every fourth attack', () => {
    const battle = field(['soldier', 1]);
    wait(battle, 1, put('tsurara', beside(3)));
    while (battle.dragons[0]!.attacks < 4) step(battle, []);
    const { progress, stunTicks } = battle.enemies[0]!;
    expect(stunTicks).toBe(20);
    wait(battle, 20);
    expect(battle.enemies[0]!.progress).toBe(progress);
    wait(battle, 2);
    expect(battle.enemies[0]!.progress).toBeGreaterThan(progress);
  });

  it('only slows the boss down', () => {
    const battle = field(['huntsman', 1]);
    wait(battle, 1, put('tsurara', beside(4)));
    const boss = advanceTo(battle, 3000);
    wait(battle, 1, unleash('tsurara'));
    expect(boss.stunTicks).toBe(0);
    expect(boss.slowTicks).toBeGreaterThan(0);
  });
});

describe('dokunuma', () => {
  it('piles poison up to its limit', () => {
    const battle = field(['colossus', 1]);
    wait(battle, 1, put('dokunuma', beside(4)), put('ishigaki', row[4]!));
    let most = 0;
    for (let i = 0; i < 700; i++) {
      step(battle, []);
      most = Math.max(most, battle.enemies[0]?.poisonStacks ?? 0);
    }
    expect(battle.dragons[0]!.attacks).toBeGreaterThan(POISON_LIMIT);
    expect(most).toBe(POISON_LIMIT);
  });

  it('lets the poison work after the attack', () => {
    const battle = field(['soldier', 1]);
    wait(battle, 1, put('dokunuma', beside(4)));
    const enemy = advanceTo(battle, 3000);
    wait(battle, 1, unleash('dokunuma'), { type: 'retreat', dragon: 'dokunuma' });
    const { health, poisonDamage, poisonStacks } = enemy;
    wait(battle, 10);
    expect(health - enemy.health).toBe(10 * poisonDamage * poisonStacks);
  });
});

describe('kurogane', () => {
  it('ignores the armor and stuns everyone around him', () => {
    const battle = field(['bearer', 3, 4]);
    wait(battle, 1, put('kurogane', beside(3)));
    while (battle.dragons[0]!.attacks < 1) step(battle, []);
    const hit = battle.enemies.filter((enemy) => lostBy(enemy) > 0);
    expect(hit.length).toBeGreaterThan(0);
    for (const enemy of hit) {
      expect(lostBy(enemy)).toBe(dragons.kurogane.damage * HEALTH_UNIT);
      expect(enemy.stunTicks).toBe(dragons.kurogane.stun);
    }
  });
});

describe('the quake of kurogane', () => {
  const { power } = dragons.kurogane;
  const rockfall = power.rocks!;

  const quake = (count: number, seed = 0) => {
    const battle = field(['bearer', count, 4]);
    battle.fingerprint += seed;
    wait(battle, 1, put('kurogane', beside(6)));
    while (battle.enemies.length < count) step(battle, []);
    for (const enemy of battle.enemies) enemy.progress = 5000 + enemy.id * 100;
    battle.dragons[0]!.cooldown = 10_000;
    const cast = wait(battle, 1, unleash('kurogane')).find((event) => event.type === 'power')!;
    const shaken = battle.enemies.map(lostBy);
    const early = wait(battle, rockfall.delay - 1).filter((event) => event.type === 'impact');
    return { battle, cast, shaken, early, impacts: step(battle, []).filter((event) => event.type === 'impact') };
  };

  it('shakes everyone at once, then drops the rocks one second later', () => {
    const { battle, cast, shaken, early, impacts } = quake(5);
    expect(shaken).toEqual(Array(5).fill(power.damage * HEALTH_UNIT));
    expect(battle.enemies.every((enemy) => enemy.stunTicks > 0)).toBe(true);
    expect(early).toEqual([]);
    expect(impacts).toHaveLength(1);
    const received = battle.enemies.map((enemy) => cast.rocks.filter((rock) => rock.enemy === enemy.id).length);
    expect(battle.enemies.map((enemy, i) => lostBy(enemy) - shaken[i]!)).toEqual(received.map((rocks) => rocks * rockfall.damage * HEALTH_UNIT));
  });

  it('drops four to ten rocks, never more than two on the same enemy', () => {
    const casts = Array.from({ length: 60 }, (_, seed) => quake(8, seed * 97).cast);
    const counts = casts.map(({ rocks, strays }) => rocks.length + strays);
    expect(Math.min(...counts)).toBe(rockfall.least);
    expect(Math.max(...counts)).toBe(rockfall.most);
    for (const { rocks, targets } of casts) for (const target of targets) expect(rocks.filter(({ enemy }) => enemy === target).length).toBeLessThanOrEqual(rockfall.perEnemy);
  });

  it('lets the spare rocks fall beside a lonely enemy', () => {
    const { battle, cast } = quake(1);
    expect(cast.rocks).toHaveLength(rockfall.perEnemy);
    expect(cast.strays).toBeGreaterThanOrEqual(rockfall.least - rockfall.perEnemy);
    expect(lostBy(battle.enemies[0]!)).toBe((power.damage + rockfall.perEnemy * rockfall.damage) * HEALTH_UNIT);
  });

  it('aims at the enemies that survive the shake', () => {
    const battle = field(['bearer', 6, 4]);
    wait(battle, 1, put('kurogane', beside(6)));
    while (battle.enemies.length < 6) step(battle, []);
    battle.dragons[0]!.cooldown = 10_000;
    for (const enemy of battle.enemies) enemy.progress = 5000 + enemy.id * 100;
    const [first, ...others] = battle.enemies;
    for (const enemy of others) enemy.health = 1;
    const cast = wait(battle, 1, unleash('kurogane')).find((event) => event.type === 'power')!;
    expect(cast.targets).toHaveLength(6);
    expect(cast.rocks.map(({ enemy }) => enemy)).toEqual([first!.id, first!.id]);
  });

  it('wastes the rocks of an enemy that died before they land', () => {
    const battle = field(['soldier', 2, 80]);
    wait(battle, 1, put('kurogane', beside(6)));
    const enemy = advanceTo(battle, 5000);
    battle.dragons[0]!.cooldown = 10_000;
    wait(battle, 2, unleash('kurogane'));
    enemy.health = 0;
    const impact = wait(battle, rockfall.delay).find((event) => event.type === 'impact');
    expect(impact).toMatchObject({ targets: [] });
  });

  it('still drops the rocks after Kurogane has left', () => {
    const battle = field(['colossus', 1]);
    wait(battle, 1, put('kurogane', beside(6)));
    const enemy = advanceTo(battle, 5000);
    battle.dragons[0]!.cooldown = 10_000;
    const before = enemy.health;
    wait(battle, rockfall.delay + 1, unleash('kurogane'), { type: 'retreat', dragon: 'kurogane' });
    expect(before - enemy.health).toBe((power.damage + rockfall.perEnemy * rockfall.damage) * HEALTH_UNIT);
  });
});

describe('tsukikage', () => {
  const attacks = (friends: DragonId[], power = false): number => {
    const battle = field(['colossus', 6, 40]);
    wait(battle, 1, put('hibana', beside(4)), ...friends.map((id, i) => put(id, beside(5 + i))));
    advanceTo(battle, 2500);
    const from = battle.dragons[0]!.attacks;
    wait(battle, 120, ...(power ? [unleash('tsukikage')] : []));
    return battle.dragons[0]!.attacks - from;
  };

  it('quickens the dragons near him', () => {
    expect(attacks(['tsukikage'])).toBeGreaterThan(attacks([]));
  });

  it('doubles their pace during the eclipse, even without a target in reach', () => {
    expect(attacks(['tsukikage'], true)).toBeGreaterThanOrEqual(2 * attacks([]) - 1);
    const battle = field(['soldier', 1]);
    wait(battle, 5, put('tsukikage', beside(12)));
    expect(canUnleash(battle, 'tsukikage')).toBe('ok');
  });

  it.each(['nichirin', 'shizuku', 'hibana'] as const)('gives %s the whole of its bonus, however fast it attacks', (id) => {
    const LONG = 6000;
    const attacksDuring = (friends: DragonId[], fusions = 0, haste = 0): number => {
      const battle = fusedField(fusions, ['colossus', 1]);
      const enemy = advanceTo(battle, 5000);
      wait(battle, 1, put(id, beside(5)), ...friends.map((friend) => put(friend, beside(6))));
      for (let tick = 0; tick < LONG; tick++) {
        Object.assign(enemy, { progress: 5000, health: enemy.maxHealth });
        if (haste > 0) battle.haste = { percent: haste, ticks: 2 };
        step(battle, []);
      }
      return battle.dragons[0]!.attacks;
    };
    const { cooldown } = dragons[id];
    const expected = (bonus: number): number => LONG / ((100 * cooldown) / (100 + bonus) + 1);
    expect(Math.abs(attacksDuring([]) - expected(0))).toBeLessThanOrEqual(3);
    expect(attacksDuring(['tsukikage']) / expected(15)).toBeCloseTo(1, 1);
    expect(attacksDuring(['tsukikage'], MAX_FUSIONS) / expected(25)).toBeCloseTo(1, 1);
    expect(attacksDuring(['tsukikage']) / attacksDuring([])).toBeGreaterThan(1.1);
    expect(attacksDuring(['tsukikage'], 0, 100) / expected(100)).toBeCloseTo(1, 1);
  });
});

describe('sango', () => {
  it('hits every enemy in a straight line', () => {
    const battle = field(['soldier', 6, 14]);
    wait(battle, 1, put('sango', fromOffset(6, 2 + 1)));
    let widest = 0;
    for (let i = 0; i < 300; i++) for (const event of step(battle, [])) if (event.type === 'attack') widest = Math.max(widest, event.targets.length);
    expect(widest).toBeGreaterThanOrEqual(3);
  });

  it('sweeps the whole road but not the sky', () => {
    const battle = field(['soldier', 3, 30], ['glider', 1]);
    wait(battle, 1, put('sango', beside(12)));
    wait(battle, 80);
    wait(battle, 1, unleash('sango'));
    const walkers = battle.enemies.filter(({ kind }) => kind === 'soldier');
    expect(walkers).toHaveLength(3);
    expect(walkers.every((enemy) => lostBy(enemy) > 0)).toBe(true);
    expect(battle.enemies.filter(({ kind }) => kind === 'glider').every((enemy) => lostBy(enemy) === 0)).toBe(true);
  });
});

describe('every dragon', () => {
  it.each(dragonIds.filter((id) => !dragons[id].power.echoes))('%s wounds or stops enemies and has a working power', (id) => {
    const battle = field(['soldier', 12, 10]);
    wait(battle, 1, put(id, dragons[id].holds ? row[4]! : beside(4)));
    advanceTo(battle, 4200);
    const [weak, dead] = battle.enemies.slice(-2);
    weak!.health = Math.trunc(weak!.maxHealth / 5);
    dead!.health = 0;
    battle.recharge = { okibi: 300 };
    wait(battle, 1);
    expect(canUnleash(battle, id)).toBe(id === 'okibi' ? 'recharging' : 'ok');
    battle.recharge.okibi = id === 'renge' ? 300 : 0;
    const events = wait(battle, 60, unleash(id));
    expect(events.some((event) => event.type === 'power' && event.dragon === id)).toBe(true);
    expect(battle.recharge[id]).toBe(dragons[id].power.recharge - 60);
    expect(battle.enemies.some((enemy) => lostBy(enemy) > 0)).toBe(true);
    expect(enemyPosition(battle.level, battle.enemies[0]!.progress)).toEqual({ x: expect.any(Number) as number, z: expect.any(Number) as number });
  });
});
