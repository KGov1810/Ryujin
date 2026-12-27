import { describe, expect, it } from 'vitest';
import { biomeRules, buildableCells, challengeState, createBattle, describeCard, dragons, enemies, findTerrainProblems, forest, fromOffset, hexDistance, hexKey, isMuddy, levelOf, marsh, MUD_PACE, paceOf, parseTerrain, recordPlan, replay, SANCTUARY, skilled, spiral, starterRanks, step, trainingLevel, VIAL } from '../src/index.ts';
import type { Battle, BattleEvent, DragonId, EnemyKind, Hex, Level } from '../src/index.ts';
import { field, HARDY, put, road, row, wait } from './field.ts';

const muddy = (from: number, to: number, ...groups: [EnemyKind, number, number?][]): Level => ({ ...road(groups), mud: row.slice(from, to) });
const cards = Array.from({ length: 3 * 24 * 25 }, (_, i) => describeCard(spiral(i))).filter(({ biome }) => biome === 'marsh');

function ticksToCross(level: Level, from: number, to: number): number {
  const battle = createBattle(level, 1);
  while (!battle.enemies.some(({ progress }) => progress >= from)) step(battle, []);
  const start = battle.tick;
  while (battle.enemies[0]!.progress < to) step(battle, []);
  return battle.tick - start;
}

describe('mud', () => {
  it('makes walking enemies twice as slow, only where it lies', () => {
    const wet = muddy(4, 7, ['soldier', 1]);
    const dry = ticksToCross(road([['soldier', 1]]), 3500, 6500);
    expect(Math.abs(ticksToCross(wet, 3500, 6500) - dry * (100 / MUD_PACE))).toBeLessThanOrEqual(2);
    expect(ticksToCross(wet, 6500, 9500)).toBe(ticksToCross(road([['soldier', 1]]), 6500, 9500));
  });

  it('does nothing to those who fly', () => {
    const along = (mud: Hex[]): number => ticksToCross({ ...road([['glider', 1]]), mud }, 3500, 6500);
    expect(along(row.slice(4, 7))).toBe(along([]));
  });

  it('adds to the cold of a dragon', () => {
    const paceIn = (level: Level): number => {
      const battle = createBattle(level, 1);
      while (!battle.enemies.some(({ progress }) => progress >= 5000)) step(battle, []);
      Object.assign(battle.enemies[0]!, { slowTicks: 50, slowPercent: 40 });
      const before = battle.enemies[0]!.progress;
      step(battle, []);
      return battle.enemies[0]!.progress - before;
    };
    expect(paceIn(road([['soldier', 1]]))).toBe(24);
    expect(paceIn(muddy(4, 7, ['soldier', 1]))).toBe(12);
  });

  it('is felt from the middle of a cell to the middle of the next', () => {
    const wet = muddy(4, 5, ['soldier', 1]);
    expect([3499, 3500, 4499, 4500].map((progress) => isMuddy(wet, progress))).toEqual([false, true, true, false]);
  });
});

describe('the enemies that come out of the water', () => {
  const surprise = (level: Partial<Level> = {}): Level => ({ ...road([]), spring: row[6]!, waves: [{ delay: 1, health: HARDY, groups: [{ enemy: 'soldier', count: 2, every: 6 }, { enemy: 'swarm', count: 3, every: 4, ambush: true }] }], ...level });

  it('start in the middle of the road, the others at its entrance', () => {
    const battle = createBattle(surprise(), 1);
    const first = new Map<EnemyKind, number[]>();
    for (let i = 0; i < 30; i++) {
      const known = new Set(battle.enemies.map(({ id }) => id));
      step(battle, []);
      for (const { id, kind, progress } of battle.enemies) if (!known.has(id)) first.set(kind, [...(first.get(kind) ?? []), progress - enemies[kind].speed]);
    }
    expect(first.get('swarm')).toEqual([6000, 6000, 6000]);
    expect(first.get('soldier')).toEqual([0, 0]);
  });

  it('come out of the same place when there are two entrances, and leave both to the others', () => {
    const { spawns } = createBattle(surprise({ detour: row.map((_, i) => fromOffset(i, 3)) }), 1);
    expect(spawns.filter(({ kind }) => kind === 'swarm').map(({ route, progress }) => [route, progress])).toEqual([['path', 6000], ['path', 6000], ['path', 6000]]);
    expect(spawns.filter(({ kind }) => kind === 'soldier').map(({ route }) => route).toSorted()).toEqual(['detour', 'path']);
  });
});

describe('cage bearers', () => {
  const dying = (level = road([['cager', 1]])): { battle: Battle; at: number } => {
    const battle = createBattle(level, 1);
    while (!battle.enemies.some(({ progress }) => progress >= 5000)) step(battle, []);
    const at = battle.enemies[0]!.progress;
    battle.enemies[0]!.health = 0;
    return { battle, at };
  };

  it('let four hounds out when they fall, where they fell', () => {
    const { battle, at } = dying();
    const events = step(battle, []);
    expect(events.filter(({ type }) => type === 'death')).toHaveLength(1);
    expect(battle.enemies.map(({ kind }) => kind)).toEqual(['swarm', 'swarm', 'swarm', 'swarm']);
    for (const { progress, health, route } of battle.enemies) {
      expect(progress).toBeLessThanOrEqual(at + enemies.cager.speed);
      expect(progress).toBeGreaterThan(at - 1000);
      expect(health).toBe(enemies.swarm.health * HARDY);
      expect(route).toBe('path');
    }
    expect(new Set(battle.enemies.map(({ id }) => id)).size).toBe(4);
  });

  it('do not let the battle end before the hounds are gone', () => {
    const { battle } = dying();
    step(battle, []);
    expect(battle.status).toBe('running');
    for (const enemy of battle.enemies) enemy.health = 0;
    step(battle, []);
    expect(battle.status).toBe('won');
    expect(battle.kills).toMatchObject({ cager: 1, swarm: 4 });
  });

  it('let twice as many out when the packs are doubled', () => {
    const { battle } = dying({ ...road([['cager', 1]]), rule: 'pack' });
    step(battle, []);
    expect(battle.enemies).toHaveLength(8);
  });

  it('keep every enemy apart from the others, even those who come later', () => {
    const { battle } = dying(road([['cager', 1], ['soldier', 5, 200]]));
    let widest = 0;
    while (battle.spawned < battle.spawns.length) {
      step(battle, []);
      expect(new Set(battle.enemies.map(({ id }) => id)).size).toBe(battle.enemies.length);
      if (battle.enemies.some(({ kind }) => kind === 'swarm')) widest = Math.max(widest, battle.enemies.length);
    }
    expect(widest).toBeGreaterThan(4);
  });

  it('free nothing when they reach the sanctuary, but cost as many lives as they would', () => {
    const battle = createBattle(road([['cager', 1]]), 1);
    while (battle.stats.leaks.cager === 0) step(battle, []);
    expect(battle.lives).toBe(battle.level.lives - 4);
    expect(battle.enemies).toEqual([]);
  });
});

describe('the apothecary', () => {
  const side = (column: number, line = 1): Hex => fromOffset(column, line);

  function untilVial(battle: Battle): Extract<BattleEvent, { type: 'vial' }> {
    for (let i = 0; i < 2 * VIAL.every; i++) {
      const vial = step(battle, []).find((event) => event.type === 'vial');
      if (vial) return vial;
    }
    throw new Error('No vial');
  }

  function huntOf(...places: [DragonId, Hex][]): Battle {
    const battle = field(['apothecary', 1]);
    for (const [dragon, hex] of places) step(battle, [put(dragon, hex)]);
    return battle;
  }

  it('throws his first vial four seconds after he comes, then one every seven seconds, where dragons stand together', () => {
    const battle = huntOf(['okibi', side(12)], ['hibana', side(5)], ['shizuku', side(6)]);
    while (battle.enemies.length === 0) step(battle, []);
    const arrival = battle.tick;
    expect(untilVial(battle).dragons.toSorted()).toEqual(['hibana', 'shizuku']);
    expect(battle.tick - arrival).toBe(VIAL.first);
    expect(battle.dragons.map(({ id, dulled }) => [id, dulled])).toEqual([['okibi', 0], ['hibana', 2 * VIAL.ticks], ['shizuku', 2 * VIAL.ticks]]);
    untilVial(battle);
    expect(battle.tick - arrival).toBe(VIAL.first + VIAL.every);
  });

  it('always throws, even at dragons that stand apart, but slows one at a time and not for long', () => {
    const battle = huntOf(['okibi', side(9)], ['hibana', side(3)], ['shizuku', side(6)]);
    for (let i = 0; i < 3; i++) {
      expect(untilVial(battle).dragons).toHaveLength(1);
      expect(battle.dragons.map(({ dulled }) => dulled).toSorted((a, b) => b - a)).toEqual([VIAL.ticks, 0, 0]);
    }
  });

  it('aims at every dragon in turn, starting again only once each has been touched', () => {
    const battle = huntOf(['okibi', side(9)], ['hibana', side(3)], ['shizuku', side(6)]);
    const targets = Array.from({ length: 6 }, () => untilVial(battle).dragons[0]!);
    expect(new Set(targets.slice(0, 3)).size).toBe(3);
    expect(targets.slice(3)).toEqual(targets.slice(0, 3));
  });

  it('leaves a group for the dragons that it has spared so far', () => {
    const battle = huntOf(['okibi', side(12)], ['hibana', side(5)], ['shizuku', side(6)]);
    expect([untilVial(battle), untilVial(battle), untilVial(battle)].map(({ dragons: touched }) => touched.toSorted())).toEqual([['hibana', 'shizuku'], ['okibi'], ['hibana', 'shizuku']]);
  });

  it('is not lured by a dragon taken back and placed again', () => {
    const battle = huntOf(['okibi', side(9)], ['hibana', side(3)]);
    const [first] = untilVial(battle).dragons;
    const { hex } = battle.dragons.find(({ id }) => id === first)!;
    step(battle, [{ type: 'retreat', dragon: first! }]);
    step(battle, [put(first!, hex)]);
    expect(untilVial(battle).dragons).not.toContain(first);
  });

  it('slows a crowd for longer, but never for more than twelve seconds', () => {
    const slowedFor = (count: number): number => {
      const team = ['okibi', 'hibana', 'shizuku', 'wakaba', 'hayate'] as const;
      const around = [side(6), side(5), side(7), side(6, 0), side(7, 0)];
      const battle = huntOf(...team.slice(0, count).map((id, i): [DragonId, Hex] => [id, around[i]!]));
      expect(untilVial(battle).dragons).toHaveLength(count);
      return battle.dragons[0]!.dulled;
    };
    expect([1, 2, 3, 5].map(slowedFor)).toEqual([80, 160, 240, 240]);
  });

  it('throws nothing on the tick that defeats him', () => {
    const battle = huntOf(['hibana', side(5)], ['shizuku', side(6)]);
    while (battle.enemies.length === 0) step(battle, []);
    const arrival = battle.tick;
    while (battle.tick - arrival < VIAL.first - 1) step(battle, []);
    battle.enemies[0]!.health = 0;
    const events = step(battle, []);
    expect(battle.tick - arrival).toBe(VIAL.first);
    expect(events.map(({ type }) => type)).toContain('death');
    expect(events.map(({ type }) => type)).not.toContain('vial');
  });

  it('slows the attacks of a lone dragon, for four seconds only', () => {
    const battle = huntOf(['hibana', side(5)]);
    untilVial(battle);
    const [hibana] = battle.dragons;
    expect(paceOf(battle, hibana!)).toBe(100 - VIAL.percent);
    wait(battle, VIAL.ticks);
    expect(hibana!.dulled).toBe(0);
    expect(paceOf(battle, hibana!)).toBe(100);
  });

  it('makes a dragon attack less often', () => {
    const shotsOf = (dulled: number): number => {
      const battle = field(['colossus', 6]);
      step(battle, [put('hibana', side(3))]);
      while (!battle.enemies.some(({ progress }) => progress >= 2500)) step(battle, []);
      battle.dragons[0]!.dulled = dulled;
      return wait(battle, 5 * dragons.hibana.cooldown).filter(({ type }) => type === 'attack').length;
    };
    expect(shotsOf(1000)).toBeLessThanOrEqual(shotsOf(0) / 2);
  });

  it('cannot slow a dragon that was taken back and placed again', () => {
    const battle = huntOf(['hibana', side(5)], ['shizuku', side(6)]);
    untilVial(battle);
    step(battle, [{ type: 'retreat', dragon: 'hibana' }]);
    step(battle, [put('hibana', side(8))]);
    expect(battle.dragons.map(({ id, dulled }) => [id, dulled > 0])).toEqual([['shizuku', true], ['hibana', false]]);
  });

  it('throws nothing when no dragon is placed', () => {
    const battle = huntOf();
    expect(wait(battle, 3 * VIAL.every).some(({ type }) => type === 'vial')).toBe(false);
  });

  it('fails the challenge of his den as soon as one vial touches three dragons', () => {
    const apart = huntOf(['okibi', side(9)], ['hibana', side(5)], ['shizuku', side(6)]);
    untilVial(apart);
    expect(challengeState(apart, 'apart')).toBe('open');
    const together = huntOf(['okibi', side(7)], ['hibana', side(5)], ['shizuku', side(6)]);
    untilVial(together);
    expect(challengeState(together, 'apart')).toBe('failed');
  });
});

describe('the terrains of the marsh', () => {
  it('are valid, muddy, and none of them comes from the forest', () => {
    expect(marsh).toHaveLength(27);
    marsh.forEach(({ rows }, i) => expect([i, findTerrainProblems(rows)]).toEqual([i, []]));
    const paths = [...forest, ...marsh].map(({ rows }) => rows.join('').replace(/[~@]/g, '#').replace(/[^S#G]/g, '.'));
    expect(new Set(paths).size).toBe(forest.length + marsh.length);
    for (const { rows } of marsh) {
      const { path, mud } = parseTerrain(rows);
      const wet = new Set(mud.map(hexKey));
      const onPath = path.filter((hex) => wet.has(hexKey(hex)));
      expect(onPath.length).toBeGreaterThanOrEqual(4);
      expect(onPath.length).toBeLessThanOrEqual((path.length * 3) / 5);
      for (const end of [path[0]!, path.at(-1)!]) expect(wet.has(hexKey(end))).toBe(false);
    }
  });

  it('leave few dry cells, on both halves of the road, and drown all the rest', () => {
    for (const { rows } of marsh) {
      const { path, spring, water, obstacles } = parseTerrain(rows);
      const dry = rows.join('').match(/[.^*]/g)!.length;
      expect(dry).toBeGreaterThanOrEqual(12);
      expect(dry).toBeLessThanOrEqual(15);
      expect(water.length).toBeGreaterThan(20);
      expect(obstacles.length).toBeLessThanOrEqual(5);
      const middle = path.findIndex((hex) => hexKey(hex) === hexKey(spring!));
      expect(middle / path.length).toBeGreaterThan(0.35);
      expect(middle / path.length).toBeLessThan(0.65);
    }
  });

  it('keep the forest free of mud and of water', () => {
    for (const { rows } of forest) expect(parseTerrain(rows)).toMatchObject({ mud: [], water: [], spring: null, shoals: [], rods: [] });
  });
});

describe('a card of the marsh', () => {
  it('always has mud on its roads, few places for the dragons, and ambushes and cage bearers once the battle has started', () => {
    for (const card of cards.slice(0, 300)) {
      const { mud = [], path, detour = [], waves, name, id } = levelOf(card);
      const roads = new Set([...path, ...detour].map(hexKey));
      expect(mud.length).toBeGreaterThanOrEqual(4);
      expect(mud.every((hex) => roads.has(hexKey(hex)))).toBe(true);
      const counts = waves.map(({ groups }) => groups.reduce((sum, { enemy, count }) => sum + (enemy === 'cager' ? count : 0), 0));
      expect(counts[0]).toBe(0);
      expect(counts.at(-1)).toBeGreaterThanOrEqual(2);
      expect(name).toBe('Le marais');
      expect(id).toBe(`marsh:${card.hex.q}:${card.hex.r}`);
      const places = buildableCells(levelOf(card)).length;
      expect(places).toBeGreaterThanOrEqual(12);
      expect(places).toBeLessThanOrEqual(15);
      expect(waves.slice(1, -1).every(({ groups }) => groups.some(({ ambush }) => ambush))).toBe(true);
    }
  });

  it('meets the apothecary in dens and when a boss wanders', () => {
    const den = cards.find((card) => card.den)!;
    const visited = describeCard(cards.find((card) => !card.den)!.hex, 'wanderer');
    for (const card of [den, visited]) {
      expect(card).toMatchObject({ biome: 'marsh', rule: null, challenge: 'apart' });
      expect(levelOf(card).waves.at(-1)!.groups.map(({ enemy }) => enemy)).toEqual(biomeRules.marsh.finale.map(({ enemy }) => enemy));
      expect(levelOf(card).waves.flatMap(({ groups }) => groups).some(({ enemy }) => enemy === 'huntsman')).toBe(false);
    }
  });

  it('can be trained for before the marsh is reached', () => {
    const level = trainingLevel('siege', 4, 2, 'marsh');
    expect(level).toMatchObject({ id: 'training:marsh:siege:4:2', biome: 'marsh' });
    expect(level.mud!.length).toBeGreaterThan(0);
    expect(trainingLevel('siege', 4, 2).mud).toBeUndefined();
  });

  it('replays exactly like the original', () => {
    const level = levelOf(cards.find((card) => card.den)!);
    const { battle, recording } = recordPlan(level, 5, skilled(level, 5), { powers: true });
    expect(replay(level, 5, starterRanks, recording).fingerprint).toBe(battle.fingerprint);
  });

  it('starts after the home forest', () => {
    expect(Math.min(...cards.map(({ hex }) => hexDistance(hex, SANCTUARY)))).toBe(6);
  });
});
