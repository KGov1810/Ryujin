import { describe, expect, it } from 'vitest';
import { careful, createBattle, dragonIds, dragons, enemies, forestEdge, fromOffset, fusedDragon, fusionsOf, HEALTH_UNIT, MAX_FUSIONS, PACE, paceOf, powerCostOf, rangeOf, recordPlan, replay, sameRank, soulIds, souls, step, suits } from '../src/index.ts';
import type { Battle, DragonId, Enemy, EnemyKind, SoulId, Souls } from '../src/index.ts';
import { advanceTo, beside, lostBy, put, road, row, unleash, wait } from './field.ts';

const LONE = 3000;
const LONG = 6000;
const PREY = souls.huntress.prey!.damage;
const EMBERS = souls.embers.embers!.share;

function souledField(worn: Souls, ...groups: [EnemyKind, number, number?][]): Battle {
  return createBattle(road(groups), 3, sameRank(dragonIds, 1), {}, worn);
}

const wearing = (dragon: DragonId, soul?: SoulId): Souls => (soul ? { [dragon]: soul } : {});

function strikeLone(dragon: DragonId, soul?: SoulId, kind: EnemyKind = 'soldier', fusions = 0): Enemy {
  const battle = createBattle(road([[kind, 1]]), 3, sameRank(dragonIds, 1), sameRank(dragonIds, fusions), wearing(dragon, soul));
  const enemy = advanceTo(battle, LONE);
  wait(battle, 1, put(dragon, dragons[dragon].holds ? row[4]! : beside(3)));
  battle.dragons[0]!.cooldown = 0;
  wait(battle, 1);
  return enemy;
}

const strikeOf = (dragon: DragonId, soul?: SoulId, kind?: EnemyKind): number => lostBy(strikeLone(dragon, soul, kind));

function unleashOnLone(dragon: DragonId, soul?: SoulId, kind: EnemyKind = 'soldier'): Enemy {
  const battle = souledField(wearing(dragon, soul), [kind, 1]);
  const enemy = advanceTo(battle, LONE);
  wait(battle, 1, put(dragon, beside(3)));
  wait(battle, 1, unleash(dragon));
  return enemy;
}

function attacksDuring(dragon: DragonId, soul: SoulId | undefined, ticks: number, friend?: DragonId): { fierce: number; total: number } {
  const battle = souledField(wearing(dragon, soul), ['colossus', 1]);
  const enemy = advanceTo(battle, LONE);
  wait(battle, 1, put(dragon, beside(3)));
  if (friend) wait(battle, 1, put(friend, beside(4)));
  let total = 0;
  let fierce = 0;
  for (let tick = 0; tick < ticks; tick++) {
    enemy.progress = LONE;
    enemy.health = enemy.maxHealth;
    for (const event of step(battle, [])) {
      if (event.type !== 'attack' || event.dragon !== dragon) continue;
      total += 1;
      if (event.fierce) fierce += 1;
    }
  }
  return { fierce, total };
}

function thornsWith(soul?: SoulId): { zone: number; burnTicks: number } {
  const battle = souledField(wearing('wakaba', soul), ['soldier', 1]);
  const enemy = advanceTo(battle, LONE);
  wait(battle, 1, put('wakaba', beside(3)));
  battle.dragons[0]!.cooldown = 0;
  wait(battle, 1);
  return { zone: battle.zones[0]!.damage, burnTicks: enemy.burnTicks };
}

const raised = (amount: number, percent: number): number => Math.trunc((amount * (100 + percent)) / 100);

describe('the souls', () => {
  it('are fifteen, fewer and fewer as they get rarer', () => {
    const count = (rarity: string): number => soulIds.filter((id) => souls[id].rarity === rarity).length;
    expect(['common', 'uncommon', 'rare', 'epic', 'legendary'].map(count)).toEqual([5, 4, 3, 2, 1]);
  });

  it('suit every dragon, except where they would do nothing', () => {
    const useless = soulIds.flatMap((soul) => dragonIds.filter((dragon) => !suits(soul, dragon)).map((dragon) => [soul, dragon]));
    expect(useless).toEqual([
      ['piercing', 'kurogane'],
      ['spyglass', 'kurayami'],
    ]);
  });

  it('only help the dragon that wears them', () => {
    const battle = souledField({ okibi: 'force' }, ['soldier', 1]);
    const enemy = advanceTo(battle, LONE);
    wait(battle, 1, put('hibana', beside(3)));
    battle.dragons[0]!.cooldown = 0;
    wait(battle, 1);
    expect(lostBy(enemy)).toBe(strikeOf('hibana'));
  });

  it('are part of the recorded battle', () => {
    const worn: Souls = { okibi: 'fury', shizuku: 'twin', hibana: 'harvest' };
    const { battle, recording } = recordPlan(forestEdge, 5, careful(forestEdge, 5), { powers: true, souls: worn });
    expect(replay(forestEdge, 5, battle.ranks, recording, {}, worn).fingerprint).toBe(battle.fingerprint);
    expect(replay(forestEdge, 5, battle.ranks, recording).fingerprint).not.toBe(battle.fingerprint);
  });
});

describe('force', () => {
  it('raises the damage of attacks and powers', () => {
    expect(strikeOf('hibana', 'force')).toBe(raised(strikeOf('hibana'), 8));
    expect(lostBy(unleashOnLone('hibana', 'force'))).toBe(raised(lostBy(unleashOnLone('hibana')), 8));
  });
});

describe('vivacity', () => {
  it('shortens the wait between two attacks', () => {
    for (const dragon of ['shizuku', 'hayate', 'ryusei'] as const) {
      const ratio = attacksDuring(dragon, 'vivacity', LONG).total / attacksDuring(dragon, undefined, LONG).total;
      expect(ratio).toBeGreaterThan(1.06);
      expect(ratio).toBeLessThan(1.09);
    }
  });

  it('still helps next to tsukikage', () => {
    for (const dragon of ['shizuku', 'tsurara', 'ryusei'] as const) {
      const ratio = attacksDuring(dragon, 'vivacity', LONG, 'tsukikage').total / attacksDuring(dragon, undefined, LONG, 'tsukikage').total;
      expect(ratio).toBeGreaterThan(1.04);
    }
  });
});

describe('economy', () => {
  it('lowers the cost of the power', () => {
    const costs = (['okibi', 'suigin', 'kurayami'] as const).map((dragon) => powerCostOf({ level: forestEdge, souls: { [dragon]: 'economy' } }, dragon));
    expect(costs).toEqual([8, 18, 25]);
  });

  it('spends the lowered cost', () => {
    const battle = souledField({ okibi: 'economy' }, ['soldier', 1]);
    advanceTo(battle, LONE);
    wait(battle, 1, put('okibi', beside(3)));
    const energy = battle.energy[0]!;
    wait(battle, 1, unleash('okibi'));
    expect(battle.energy[0]).toBe(energy - 8);
  });
});

describe('mist', () => {
  it('makes attacks slow the enemy', () => {
    expect(strikeLone('hibana', 'mist')).toMatchObject({ slowPercent: 20, slowTicks: 40 });
    expect(strikeLone('hibana').slowTicks).toBe(0);
  });

  it('adds up with the bubbles of shizuku', () => {
    expect(strikeLone('shizuku', 'mist').slowPercent).toBe(dragons.shizuku.slow!.percent + 20);
  });

  it('leaves powers unchanged', () => {
    expect(unleashOnLone('hibana', 'mist').slowTicks).toBe(0);
    expect(unleashOnLone('shizuku', 'mist').slowPercent).toBe(dragons.shizuku.power.slow!.percent);
  });
});

describe('wisdom', () => {
  it('changes nothing in a battle', () => {
    const plan = careful(forestEdge, 5);
    const wise = recordPlan(forestEdge, 5, plan, { powers: true, souls: { okibi: 'wisdom' } }).battle;
    expect(wise.fingerprint).toBe(recordPlan(forestEdge, 5, plan, { powers: true }).battle.fingerprint);
  });
});

describe('piercing', () => {
  it('ignores a part of the armor', () => {
    const full = dragons.hibana.damage * HEALTH_UNIT;
    expect(strikeOf('hibana', undefined, 'bearer')).toBe(Math.trunc((full * 50) / 100));
    const sharp = raised(full, souls.piercing.damage!);
    expect(strikeOf('hibana', 'piercing', 'bearer')).toBe(Math.trunc((sharp * 75) / 100));
    expect(strikeOf('hibana', 'piercing')).toBe(sharp);
  });

  it('also serves thorns', () => {
    const lost = (soul?: SoulId): number => {
      const battle = souledField(wearing('wakaba', soul), ['bearer', 1]);
      const enemy = advanceTo(battle, LONE);
      wait(battle, 40, put('wakaba', beside(3)));
      return lostBy(enemy);
    };
    expect(lost('piercing')).toBeGreaterThan(lost());
  });
});

describe('huntress', () => {
  it('hurts runners and gliders more', () => {
    for (const kind of ['runner', 'glider'] as const) expect(strikeOf('hibana', 'huntress', kind)).toBe(raised(strikeOf('hibana', undefined, kind), PREY));
    expect(strikeOf('hibana', 'huntress')).toBe(strikeOf('hibana'));
  });

  it('counts for a hit that ignores armor and for falling rocks', () => {
    expect(strikeOf('kurogane', 'huntress', 'runner')).toBe(raised(strikeOf('kurogane', undefined, 'runner'), PREY));
    const crushed = (soul?: SoulId): number => {
      const battle = souledField(wearing('kurogane', soul), ['glider', 1]);
      const enemy = advanceTo(battle, LONE);
      wait(battle, 1, put('kurogane', beside(3)));
      wait(battle, 1, unleash('kurogane'));
      battle.dragons[0]!.cooldown = 1_000_000;
      const { health } = enemy;
      wait(battle, dragons.kurogane.power.rocks!.delay + 2);
      return health - enemy.health;
    };
    expect(crushed()).toBeGreaterThan(0);
    expect(crushed('huntress')).toBe(raised(crushed(), PREY));
  });

  it('counts for the ghosts of gaikotsu', () => {
    const haunted = (soul?: SoulId): number => {
      const battle = souledField(wearing('gaikotsu', soul), ['soldier', 1], ['runner', 1, 1]);
      wait(battle, 1, put('gaikotsu', beside(4)));
      while (!battle.enemies.some(({ kind, progress }) => kind === 'runner' && progress >= 3500)) step(battle, []);
      battle.dragons[0]!.cooldown = 1_000_000;
      const runner = battle.enemies.find(({ kind }) => kind === 'runner')!;
      const soldier = battle.enemies.find(({ kind }) => kind === 'soldier')!;
      soldier.progress = 4500;
      soldier.health = 0;
      runner.health = runner.maxHealth;
      wait(battle, 25);
      return lostBy(runner);
    };
    expect(haunted()).toBeGreaterThan(0);
    expect(haunted('huntress')).toBe(raised(haunted(), PREY));
  });

  it('also hurts them more with a burn or a poison', () => {
    expect(strikeLone('okibi', 'huntress', 'runner').burnDamage).toBe(raised(strikeLone('okibi', undefined, 'runner').burnDamage, PREY));
    expect(strikeLone('dokunuma', 'huntress', 'runner').poisonDamage).toBe(raised(strikeLone('dokunuma', undefined, 'runner').poisonDamage, PREY));
  });
});

describe('harvest', () => {
  function energyFrom(soul: SoulId | undefined, kind: EnemyKind, column: number, count: number): number {
    const battle = souledField(wearing('kurogane', soul), [kind, count, 4]);
    wait(battle, 1, put('kurogane', beside(6)));
    battle.dragons[0]!.cooldown = 1_000_000;
    const energy = battle.energy[0]!;
    while (battle.status === 'running') {
      for (const enemy of battle.enemies) if (enemy.progress >= column * 1000) enemy.health = 0;
      step(battle, []);
    }
    return battle.energy[0]! - energy;
  }

  it('sometimes gives one more energy', () => {
    const extra = energyFrom('harvest', 'soldier', 6, 1000) - energyFrom(undefined, 'soldier', 6, 1000);
    expect(extra / 1000).toBeGreaterThan(souls.harvest.gleaning! / 100 - 0.04);
    expect(extra / 1000).toBeLessThan(souls.harvest.gleaning! / 100 + 0.04);
  });

  it('gives nothing while the dragon is held in a net', () => {
    const gained = (held: number): number => {
      const battle = souledField({ kurogane: 'harvest' }, ['soldier', 400, 1]);
      wait(battle, 1, put('kurogane', beside(6)));
      let bonus = 0;
      while (battle.status === 'running') {
        battle.dragons[0]!.held = held;
        battle.dragons[0]!.cooldown = 1_000_000;
        for (const enemy of battle.enemies) if (enemy.progress >= 6000) enemy.health = 0;
        for (const event of step(battle, [])) if (event.type === 'death') bonus += event.energy[0]! - 1;
      }
      return bonus;
    };
    expect(gained(0)).toBeGreaterThan(0);
    expect(gained(50)).toBe(0);
  });

  it('needs an enemy within reach', () => {
    expect(energyFrom('harvest', 'soldier', 2, 200)).toBe(energyFrom(undefined, 'soldier', 2, 200));
  });
});

describe('embers', () => {
  it('burns for a share of the damage', () => {
    const { burnDamage, burnTicks } = strikeLone('ryusei', 'embers');
    const share = (dragons.ryusei.damage * HEALTH_UNIT * EMBERS) / 100;
    expect(burnTicks).toBe(60);
    expect(Math.abs(burnDamage * burnTicks - share)).toBeLessThanOrEqual(60);
  });

  it('feeds the fire of okibi', () => {
    const usual = strikeLone('okibi').burnDamage;
    expect(strikeLone('okibi', 'embers').burnDamage).toBe(usual + Math.trunc((dragons.okibi.damage * EMBERS) / 60));
  });

  it('burns harder with a stronger strike', () => {
    const eruption = (attacks: number): number => {
      const battle = souledField({ kazan: 'embers' }, ['colossus', 1]);
      const enemy = advanceTo(battle, LONE);
      wait(battle, 1, put('kazan', beside(3)));
      Object.assign(battle.dragons[0]!, { cooldown: 0, attacks });
      wait(battle, 1);
      return enemy.burnDamage;
    };
    const usual = dragons.kazan.burn!.damage * HEALTH_UNIT;
    expect(eruption(dragons.kazan.rhythm!.every - 1)).toBe(usual + Math.trunc((dragons.kazan.rhythm!.damage! * EMBERS) / 60));
    expect(eruption(0)).toBe(usual + Math.trunc((dragons.kazan.damage * EMBERS) / 60));
  });

  it('sharpens the thorns of wakaba instead, since her strike does not hurt', () => {
    expect(thornsWith('embers').zone).toBe(raised(thornsWith().zone, EMBERS));
    expect(thornsWith('embers').burnTicks).toBe(0);
  });

  it('leaves powers unchanged', () => {
    expect(unleashOnLone('hibana', 'embers').burnTicks).toBe(0);
  });
});

describe('spyglass', () => {
  it('sees one cell further', () => {
    for (const dragon of dragonIds.filter((id) => suits('spyglass', id))) {
      expect(rangeOf({ level: forestEdge, souls: { [dragon]: 'spyglass' } }, dragon, beside(3))).toBe(dragons[dragon].range + 1);
    }
  });

  it('carries the song of tsukikage further', () => {
    const paceAt = (worn: Souls): number => {
      const battle = souledField(worn, ['soldier', 1]);
      wait(battle, 1, put('tsukikage', beside(3)));
      wait(battle, 1, put('hibana', beside(3 + dragons.tsukikage.range + 1)));
      return paceOf(battle, battle.dragons[1]!);
    };
    expect(paceAt({})).toBe(PACE);
    expect(paceAt({ tsukikage: 'spyglass' })).toBe(PACE + dragons.tsukikage.aura!);
  });

  it('hits an enemy that was out of reach', () => {
    const hits = (soul?: SoulId): boolean => {
      const battle = souledField(wearing('okibi', soul), ['soldier', 1]);
      advanceTo(battle, 3000);
      wait(battle, 1, put('okibi', beside(6)));
      return wait(battle, 12).some(({ type }) => type === 'attack');
    };
    expect(hits()).toBe(false);
    expect(hits('spyglass')).toBe(true);
  });
});

describe('fury', () => {
  it('doubles some attacks and tells which', () => {
    const { fierce, total } = attacksDuring('shizuku', 'fury', LONG);
    expect(fierce / total).toBeGreaterThan(souls.fury.doubling! / 100 - 0.04);
    expect(fierce / total).toBeLessThan(souls.fury.doubling! / 100 + 0.04);
    expect(attacksDuring('shizuku', undefined, LONG).fierce).toBe(0);
  });

  it('deals exactly twice the damage', () => {
    const battle = souledField({ hibana: 'fury' }, ['colossus', 1]);
    const enemy = advanceTo(battle, LONE);
    wait(battle, 1, put('hibana', beside(3)));
    const losses = new Set<number>();
    while (losses.size < 2) {
      battle.dragons[0]!.cooldown = 0;
      enemy.health = enemy.maxHealth;
      enemy.progress = LONE;
      step(battle, []);
      losses.add(lostBy(enemy));
    }
    const usual = strikeOf('hibana', undefined, 'colossus');
    expect([...losses].sort((a, b) => a - b)).toEqual([usual, 2 * usual]);
  });
});

describe('fury on dragons that do not hurt at once', () => {
  function firstFierce(dragon: DragonId): { battle: Battle; enemy: Enemy } {
    const battle = souledField({ [dragon]: 'fury' }, ['colossus', 1]);
    const enemy = advanceTo(battle, LONE);
    wait(battle, 1, put(dragon, beside(3)));
    for (;;) {
      battle.zones = [];
      battle.dragons[0]!.cooldown = 0;
      Object.assign(enemy, { progress: LONE, health: enemy.maxHealth, poisonTicks: 0, poisonStacks: 0, burnTicks: 0, burnDamage: 0 });
      if (step(battle, []).some((event) => event.type === 'attack' && event.fierce)) return { battle, enemy };
    }
  }

  it('doubles the thorns of wakaba', () => {
    expect(firstFierce('wakaba').battle.zones[0]!.damage).toBe(2 * thornsWith().zone);
  });

  it('doubles the poison of dokunuma and the fire of okibi', () => {
    expect(firstFierce('dokunuma').enemy.poisonStacks).toBe(2 * dragons.dokunuma.poison!.stacks);
    expect(firstFierce('okibi').enemy.burnDamage).toBe(2 * strikeLone('okibi').burnDamage);
  });

  it('is rolled apart for each dragon', () => {
    const battle = souledField({ hibana: 'fury', hayate: 'fury' }, ['colossus', 1]);
    const enemy = advanceTo(battle, LONE);
    wait(battle, 1, put('hibana', beside(3)));
    wait(battle, 1, put('hayate', beside(4)));
    let either = 0;
    let both = 0;
    for (let i = 0; i < 1000; i++) {
      for (const placed of battle.dragons) placed.cooldown = 0;
      Object.assign(enemy, { progress: LONE, health: enemy.maxHealth });
      const fierce = step(battle, []).filter((event) => event.type === 'attack' && event.fierce).length;
      if (fierce > 0) either += 1;
      if (fierce === 2) both += 1;
    }
    const chance = souls.fury.doubling! / 100;
    expect(Math.abs(either / 1000 - (1 - (1 - chance) ** 2))).toBeLessThan(0.05);
    expect(Math.abs(both / 1000 - chance ** 2)).toBeLessThan(0.04);
  });
});

describe('slayer', () => {
  it('hurts everyone a little more, and the biggest much more', () => {
    expect(strikeOf('hibana', 'slayer')).toBe(raised(strikeOf('hibana'), souls.slayer.damage!));
    for (const kind of ['colossus', 'huntsman', 'apothecary'] as const) expect(strikeOf('hibana', 'slayer', kind)).toBe(raised(raised(strikeOf('hibana', undefined, kind), souls.slayer.damage!), souls.slayer.prey!.damage));
  });
});

describe('twin', () => {
  it('sometimes attacks again at once', () => {
    for (const dragon of ['ryusei', 'hibana', 'nichirin'] as const) {
      const ratio = attacksDuring(dragon, 'twin', 12 * LONG).total / attacksDuring(dragon, undefined, 12 * LONG).total;
      expect(ratio).toBeGreaterThan(1.2);
      expect(ratio).toBeLessThan(1.54);
    }
  });

  it('strikes twice within three ticks', () => {
    const battle = souledField({ ryusei: 'twin' }, ['colossus', 1]);
    const enemy = advanceTo(battle, LONE);
    wait(battle, 1, put('ryusei', beside(3)));
    const times: number[] = [];
    while (times.length < 40) {
      Object.assign(enemy, { progress: LONE, health: enemy.maxHealth });
      if (step(battle, []).some(({ type }) => type === 'attack')) times.push(battle.tick);
    }
    const waits = new Set(times.slice(1).map((tick, i) => tick - times[i]!));
    expect([...waits].sort((a, b) => a - b)).toEqual([3, dragons.ryusei.cooldown + 1]);
  });
});

describe('pack', () => {
  function strikeAmong(...friends: number[]): number {
    const battle = souledField({ hibana: 'pack' }, ['soldier', 1]);
    const enemy = advanceTo(battle, LONE);
    const others = dragonIds.filter((id) => id !== 'hibana' && !dragons[id].holds);
    friends.forEach((column, i) => wait(battle, 1, put(others[i]!, fromOffset(column, 0))));
    wait(battle, 1, put('hibana', fromOffset(3, 1)));
    for (const placed of battle.dragons) placed.cooldown = placed.id === 'hibana' ? 0 : 1_000_000;
    enemy.health = enemy.maxHealth;
    wait(battle, 1);
    return lostBy(enemy);
  }

  it('grows with the dragons within two cells', () => {
    const alone = strikeOf('hibana');
    expect(strikeAmong()).toBe(alone);
    const { damage } = souls.pack.pack!;
    expect(strikeAmong(3)).toBe(raised(alone, damage));
    expect(strikeAmong(2, 3, 4)).toBe(raised(alone, 3 * damage));
    expect(strikeAmong(3, 9)).toBe(raised(alone, damage));
  });
});

describe('ryujin', () => {
  it('is worth five fusions and a little more, for every dragon', () => {
    for (const dragon of dragonIds) {
      expect(fusionsOf({ fusions: {}, souls: { [dragon]: 'ryujin' } }, dragon)).toBe(MAX_FUSIONS);
      expect(Math.abs(lostBy(strikeLone(dragon, 'ryujin')) - raised(lostBy(strikeLone(dragon, undefined, 'soldier', MAX_FUSIONS)), souls.ryujin.damage!))).toBeLessThanOrEqual(1);
    }
  });

  it('goes beyond a fully fused dragon', () => {
    for (const dragon of dragonIds) {
      const beyond = lostBy(strikeLone(dragon, 'ryujin', 'colossus', MAX_FUSIONS));
      const plain = lostBy(strikeLone(dragon, undefined, 'colossus'));
      expect(Math.abs(beyond - raised(2 * plain, souls.ryujin.damage!))).toBeLessThanOrEqual(3);
    }
  });

  it('pushes each ability as far again', () => {
    const beyond = 2 * MAX_FUSIONS;
    expect(fusedDragon('ishigaki', beyond).holds).toBe(6);
    expect(fusedDragon('shizuku', beyond).slow!.percent).toBe(55);
    expect(fusedDragon('hayate', beyond).rhythm!.push).toBe(3000);
    expect(fusedDragon('tsurara', beyond).rhythm!.stun).toBe(40);
    expect(fusedDragon('tsukikage', beyond).aura).toBe(35);
    expect(fusedDragon('shikkoku', beyond).executes).toBe(24);
    expect(fusedDragon('kodama', beyond).harvest).toBe(3);
    expect(fusedDragon('gaikotsu', beyond).haunting!.ticks).toBe(280);
    expect(fusedDragon('kurayami', beyond).rhythm!.push).toBe(7000);
  });

  it('makes ishigaki hold more enemies', () => {
    const held = (worn: Souls): number => {
      const battle = souledField(worn, ['soldier', 6, 10]);
      wait(battle, 1, put('ishigaki', row[4]!));
      battle.dragons[0]!.cooldown = 1_000_000;
      wait(battle, 260);
      return battle.enemies.filter(({ heldBy }) => heldBy === 'ishigaki').length;
    };
    expect(held({})).toBe(2);
    expect(held({ ishigaki: 'ryujin' })).toBe(4);
  });
});

it('gives the giants their names', () => {
  expect(souls.slayer.prey!.kinds.every((kind) => enemies[kind].heavy || enemies[kind].steady)).toBe(true);
});
