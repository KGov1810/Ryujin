import { describe, expect, it } from 'vitest';
import { canUnleash, costOf, createBattle, dragonIds, dragons, dragonsOfRarity, enemies, energyOf, HEALTH_UNIT, MAX_FUSIONS, NET, powerCostOf, powerTargets, rarities, rechargeOf, sameRank, step, TICKS_PER_SECOND } from '../src/index.ts';
import type { Battle, BattleEvent, DragonId, Enemy, EnemyKind, Level, PowerCheck } from '../src/index.ts';
import { advanceTo, beside, field, fusedField, lostBy, put, road, row, unleash, wait } from './field.ts';

const LONE = 3000;
const NEVER = 1_000_000;

type Of<T extends BattleEvent['type']> = Extract<BattleEvent, { type: T }>;
const eventsOf = <T extends BattleEvent['type']>(events: BattleEvent[], type: T): Of<T>[] => events.filter((event): event is Of<T> => event.type === type);
const only = (battle: Battle, kind: EnemyKind): Enemy => battle.enemies.find((enemy) => enemy.kind === kind)!;
const placedOf = (battle: Battle, dragon: DragonId) => battle.dragons.find(({ id }) => id === dragon)!;
const silence = (battle: Battle): void => battle.dragons.forEach((placed) => (placed.cooldown = NEVER));

function face(battle: Battle, dragon: DragonId, column = 3, at = LONE): Enemy {
  const enemy = advanceTo(battle, at);
  wait(battle, 1, put(dragon, beside(column)));
  battle.dragons.at(-1)!.cooldown = 0;
  return enemy;
}

const lossTo = (dragon: DragonId, fusions = 0, kind: EnemyKind = 'colossus'): number => {
  const battle = fusedField(fusions, [kind, 1]);
  const enemy = face(battle, dragon);
  wait(battle, 1);
  return lostBy(enemy);
};

const fusedRatio = (dragon: DragonId, fusions: number): number => lossTo(dragon, fusions) / lossTo(dragon);

describe('the forty dragons', () => {
  it('are shared between the five rarities', () => {
    expect(dragonIds).toHaveLength(40);
    expect(rarities.map((rarity) => dragonsOfRarity(rarity).length)).toEqual([9, 9, 10, 7, 5]);
  });
});

describe('kinoko', () => {
  it('leaves spores that burst on the neighbours when their bearer dies', () => {
    const battle = field(['soldier', 2]);
    const first = face(battle, 'kinoko');
    const second = battle.enemies[1]!;
    first.health = second.health - 1;
    wait(battle, 1);
    silence(battle);
    expect([first.spores?.dragon, second.spores]).toEqual(['kinoko', null]);
    second.progress = first.progress;
    first.health = 0;
    const [burst] = eventsOf(wait(battle, 1), 'impact');
    expect(burst).toMatchObject({ kind: 'spore', dragon: 'kinoko', targets: [second.id] });
    expect(lostBy(second)).toBe(dragons.kinoko.spores!.damage * HEALTH_UNIT);
  });

  it('keeps them three seconds only', () => {
    const battle = field(['colossus', 1]);
    const enemy = face(battle, 'kinoko');
    wait(battle, 1);
    silence(battle);
    wait(battle, 3 * TICKS_PER_SECOND - 1);
    expect(enemy.spores).not.toBeNull();
    wait(battle, 1);
    expect(enemy.spores).toBeNull();
  });

  it('starts a chain when a burst kills another bearer', () => {
    const battle = field(['soldier', 3]);
    advanceTo(battle, 6000);
    wait(battle, 1, put('kinoko', beside(5)), unleash('kinoko'));
    silence(battle);
    const [first, second, third] = battle.enemies as [Enemy, Enemy, Enemy];
    expect([first, second, third].every(({ spores }) => spores)).toBe(true);
    for (const enemy of battle.enemies) enemy.progress = 6000;
    first.health = 0;
    second.health = 1;
    third.health = 3 * dragons.kinoko.power.spores!.damage * HEALTH_UNIT;
    const bursts = eventsOf(wait(battle, 1), 'impact');
    expect(bursts.map(({ kind }) => kind)).toEqual(['spore', 'spore']);
    expect(battle.enemies.map(({ id }) => id)).toEqual([third.id]);
    expect(third.health).toBe(dragons.kinoko.power.spores!.damage * HEALTH_UNIT);
  });

  it('bursts half as hard again once fused', () => {
    const strength = (fusions: number): number => {
      const battle = fusedField(fusions, ['colossus', 1]);
      const enemy = face(battle, 'kinoko');
      wait(battle, 1);
      return enemy.spores!.damage;
    };
    expect(strength(MAX_FUSIONS) / strength(0)).toBeCloseTo(1.5 * 1.5, 3);
  });
});

describe('kiba', () => {
  it('picks the enemy with the most health, not the most advanced', () => {
    const battle = field(['runner', 1], ['colossus', 1]);
    advanceTo(battle, LONE);
    only(battle, 'colossus').progress = 2600;
    wait(battle, 1, put('kiba', beside(3)));
    placedOf(battle, 'kiba').cooldown = 0;
    expect(eventsOf(wait(battle, 1), 'attack')[0]!.targets).toEqual([only(battle, 'colossus').id]);
  });

  it('bites harder while its prey has more than half of its health', () => {
    const lossAt = (percent: number): number => {
      const battle = field(['colossus', 1]);
      const enemy = face(battle, 'kiba');
      enemy.health = Math.trunc((enemy.maxHealth * percent) / 100);
      const before = enemy.health;
      wait(battle, 1);
      return before - enemy.health;
    };
    expect(lossAt(100)).toBe((dragons.kiba.damage * HEALTH_UNIT * 140) / 100);
    expect(lossAt(50)).toBe(dragons.kiba.damage * HEALTH_UNIT);
    expect(fusedRatio('kiba', MAX_FUSIONS)).toBeCloseTo((1.5 * 1.8) / 1.4, 3);
  });

  it('bites a single enemy with its power, the healthiest', () => {
    const battle = field(['soldier', 3], ['colossus', 1]);
    advanceTo(battle, LONE);
    wait(battle, 1, put('kiba', beside(3)));
    for (const enemy of battle.enemies) enemy.progress = LONE;
    silence(battle);
    expect(powerTargets(battle, 'kiba').map(({ enemy }) => enemy.kind)).toEqual(['colossus']);
    wait(battle, 1, unleash('kiba'));
    expect(lostBy(only(battle, 'colossus'))).toBe(dragons.kiba.power.damage * HEALTH_UNIT);
  });
});

describe('kumo', () => {
  const EVERY = dragons.kumo.wisps!.every!;

  it('spins a web every five seconds, up to three, up to five once fused', () => {
    const spun = (fusions: number, ticks: number): number => {
      const battle = fusedField(fusions, ['glider', 1]);
      wait(battle, 1, put('kumo', beside(8)));
      silence(battle);
      wait(battle, 10 + ticks);
      return battle.wisps.length;
    };
    expect([0, EVERY - 1, EVERY, 2 * EVERY, 3 * EVERY].map((ticks) => spun(0, ticks))).toEqual([1, 1, 2, 3, 3]);
    expect(spun(MAX_FUSIONS, 4 * EVERY)).toBe(5);
  });

  it('stops the first walker for a second and a half, and breaks', () => {
    const battle = field(['soldier', 2]);
    wait(battle, 12, put('kumo', beside(3)));
    silence(battle);
    placedOf(battle, 'kumo').trick = NEVER;
    const [web] = battle.wisps;
    expect(web!.hold).toBe(30);
    const first = battle.enemies[0]!;
    const caught: BattleEvent[] = [];
    while (caught.length === 0) caught.push(...eventsOf(step(battle, []), 'impact'));
    expect(caught[0]).toMatchObject({ kind: 'snare', dragon: 'kumo', targets: [first.id] });
    expect(battle.wisps).toEqual([]);
    const stopped = first.progress;
    wait(battle, 29);
    expect(first.progress).toBe(stopped);
    wait(battle, 2);
    expect(first.progress).toBeGreaterThan(stopped);
  });

  it('lets a berserker through and only slows a boss down', () => {
    const meet = (kind: EnemyKind): { enemy: Enemy; battle: Battle } => {
      const battle = field([kind, 1]);
      wait(battle, 12, put('kumo', beside(3)));
      silence(battle);
      placedOf(battle, 'kumo').trick = NEVER;
      const enemy = battle.enemies[0]!;
      while (enemy.progress < 3600) step(battle, []);
      return { enemy, battle };
    };
    expect(meet('berserker').battle.wisps).toHaveLength(1);
    const { enemy, battle } = meet('huntsman');
    expect(battle.wisps).toEqual([]);
    expect(enemy.stunTicks).toBe(0);
  });

  it('weaves six more along the road, and takes everything away when it leaves', () => {
    const battle = field(['soldier', 1]);
    wait(battle, 12, put('kumo', beside(3)));
    wait(battle, 1, unleash('kumo'));
    expect(battle.wisps.filter(({ isStrewn }) => isStrewn)).toHaveLength(6);
    wait(battle, 1, { type: 'retreat', dragon: 'kumo' });
    expect(battle.wisps).toEqual([]);
  });
});

describe('renge', () => {
  const restAfter = (ticks: number, columns: { okibi: number; renge?: number }, fusions = 0): number => {
    const battle = fusedField(fusions, ['soldier', 1]);
    wait(battle, 1, put('okibi', beside(columns.okibi)));
    if (columns.renge !== undefined) wait(battle, 1, put('renge', beside(columns.renge)));
    battle.recharge.okibi = 300;
    battle.recharge.renge = 300;
    wait(battle, ticks);
    return 300 - rechargeOf(battle, 'okibi');
  };

  it('lets the powers around her recharge 30 percent faster, 50 once fused', () => {
    expect(restAfter(100, { okibi: 6 })).toBe(100);
    expect(restAfter(100, { okibi: 6, renge: 8 })).toBe(130);
    expect(restAfter(100, { okibi: 6, renge: 9 })).toBe(100);
    expect(restAfter(100, { okibi: 6, renge: 8 }, MAX_FUSIONS)).toBe(150);
  });

  it('does not help herself', () => {
    const battle = field(['soldier', 1]);
    wait(battle, 1, put('renge', beside(6)));
    battle.recharge.renge = 300;
    wait(battle, 100);
    expect(rechargeOf(battle, 'renge')).toBe(200);
  });

  it('wakes the powers of all the others', () => {
    const battle = field(['soldier', 1]);
    wait(battle, 1, put('renge', beside(6)));
    expect(canUnleash(battle, 'renge')).toBe('empty');
    Object.assign(battle.recharge, { okibi: 300, sango: 50 });
    wait(battle, 1, unleash('renge'));
    expect([rechargeOf(battle, 'okibi'), rechargeOf(battle, 'sango')]).toEqual([179, 0]);
    expect(rechargeOf(battle, 'renge')).toBe(dragons.renge.power.recharge - 1);
  });
});

describe('mogura', () => {
  const swallowed = (battle: Battle, ticks: number): Of<'swallow'>[] => eventsOf(wait(battle, ticks), 'swallow');

  it('swallows the most advanced walker and spits it out four cells back', () => {
    const battle = field(['soldier', 2]);
    advanceTo(battle, 6000);
    battle.enemies[1]!.progress = 5000;
    const [first, second] = battle.enemies as [Enemy, Enemy];
    wait(battle, 1, put('mogura', beside(6)));
    silence(battle);
    placedOf(battle, 'mogura').trick = 0;
    const [from, still] = [first.progress, second.progress];
    const [event] = swallowed(battle, 1);
    expect(event).toMatchObject({ dragon: 'mogura', enemy: first.id });
    expect(first.progress).toBeLessThan(from - 3900);
    expect(second.progress).toBeGreaterThan(still);
    expect(swallowed(battle, 199)).toEqual([]);
  });

  it('cannot swallow a colossus, a boss, a berserker or a glider', () => {
    const battle = field(['colossus', 1], ['huntsman', 1], ['berserker', 1], ['glider', 1]);
    advanceTo(battle, 5000);
    for (const enemy of battle.enemies) enemy.progress = 5500;
    wait(battle, 1, put('mogura', beside(5)));
    silence(battle);
    placedOf(battle, 'mogura').trick = 0;
    expect(swallowed(battle, 5)).toEqual([]);
  });

  it('digs every seven seconds once fused', () => {
    const battle = fusedField(MAX_FUSIONS, ['soldier', 1]);
    advanceTo(battle, 6000);
    wait(battle, 1, put('mogura', beside(6)));
    silence(battle);
    placedOf(battle, 'mogura').trick = 0;
    wait(battle, 1);
    expect(placedOf(battle, 'mogura').trick).toBe(139);
  });
});

describe('taiko', () => {
  const troop = (fusions = 0): Battle => {
    const battle = fusedField(fusions, ['colossus', 2]);
    advanceTo(battle, 5000);
    for (const enemy of battle.enemies) enemy.progress = 5000;
    wait(battle, 1, put('taiko', beside(5)), put('shizuku', beside(6)));
    silence(battle);
    return battle;
  };
  const strikes = (battle: Battle, dragon: DragonId, times: number): BattleEvent[] =>
    Array.from({ length: times }).flatMap(() => {
      placedOf(battle, dragon).cooldown = 0;
      const events = wait(battle, 1);
      placedOf(battle, dragon).cooldown = NEVER;
      return events;
    });

  it('beats once every ten attacks around him, on everyone in reach', () => {
    const battle = troop();
    expect(eventsOf(strikes(battle, 'shizuku', 9), 'drum')).toEqual([]);
    const before = battle.enemies.map(lostBy);
    const [beat] = eventsOf(strikes(battle, 'shizuku', 1), 'drum');
    expect(beat!.targets.toSorted()).toEqual(battle.enemies.map(({ id }) => id).toSorted());
    expect(Math.min(...battle.enemies.map((enemy, i) => lostBy(enemy) - before[i]!))).toBe(dragons.taiko.drums!.damage * HEALTH_UNIT);
    expect(placedOf(battle, 'taiko').beats).toBe(0);
  });

  it('counts his own attacks, but not those of the dragons far away', () => {
    const battle = troop();
    strikes(battle, 'taiko', 3);
    expect(placedOf(battle, 'taiko').beats).toBe(3);
    wait(battle, 1, put('hayate', beside(8)));
    strikes(battle, 'hayate', 2);
    expect(placedOf(battle, 'taiko').beats).toBe(3);
  });

  it('beats every seven attacks once fused', () => {
    expect(eventsOf(strikes(troop(MAX_FUSIONS), 'shizuku', 7), 'drum')).toHaveLength(1);
  });

  it('rolls five beats in three seconds', () => {
    const battle = troop();
    const rolling = wait(battle, 3 * TICKS_PER_SECOND, unleash('taiko'));
    expect(eventsOf(rolling, 'drum')).toHaveLength(5);
    expect(eventsOf(wait(battle, 40), 'drum')).toEqual([]);
  });
});

describe('mamori', () => {
  const hunted = (kind: EnemyKind, fusions = 0): { battle: Battle; boss: Enemy } => {
    const battle = fusedField(fusions, [kind, 1]);
    const boss = advanceTo(battle, 1500);
    wait(battle, 1, put('okibi', beside(4)), put('mamori', beside(5)));
    silence(battle);
    return { battle, boss };
  };
  const act = (battle: Battle, boss: Enemy): BattleEvent[] => {
    const { net, vial, harpoon } = enemies[boss.kind];
    boss.born = battle.tick + 1 - (net ?? vial ?? harpoon)!.first;
    return wait(battle, 1);
  };

  it('keeps the net away from its neighbours, but not from itself', () => {
    const { battle, boss } = hunted('huntsman');
    expect(eventsOf(act(battle, boss), 'net')[0]!.dragon).toBe('mamori');
    expect(eventsOf(act(battle, boss), 'net')[0]!.dragon).toBe('okibi');
  });

  it('keeps the vials and the harpoons away too', () => {
    const vials = hunted('apothecary');
    expect(eventsOf(act(vials.battle, vials.boss), 'vial')[0]!.dragons).toEqual(['mamori']);
    const harpoons = hunted('harpooner');
    expect(eventsOf(act(harpoons.battle, harpoons.boss), 'harpoon')[0]!.dragon).toBe('mamori');
  });

  it('keeps its neighbours fighting under the tide', () => {
    const attacksWith = (column: number, fusions = 0): number => {
      const level: Level = { ...road([['colossus', 1]]), shoals: [beside(4)] };
      const battle = createBattle(level, 3, sameRank(dragonIds, 1), sameRank(dragonIds, fusions));
      wait(battle, 8, put('hibana', beside(4)), put('mamori', beside(column)));
      battle.tick = 359;
      battle.enemies[0]!.progress = 4000;
      placedOf(battle, 'hibana').cooldown = 0;
      return eventsOf(wait(battle, 5), 'attack').filter(({ dragon }) => dragon === 'hibana').length;
    };
    expect([5, 6, 8].map((column) => attacksWith(column))).toEqual([1, 0, 0]);
    expect(attacksWith(6, MAX_FUSIONS)).toBe(1);
  });

  it('frees everyone, then protects the whole team for eight seconds', () => {
    const { battle, boss } = hunted('huntsman');
    wait(battle, 1, put('hayate', beside(9)));
    placedOf(battle, 'hayate').held = NET.hold;
    placedOf(battle, 'okibi').dulled = 50;
    wait(battle, 1, unleash('mamori'));
    expect(battle.dragons.map(({ held, dulled }) => held + dulled)).toEqual([0, 0, 0]);
    expect(eventsOf(act(battle, boss), 'net')).toEqual([]);
    wait(battle, 8 * TICKS_PER_SECOND);
    expect(eventsOf(act(battle, boss), 'net')).toHaveLength(1);
  });
});

describe('goshiki', () => {
  const breathe = (fusions = 0): { enemy: Enemy; breath: number | undefined }[] =>
    Array.from({ length: 5 }, (_, attacks) => {
      const battle = fusedField(fusions, ['soldier', 3]);
      const enemy = face(battle, 'goshiki');
      placedOf(battle, 'goshiki').attacks = attacks;
      const [event] = eventsOf(wait(battle, 1), 'attack');
      return { enemy: { ...enemy, stunTicks: event!.targets.length }, breath: event!.breath };
    });
  const effects = ({ burnTicks, slowTicks, stunTicks: hit, poisonStacks, progress }: Enemy): boolean[] => [burnTicks > 0, slowTicks > 0, hit === 3, poisonStacks > 0, progress < LONE];

  it('changes breath with every attack: fire, ice, lightning, venom, wind', () => {
    const seen = breathe();
    expect(seen.map(({ breath }) => breath)).toEqual([0, 1, 2, 3, 4]);
    expect(seen.map(({ enemy }) => effects(enemy).indexOf(true))).toEqual([0, 1, 2, 3, 4]);
    expect(seen.every(({ enemy }) => effects(enemy).filter(Boolean).length === 1)).toBe(true);
  });

  it('mixes two breaths once fused', () => {
    expect(breathe(MAX_FUSIONS).map(({ enemy }) => effects(enemy).filter(Boolean).length)).toEqual([2, 2, 2, 2, 2]);
  });
});

describe('iai', () => {
  it('draws once every six seconds, four and a half once fused, through any armor', () => {
    const between = (fusions: number): number => {
      const battle = fusedField(fusions, ['colossus', 1]);
      const enemy = face(battle, 'iai');
      wait(battle, 1);
      let ticks = 0;
      while (eventsOf(step(battle, []), 'attack').length === 0) {
        enemy.progress = LONE;
        ticks += 1;
      }
      return ticks + 1;
    };
    expect([between(0), between(MAX_FUSIONS)]).toEqual([120, 90]);
    expect(lossTo('iai', 0, 'bearer')).toBe(lossTo('iai'));
  });
});

describe('kogane', () => {
  const lossWith = (energy: number, fusions = 0): number => {
    const battle = fusedField(fusions, ['colossus', 1]);
    const enemy = face(battle, 'kogane');
    battle.energy = [energy];
    wait(battle, 1);
    return lostBy(enemy);
  };

  it('hits 2 percent harder per energy kept, up to 80 percent, 120 once fused', () => {
    const plain = lossWith(0);
    expect(plain).toBe(dragons.kogane.damage * HEALTH_UNIT);
    expect([10, 40, 400].map((energy) => lossWith(energy) / plain)).toEqual([1.2, 1.8, 1.8]);
    expect(lossWith(400, MAX_FUSIONS) / lossWith(0, MAX_FUSIONS)).toBeCloseTo(2.2, 3);
  });

  it('turns the whole reserve into coins, ten at least', () => {
    const battle = field(['colossus', 2]);
    face(battle, 'kogane');
    silence(battle);
    battle.energy = [9];
    expect(canUnleash(battle, 'kogane')).toBe('energy');
    battle.energy = [25];
    const [power] = eventsOf(wait(battle, 1, unleash('kogane')), 'power');
    expect(power!.targets).toHaveLength(25);
    expect(energyOf(battle, 'kogane')).toBe(0);
    expect(battle.enemies.reduce((sum, enemy) => sum + lostBy(enemy), 0)).toBe(25 * dragons.kogane.power.damage * HEALTH_UNIT);
  });

  it('is echoed with the coins that were spent', () => {
    const battle = field(['colossus', 2]);
    face(battle, 'kogane');
    wait(battle, 1, put('kagami', beside(5)));
    silence(battle);
    battle.energy = [30];
    wait(battle, 1, unleash('kogane'));
    battle.energy = [100];
    const before = battle.enemies.reduce((sum, enemy) => sum + lostBy(enemy), 0);
    const [echo] = eventsOf(wait(battle, 1, unleash('kagami')), 'power');
    expect(echo!.targets).toHaveLength(30);
    expect(energyOf(battle, 'kagami')).toBe(100 - powerCostOf(battle, 'kagami'));
    expect(battle.enemies.reduce((sum, enemy) => sum + lostBy(enemy), 0) - before).toBe(30 * dragons.kogane.power.damage * 0.6 * HEALTH_UNIT);
  });
});

describe('toki', () => {
  const wound = (kind: EnemyKind, fusions = 0): { battle: Battle; enemy: Enemy; past: number } => {
    const battle = fusedField(fusions, [kind, 1]);
    const enemy = advanceTo(battle, 5000);
    const past = enemy.progress;
    wait(battle, 1, put('toki', beside(6)));
    silence(battle);
    placedOf(battle, 'toki').trick = NEVER;
    return { battle, enemy, past };
  };

  it('sends the enemies back where they were three seconds earlier, five once fused', () => {
    for (const [fusions, seconds] of [[0, 3], [MAX_FUSIONS, 5]] as const) {
      const { battle, enemy } = wound('soldier', fusions);
      wait(battle, seconds * TICKS_PER_SECOND);
      placedOf(battle, 'toki').trick = 0;
      const now = enemy.progress;
      const [event] = eventsOf(wait(battle, 1), 'rewind');
      expect(event!.targets).toEqual([enemy.id]);
      expect(Math.abs(now - enemy.progress - seconds * TICKS_PER_SECOND * enemies.soldier.speed)).toBeLessThanOrEqual(4 * enemies.soldier.speed);
      expect(placedOf(battle, 'toki').trick).toBe(299);
    }
  });

  it('waits until an enemy has spent that time in his reach', () => {
    const battle = field(['soldier', 1]);
    wait(battle, 1, put('toki', beside(8)));
    silence(battle);
    const events: Of<'rewind'>[] = [];
    while (events.length === 0) events.push(...eventsOf(step(battle, []), 'rewind'));
    const [event] = events;
    expect(event!.at[0]!.x).toBeGreaterThanOrEqual(0);
    expect(battle.enemies[0]!.progress).toBeGreaterThanOrEqual(3500);
  });

  it('sends a boss back half as far, and a berserker not at all', () => {
    const { battle, enemy } = wound('huntsman');
    wait(battle, 60);
    placedOf(battle, 'toki').trick = 0;
    const now = enemy.progress;
    wait(battle, 1);
    expect(Math.abs(now - enemy.progress - 30 * enemies.huntsman.speed)).toBeLessThanOrEqual(3 * enemies.huntsman.speed);
    const brave = wound('berserker');
    wait(brave.battle, 60);
    placedOf(brave.battle, 'toki').trick = 0;
    expect(eventsOf(wait(brave.battle, 3), 'rewind')).toEqual([]);
  });

  it('stops the whole map for four seconds, and a boss for two', () => {
    const battle = field(['soldier', 2], ['huntsman', 1]);
    advanceTo(battle, LONE);
    wait(battle, 1, put('toki', beside(12)));
    silence(battle);
    wait(battle, 1, unleash('toki'));
    const [soldier, boss] = [battle.enemies[0]!, only(battle, 'huntsman')];
    const from = [soldier.progress, boss.progress];
    wait(battle, 38);
    expect([soldier.progress, boss.progress]).toEqual(from);
    wait(battle, 39);
    expect(soldier.progress).toBe(from[0]);
    expect(boss.progress).toBeGreaterThan(from[1]!);
    wait(battle, 3);
    expect(soldier.progress).toBeGreaterThan(from[0]!);
  });

  it('keeps its power when nobody is left to stop', () => {
    const facing = (kind: EnemyKind, swayed: number): PowerCheck => {
      const battle = field([kind, 1]);
      Object.assign(advanceTo(battle, LONE), { swayed });
      wait(battle, 1, put('toki', beside(12)));
      return canUnleash(battle, 'toki');
    };
    expect([facing('soldier', 0), facing('soldier', 1), facing('huntsman', 1)]).toEqual(['ok', 'ok', 'ok']);
    expect([facing('soldier', 2), facing('huntsman', 2), facing('berserker', 0)]).toEqual(['empty', 'empty', 'empty']);
  });
});

describe('suzaku', () => {
  const lastStand = (kind: EnemyKind, fusions = 0): Battle => {
    const battle = fusedField(fusions, [kind, 2, 60]);
    wait(battle, 1, put('suzaku', beside(2)));
    silence(battle);
    wait(battle, 100);
    battle.lives = 1;
    battle.enemies[0]!.progress = 1000 * (row.length + 1);
    return battle;
  };

  it('lights the shrine again once, with five lives, ten once fused', () => {
    for (const [fusions, lives] of [[0, 5], [MAX_FUSIONS, 10]] as const) {
      const battle = lastStand('soldier', fusions);
      const events: BattleEvent[] = [];
      while (eventsOf(events, 'leak').length === 0) events.push(...step(battle, []));
      expect(eventsOf(events, 'revive')).toEqual([{ type: 'revive', dragon: 'suzaku' }]);
      expect([battle.status, battle.lives]).toEqual(['running', lives]);
      battle.lives = 1;
      battle.enemies[0]!.progress = 1000 * (row.length + 1);
      while (battle.status === 'running') step(battle, []);
      expect(battle.status).toBe('lost');
    }
  });

  it('cannot save the shrine from a boss', () => {
    const battle = lastStand('huntsman');
    while (battle.status === 'running') step(battle, []);
    expect(battle.status).toBe('lost');
  });

  it('burns the whole map and gives two lives back, never more than at the start', () => {
    const battle = field(['soldier', 3]);
    advanceTo(battle, 2000);
    wait(battle, 1, put('suzaku', beside(12)));
    battle.lives = battle.level.lives - 1;
    const events = wait(battle, 1, unleash('suzaku'));
    expect(battle.lives).toBe(battle.level.lives);
    expect(eventsOf(events, 'mend')).toHaveLength(1);
    expect(battle.enemies.every(({ burnTicks }) => burnTicks > 90)).toBe(true);
  });
});

describe('the price of a dragon', () => {
  it('is the one of its card', () => {
    const battle = field(['soldier', 1]);
    for (const id of dragonIds) expect(costOf(battle, id), id).toBe(dragons[id].cost);
  });
});
