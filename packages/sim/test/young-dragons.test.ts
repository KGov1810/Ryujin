import { describe, expect, it } from 'vitest';
import { canUnleash, dragonIds, dragons, dragonsOfRarity, enemies, HEALTH_UNIT, isDiving, isSummonable, MAX_FUSIONS, oddsOf, rarities, sameHex, SHELL, step, summonableIds, TICKS_PER_SECOND, toPlane } from '../src/index.ts';
import type { Battle, BattleEvent, DragonId, Enemy, EnemyKind } from '../src/index.ts';
import { advanceTo, beside, field, fusedField, lostBy, put, unleash, wait } from './field.ts';

const YOUNG = ['tsubame', 'sabi', 'hotaru', 'kitsunebi', 'tatsuko', 'ibuki', 'kagami', 'enishi'] as const;
const LONE = 3000;

type Strike = Extract<BattleEvent, { targets: number[] }>;
const strikeOf = (events: BattleEvent[], dragon: DragonId): Strike | undefined => events.find((event): event is Strike => event.type === 'attack' && event.dragon === dragon);
const powerOf = (events: BattleEvent[]): Strike => events.find((event): event is Strike => event.type === 'power')!;
const only = (battle: Battle, kind: EnemyKind): Enemy => battle.enemies.find((enemy) => enemy.kind === kind)!;

function face(battle: Battle, dragon: DragonId, at = LONE): Enemy {
  const enemy = advanceTo(battle, at);
  wait(battle, 1, put(dragon, beside(3)));
  battle.dragons.at(-1)!.cooldown = 0;
  return enemy;
}

describe('the young dragons', () => {
  it('wait outside the summons, and leave the odds as they were', () => {
    expect(YOUNG.some(isSummonable)).toBe(false);
    expect(summonableIds).toHaveLength(20);
    expect(rarities.map((rarity) => dragonsOfRarity(rarity).length)).toEqual([6, 5, 4, 3, 2]);
    expect(dragonIds).toHaveLength(28);
    expect(YOUNG.map(oddsOf)).toEqual(YOUNG.map(() => 0));
    expect(dragonIds.reduce((sum, id) => sum + oddsOf(id), 0)).toBeCloseTo(1);
  });
});

describe('tsubame', () => {
  it('strikes the flying enemies first, and harder', () => {
    const battle = field(['colossus', 1], ['glider', 1]);
    advanceTo(battle, LONE);
    only(battle, 'glider').progress = 2500;
    const glider = only(battle, 'glider');
    const colossus = only(battle, 'colossus');
    wait(battle, 1, put('tsubame', beside(3)));
    battle.dragons[0]!.cooldown = 0;
    expect(strikeOf(wait(battle, 1), 'tsubame')!.targets).toEqual([glider.id]);
    expect(lostBy(glider)).toBe(dragons.tsubame.damage * HEALTH_UNIT * 1.6);
    glider.health = 0;
    wait(battle, 1);
    battle.dragons[0]!.cooldown = 0;
    wait(battle, 1);
    expect(lostBy(colossus)).toBe(dragons.tsubame.damage * HEALTH_UNIT);
  });

  it('hits them up to 120 percent harder once fused', () => {
    const [plain, fused] = [0, MAX_FUSIONS].map((fusions) => {
      const battle = fusedField(fusions, ['glider', 1]);
      const glider = face(battle, 'tsubame');
      wait(battle, 1);
      return lostBy(glider);
    });
    expect(fused! / plain!).toBeCloseTo((2.2 * 1.5) / 1.6, 3);
  });

  it('dives on every flying enemy of the map, and stops them for two seconds', () => {
    const battle = field(['soldier', 3], ['glider', 4]);
    advanceTo(battle, 2000);
    wait(battle, 1, put('tsubame', beside(12)));
    const { targets } = powerOf(wait(battle, 1, unleash('tsubame')));
    const gliders = battle.enemies.filter(({ kind }) => kind === 'glider');
    expect(targets.toSorted()).toEqual(gliders.map(({ id }) => id).toSorted());
    const from = gliders.map(({ progress }) => progress);
    wait(battle, 2 * TICKS_PER_SECOND - 2);
    expect(gliders.map(({ progress }) => progress)).toEqual(from);
    wait(battle, 4);
    expect(gliders.every(({ progress }, i) => progress > from[i]!)).toBe(true);
  });

  it('falls back on the three most advanced enemies when the sky is empty', () => {
    const battle = field(['soldier', 6]);
    advanceTo(battle, 2000);
    wait(battle, 1, put('tsubame', beside(12)));
    const leaders = battle.enemies.toSorted((a, b) => b.progress - a.progress).slice(0, 3).map(({ id }) => id);
    expect(powerOf(wait(battle, 1, unleash('tsubame'))).targets).toEqual(leaders);
  });
});

describe('sabi', () => {
  const hitsUntilBare = (fusions: number, kind: EnemyKind, isBare: (enemy: Enemy) => boolean): number => {
    const battle = fusedField(fusions, [kind, 1]);
    const enemy = face(battle, 'sabi');
    let hits = 0;
    while (!isBare(enemy)) {
      battle.dragons[0]!.cooldown = 0;
      wait(battle, 1);
      enemy.progress = LONE;
      hits += 1;
    }
    return hits;
  };

  it('eats the armor in five strikes, and a shell in two, faster once fused', () => {
    const isBare = ({ kind, rust, shell }: Enemy): boolean => rust >= (enemies[kind].armor ?? 0) && shell === 0;
    expect([0, MAX_FUSIONS].map((fusions) => hitsUntilBare(fusions, 'bearer', isBare))).toEqual([5, 3]);
    expect([0, MAX_FUSIONS].map((fusions) => hitsUntilBare(fusions, 'plated', isBare))).toEqual([2, 1]);
  });

  it('opens the way for the other dragons', () => {
    const lossWith = (rust: number): number => {
      const battle = field(['bearer', 1]);
      const enemy = face(battle, 'hayate');
      enemy.rust = rust;
      wait(battle, 1);
      return lostBy(enemy);
    };
    expect(lossWith(50)).toBe(2 * lossWith(0));
    expect(lossWith(20)).toBe(Math.trunc(1.4 * lossWith(0)));
    expect(lossWith(500)).toBe(lossWith(50));
  });

  it('strips everyone around, and no smith can arm them for eight seconds', () => {
    const battle = field(['plated', 2], ['bearer', 1], ['smith', 1]);
    advanceTo(battle, LONE);
    wait(battle, 1, put('sabi', beside(4)));
    for (const enemy of battle.enemies) enemy.progress = LONE;
    wait(battle, 1, unleash('sabi'));
    const escort = battle.enemies.filter(({ kind }) => kind !== 'smith');
    expect(escort.map(({ shell }) => shell)).toEqual([0, 0, 0]);
    expect(only(battle, 'bearer').rust).toBeGreaterThanOrEqual(50);
    battle.dragons = [];
    const smith = only(battle, 'smith');
    const forge = enemies.smith.forge!;
    const blow = (): void => {
      smith.born = battle.tick + 1 - forge.first;
      for (const enemy of battle.enemies) enemy.progress = LONE;
      wait(battle, 1);
    };
    blow();
    expect(escort.map(({ shell }) => shell)).toEqual([0, 0, 0]);
    wait(battle, 8 * TICKS_PER_SECOND);
    blow();
    expect(escort.map(({ shell }) => shell)).toEqual([forge.hits, forge.hits, forge.hits]);
    expect(SHELL.hits).toBe(6);
  });
});

describe('hotaru', () => {
  it('marks her target for three seconds, and every dragon hurts it more', () => {
    const lossOf = (isMarked: boolean): number => {
      const battle = field(['colossus', 1]);
      const enemy = face(battle, 'hayate');
      if (isMarked) Object.assign(enemy, { markTicks: 20, markPercent: 15 });
      wait(battle, 1);
      return lostBy(enemy);
    };
    expect(lossOf(true)).toBe(Math.trunc(lossOf(false) * 1.15));
    const battle = field(['colossus', 1]);
    const enemy = face(battle, 'hotaru');
    wait(battle, 1);
    expect(lostBy(enemy)).toBe(dragons.hotaru.damage * HEALTH_UNIT);
    expect([enemy.markTicks, enemy.markPercent]).toEqual([3 * TICKS_PER_SECOND, 15]);
    battle.dragons = [];
    wait(battle, 3 * TICKS_PER_SECOND);
    expect(enemy.markTicks).toBe(0);
  });

  it('marks up to 25 percent once fused', () => {
    const battle = fusedField(MAX_FUSIONS, ['colossus', 1]);
    const enemy = face(battle, 'hotaru');
    wait(battle, 1);
    expect(enemy.markPercent).toBe(25);
  });

  it('keeps the mark that is worth more, by its strength and the time it has left', () => {
    const markAfter = (markTicks: number, markPercent: number): number[] => {
      const battle = field(['colossus', 1]);
      const enemy = face(battle, 'hotaru');
      Object.assign(enemy, { markTicks, markPercent });
      wait(battle, 1);
      return [enemy.markTicks, enemy.markPercent];
    };
    expect(markAfter(100, 30)).toEqual([99, 30]);
    expect(markAfter(20, 30)).toEqual([3 * TICKS_PER_SECOND, 15]);
    const battle = field(['colossus', 1]);
    const enemy = face(battle, 'hotaru');
    Object.assign(enemy, { markTicks: 60, markPercent: 35 });
    battle.dragons[0]!.cooldown = 1_000_000;
    wait(battle, 1, unleash('hotaru'));
    expect([enemy.markTicks, enemy.markPercent]).toEqual([6 * TICKS_PER_SECOND - 1, 30]);
  });

  it('also raises the burns, the poison and the thorns', () => {
    const lossOf = (percent: number): number => {
      const battle = field(['colossus', 1]);
      const enemy = face(battle, 'okibi');
      wait(battle, 1);
      battle.dragons = [];
      const before = lostBy(enemy);
      Object.assign(enemy, { markTicks: percent ? 40 : 0, markPercent: percent });
      wait(battle, 20);
      return lostBy(enemy) - before;
    };
    expect(lossOf(100)).toBe(2 * lossOf(0));
  });

  it('lights up the whole map for six seconds, even the divers under water', () => {
    const battle = field(['diver', 1], ['soldier', 2], ['huntsman', 1]);
    advanceTo(battle, 1500);
    wait(battle, 1, put('hotaru', beside(13)));
    const diver = only(battle, 'diver');
    while (!isDiving(diver, battle.tick)) wait(battle, 1);
    const { targets } = powerOf(wait(battle, 1, unleash('hotaru')));
    expect(targets).toHaveLength(battle.enemies.length);
    expect(battle.enemies.every(({ markTicks }) => markTicks > 0)).toBe(true);
    for (let i = 0; i < 6 * TICKS_PER_SECOND - 1; i++) {
      expect(isDiving(diver, battle.tick)).toBe(false);
      wait(battle, 1);
    }
    wait(battle, 1);
    expect(diver.markTicks).toBe(0);
  });
});

describe('kitsunebi', () => {
  it('lays a wisp on the road every four seconds, up to five, even without enemies', () => {
    const battle = field(['soldier', 1]);
    battle.spawns[0]!.tick = 5000;
    wait(battle, 11, put('kitsunebi', beside(4)));
    expect(battle.wisps).toHaveLength(1);
    expect(sameHex({ q: battle.wisps[0]!.hex.q, r: battle.wisps[0]!.hex.r }, battle.level.path[4]!) || sameHex(battle.wisps[0]!.hex, battle.level.path[3]!)).toBe(true);
    wait(battle, 4 * TICKS_PER_SECOND + 1);
    expect(battle.wisps).toHaveLength(2);
    wait(battle, 40 * TICKS_PER_SECOND);
    expect(battle.wisps).toHaveLength(5);
    expect(new Set(battle.wisps.map(({ hex }) => `${hex.q},${hex.r}`)).size).toBe(5);
  });

  it('keeps up to eight wisps once fused', () => {
    const battle = fusedField(MAX_FUSIONS, ['soldier', 1]);
    battle.spawns[0]!.tick = 5000;
    wait(battle, 60 * TICKS_PER_SECOND, put('kitsunebi', beside(6)));
    expect(battle.wisps).toHaveLength(8);
  });

  it('bursts once under the first walker, wounds its neighbours and leaves the sky alone', () => {
    const battle = field(['glider', 1], ['soldier', 3, 1]);
    wait(battle, 11, put('kitsunebi', beside(4)));
    battle.dragons[0]!.cooldown = 1_000_000;
    const at = toPlane(battle.wisps[0]!.hex);
    const events: BattleEvent[] = [];
    while (battle.wisps.length > 0) events.push(...wait(battle, 1));
    const burst = events.filter((event) => event.type === 'impact');
    expect(burst).toHaveLength(1);
    expect(burst[0]!.at).toEqual([at]);
    const soldiers = battle.enemies.filter(({ kind }) => kind === 'soldier');
    expect(soldiers.map(lostBy)).toEqual(soldiers.map(() => dragons.kitsunebi.damage * HEALTH_UNIT));
    expect(lostBy(only(battle, 'glider'))).toBe(0);
    wait(battle, 40);
    expect(soldiers.map(lostBy)).toEqual(soldiers.map(() => dragons.kitsunebi.damage * HEALTH_UNIT));
  });

  it('bursts under an enemy that Ishigaki holds', () => {
    const battle = field(['soldier', 1]);
    wait(battle, 1, put('ishigaki', battle.level.path[6]!));
    const soldier = battle.enemies.find(({ kind }) => kind === 'soldier') ?? advanceTo(battle, 100);
    while (!soldier.heldBy) wait(battle, 1);
    battle.dragons[0]!.cooldown = 1_000_000;
    const before = lostBy(soldier);
    wait(battle, 20 * TICKS_PER_SECOND, put('kitsunebi', beside(5)));
    expect(soldier.heldBy).toBe('ishigaki');
    expect(lostBy(soldier)).toBeGreaterThan(before);
  });

  it('goes on laying its five wisps after its power', () => {
    const battle = field(['soldier', 1]);
    battle.spawns[0]!.tick = 5000;
    wait(battle, 1, put('kitsunebi', beside(4)));
    const { at, targets } = powerOf(wait(battle, 1, unleash('kitsunebi')));
    expect(targets).toEqual([]);
    expect(at).toEqual(battle.wisps.filter(({ isStrewn }) => isStrewn).map(({ hex }) => toPlane(hex)));
    wait(battle, 40 * TICKS_PER_SECOND);
    expect(battle.wisps.filter(({ isStrewn }) => !isStrewn)).toHaveLength(5);
    expect(battle.wisps).toHaveLength(15);
  });

  it('cannot spend its energy on a road already covered', () => {
    const battle = field(['soldier', 1]);
    battle.spawns[0]!.tick = 5000;
    wait(battle, 1, put('kitsunebi', beside(4)));
    for (let casts = 0; canUnleash(battle, 'kitsunebi') === 'ok'; casts++) {
      expect(casts).toBeLessThan(5);
      wait(battle, 1, unleash('kitsunebi'));
      Object.assign(battle, { recharge: {}, energy: [100] });
    }
    expect(canUnleash(battle, 'kitsunebi')).toBe('empty');
  });

  it('blows them out even when he comes back at once elsewhere', () => {
    const battle = field(['soldier', 1]);
    battle.spawns[0]!.tick = 5000;
    wait(battle, 200, put('kitsunebi', beside(4)));
    step(battle, [{ type: 'retreat', dragon: 'kitsunebi' }, { type: 'place', dragon: 'kitsunebi', hex: beside(12) }]);
    expect(battle.dragons).toHaveLength(1);
    expect(battle.wisps).toHaveLength(0);
  });

  it('blows them all out when he leaves', () => {
    const battle = field(['soldier', 1]);
    battle.spawns[0]!.tick = 5000;
    wait(battle, 200, put('kitsunebi', beside(4)));
    expect(battle.wisps.length).toBeGreaterThan(1);
    wait(battle, 1, { type: 'retreat', dragon: 'kitsunebi' });
    expect(battle.wisps).toHaveLength(0);
  });

  it('lines the whole road with ten wisps, even before the enemies come', () => {
    const battle = field(['soldier', 1]);
    battle.spawns[0]!.tick = 5000;
    wait(battle, 1, put('kitsunebi', beside(4)));
    expect(canUnleash(battle, 'kitsunebi')).toBe('ok');
    wait(battle, 1, unleash('kitsunebi'));
    expect(battle.wisps).toHaveLength(10);
    const columns = battle.wisps.map(({ hex }) => battle.level.path.findIndex((cell) => sameHex(cell, hex)));
    expect(Math.max(...columns) - Math.min(...columns)).toBeGreaterThanOrEqual(battle.level.path.length - 4);
  });
});
