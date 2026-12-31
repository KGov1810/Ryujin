import { describe, expect, it } from 'vitest';
import { canPlace, canUnleash, challengeState, costOf, createBattle, dragons, enemies, forestEdge, fromOffset, HARPOON, isDiving, isFlooded, isTideHigh, livingEnemies, parseTerrain, recordPlan, reef, refundOf, replay, skilled, starterRanks, step, TIDE, trainingLevel } from '../src/index.ts';
import type { Battle, BattleEvent, DragonId, Hex, Level } from '../src/index.ts';
import { advanceTo, beside, field, lostBy, put, road, row, wait } from './field.ts';

const shore = beside(6);
const drained = (battle: Battle, ticks: number): number => wait(battle, ticks).filter(({ type }) => type === 'attack').length;

describe('the tide', () => {
  const level: Level = { ...forestEdge, shoals: [shore] };

  it('covers the wet sand for five seconds, again and again', () => {
    const wet = Array.from({ length: TIDE.first + 3 * TIDE.every }, (_, tick) => isFlooded(level, shore, tick));
    expect(wet.indexOf(true)).toBe(TIDE.first);
    expect(wet.filter(Boolean)).toHaveLength(3 * 100);
    expect(wet.slice(TIDE.first, TIDE.first + TIDE.every)).toEqual(wet.slice(TIDE.first + TIDE.every, TIDE.first + 2 * TIDE.every));
  });

  it('leaves the dry cells alone', () => {
    expect(isTideHigh(TIDE.first)).toBe(true);
    expect(isFlooded(level, beside(7), TIDE.first)).toBe(false);
    expect(isFlooded(forestEdge, shore, TIDE.first)).toBe(false);
  });

  it('stops the attacks of the dragons it covers, not those of the others', () => {
    const shotsOf = (shoals: Hex[]): number => {
      const battle = createBattle({ ...road([['colossus', 12, 30]]), shoals }, 1);
      step(battle, [put('hibana', shore)]);
      while (battle.tick < TIDE.first - 1) step(battle, []);
      return drained(battle, TIDE.ticks);
    };
    expect(shotsOf([shore])).toBe(0);
    expect(shotsOf([beside(9)])).toBeGreaterThan(1);
  });

  it('lets a covered dragon use its power', () => {
    const battle = createBattle({ ...road([['colossus', 12, 30]]), shoals: [shore] }, 1);
    step(battle, [put('hibana', shore)]);
    while (battle.tick < TIDE.first + 5) step(battle, []);
    expect(isFlooded(battle.level, shore, battle.tick)).toBe(true);
    expect(canUnleash(battle, 'hibana')).toBe('ok');
  });
});

describe('divers', () => {
  const { every, ticks } = enemies.diver.dive!;

  it('go under the water at regular times', () => {
    const under = Array.from({ length: 2 * every }, (_, age) => isDiving({ kind: 'diver', born: 40 }, 40 + age));
    expect(under.slice(0, every).filter(Boolean)).toHaveLength(ticks);
    expect(under.slice(0, every - ticks)).not.toContain(true);
    expect(under.slice(every)).toEqual(under.slice(0, every));
    expect(isDiving({ kind: 'soldier', born: 0 }, every - 1)).toBe(false);
  });

  it('cannot be hit while they are there, and keep walking', () => {
    const battle = field(['diver', 1]);
    step(battle, [put('hibana', beside(5))]);
    const diver = advanceTo(battle, 1);
    while (diver.progress < 3000 || isDiving(diver, battle.tick)) step(battle, []);
    while (!isDiving(diver, battle.tick)) step(battle, []);
    const [hurt, from] = [lostBy(diver), diver.progress];
    expect(livingEnemies(battle)).toEqual([]);
    wait(battle, ticks - 1);
    expect(isDiving(diver, battle.tick)).toBe(true);
    expect(lostBy(diver)).toBe(hurt);
    expect(diver.progress).toBe(from + (ticks - 1) * enemies.diver.speed);
    diver.progress = 4000;
    wait(battle, 40);
    expect(lostBy(diver)).toBeGreaterThan(hurt);
  });

  it('pass under a dragon that blocks the road', () => {
    const battle = field(['diver', 1]);
    step(battle, [put('ishigaki', row[3]!)]);
    const diver = advanceTo(battle, 1);
    let stopped = false;
    while (battle.tick < 2 * every + 20) {
      step(battle, []);
      stopped ||= diver.heldBy === 'ishigaki';
      if (isDiving(diver, battle.tick)) expect(diver.heldBy).toBeNull();
    }
    expect(stopped).toBe(true);
    expect(diver.progress).toBeGreaterThan(3000);
  });
});

describe('the harpooner', () => {
  function hunt(...places: [DragonId, Hex][]): Battle {
    const battle = field(['harpooner', 1]);
    for (const [dragon, hex] of places) step(battle, [put(dragon, hex)]);
    return battle;
  }

  function untilHarpoon(battle: Battle): Extract<BattleEvent, { type: 'harpoon' }> {
    for (let i = 0; i < 2 * HARPOON.every; i++) {
      const thrown = step(battle, []).find((event) => event.type === 'harpoon');
      if (thrown) return thrown;
    }
    throw new Error('No harpoon');
  }

  it('sends the nearest dragon back to the hand five seconds after he comes, then every twelve seconds', () => {
    const battle = hunt(['okibi', fromOffset(13, 4)], ['hibana', beside(4)]);
    while (battle.enemies.length === 0) step(battle, []);
    const arrival = battle.tick;
    expect(untilHarpoon(battle)).toMatchObject({ dragon: 'hibana', hex: beside(4) });
    expect(battle.tick - arrival).toBe(HARPOON.first);
    expect(battle.dragons.map(({ id }) => id)).toEqual(['okibi']);
    expect(untilHarpoon(battle).dragon).toBe('okibi');
    expect(battle.tick - arrival).toBe(HARPOON.first + HARPOON.every);
    expect(battle.dragons).toEqual([]);
  });

  it('lets the player put the dragon back for nothing, once', () => {
    const battle = hunt(['hibana', beside(4)]);
    untilHarpoon(battle);
    battle.energy[0] = 0;
    expect(costOf(battle, 'hibana')).toBe(0);
    expect(canPlace(battle, 'hibana', beside(4))).toBe('ok');
    step(battle, [put('hibana', beside(8))]);
    expect(battle.dragons.map(({ id, hex }) => [id, hex])).toEqual([['hibana', beside(8)]]);
    expect(battle.energy[0]).toBe(0);
    step(battle, [{ type: 'retreat', dragon: 'hibana' }]);
    expect(battle.energy[0]).toBe(refundOf(battle, 'hibana'));
    expect(costOf(battle, 'hibana')).toBe(dragons.hibana.cost);
    expect(canPlace(battle, 'hibana', beside(4))).toBe('energy');
  });

  it('does not count as a dragon taken back by the player', () => {
    const battle = hunt(['hibana', beside(4)]);
    untilHarpoon(battle);
    expect(battle.stats.retreats).toBe(0);
    expect(challengeState(battle, 'steadfast')).toBe('open');
  });

  it('fails the challenge of his den when a dragon stays away for more than four seconds', () => {
    const stateAfter = (delay: number): string => {
      const battle = hunt(['hibana', beside(4)]);
      untilHarpoon(battle);
      wait(battle, delay);
      step(battle, [put('hibana', beside(4))]);
      return challengeState(battle, 'ashore');
    };
    expect(stateAfter(60)).toBe('open');
    expect(stateAfter(90)).toBe('failed');
  });
});

describe('the terrains of the reef', () => {
  it('all offer wet sand beside the road and enough dry cells', () => {
    expect(reef).toHaveLength(27);
    for (const { rows } of reef) {
      const { shoals, water, mud, spring, rods } = parseTerrain(rows);
      expect(shoals.length).toBeGreaterThanOrEqual(12);
      expect([water, mud, rods]).toEqual([[], [], []]);
      expect(spring).toBeNull();
      expect(rows.join('').match(/[.^*]/g)!.length).toBeGreaterThanOrEqual(15);
    }
  });

  it('replays a boss battle exactly like the original', () => {
    const level = trainingLevel('boss', 7, 3, 'reef');
    const { battle, recording } = recordPlan(level, 5, skilled(level, 5), { powers: true });
    expect(battle.tick).toBeGreaterThan(500);
    expect(replay(level, 5, starterRanks, recording).fingerprint).toBe(battle.fingerprint);
  });
});
