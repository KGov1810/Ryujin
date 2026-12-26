import { describe, expect, it } from 'vitest';
import { biomeRules, buildableCells, challengeState, createBattle, describeCard, dragons, enemies, findTerrainProblems, forest, fromOffset, hexDistance, hexKey, isMuddy, levelOf, marsh, MUD_PACE, paceOf, parseTerrain, playPlan, recordPlan, replay, SANCTUARY, skilled, spiral, spread, starterRanks, step, trainingLevel, usualCompany, VIAL } from '../src/index.ts';
import type { Battle, BattleEvent, Biome, DragonId, EnemyKind, EventId, Hex, Level } from '../src/index.ts';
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

  it('throws a vial every ten seconds where dragons stand together', () => {
    const battle = huntOf(['okibi', side(12)], ['hibana', side(5)], ['shizuku', side(6)]);
    while (battle.enemies.length === 0) step(battle, []);
    const arrival = battle.tick;
    expect(untilVial(battle).dragons.toSorted()).toEqual(['hibana', 'shizuku']);
    expect(battle.tick - arrival).toBe(VIAL.every);
    expect(battle.dragons.map(({ id, dulled }) => [id, dulled])).toEqual([['okibi', 0], ['hibana', VIAL.ticks], ['shizuku', VIAL.ticks]]);
    untilVial(battle);
    expect(battle.tick - arrival).toBe(2 * VIAL.every);
  });

  it('leaves alone the dragons that stand apart', () => {
    const battle = huntOf(['okibi', side(9)], ['hibana', side(3)], ['shizuku', side(6)]);
    expect(wait(battle, 3 * VIAL.every).some(({ type }) => type === 'vial')).toBe(false);
    expect(battle.dragons.every(({ dulled }) => dulled === 0)).toBe(true);
  });

  it('throws nothing on the tick that defeats him', () => {
    const battle = huntOf(['hibana', side(5)], ['shizuku', side(6)]);
    while (battle.enemies.length === 0) step(battle, []);
    const arrival = battle.tick;
    while (battle.tick - arrival < VIAL.every - 1) step(battle, []);
    battle.enemies[0]!.health = 0;
    const events = step(battle, []);
    expect(battle.tick - arrival).toBe(VIAL.every);
    expect(events.map(({ type }) => type)).toContain('death');
    expect(events.map(({ type }) => type)).not.toContain('vial');
  });

  it('slows the attacks of a dragon, for eight seconds only', () => {
    const battle = huntOf(['hibana', side(5)], ['shizuku', side(6)]);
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
    const paths = [...forest, ...marsh].map(({ rows }) => rows.join('').replace(/~/g, '#').replace(/[^S#G]/g, '.'));
    expect(new Set(paths).size).toBe(forest.length + marsh.length);
    for (const { rows } of marsh) {
      const { path, mud } = parseTerrain(rows);
      const wet = new Set(mud.map(hexKey));
      const onPath = path.filter((hex) => wet.has(hexKey(hex)));
      expect(onPath.length).toBeGreaterThanOrEqual(4);
      expect(onPath.length).toBeLessThanOrEqual(path.length / 2);
      for (const end of [path[0]!, path.at(-1)!]) expect(wet.has(hexKey(end))).toBe(false);
    }
  });

  it('keep the forest free of mud', () => {
    for (const { rows } of forest) expect(parseTerrain(rows).mud).toEqual([]);
  });
});

describe('a card of the marsh', () => {
  it('always has mud on its roads, and cage bearers once the battle has started', () => {
    for (const card of cards.slice(0, 300)) {
      const { mud = [], path, detour = [], waves, name, id } = levelOf(card);
      const roads = new Set([...path, ...detour].map(hexKey));
      expect(mud.length).toBeGreaterThanOrEqual(4);
      expect(mud.every((hex) => roads.has(hexKey(hex)))).toBe(true);
      const counts = waves.map(({ groups }) => groups.reduce((sum, { enemy, count }) => sum + (enemy === 'cager' ? count : 0), 0));
      expect(counts[0]).toBe(0);
      expect(counts.at(-1)).toBeGreaterThanOrEqual(3);
      expect(name).toBe('Le marais');
      expect(id).toBe(`marsh:${card.hex.q}:${card.hex.r}`);
      expect(buildableCells(levelOf(card)).length).toBeGreaterThan(25);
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

describe('the balance of the marsh', () => {
  const RINGS = 30;
  const world = Array.from({ length: 3 * RINGS * (RINGS + 1) }, (_, i) => describeCard(spiral(i))).filter(({ den, difficulty }) => !den && difficulty >= 6);
  const winRate = (biome: Biome, games: number, event: EventId | null = null, strategy = skilled, last = RINGS): number => {
    const rings = Array.from({ length: last - 5 }, (_, i) => world.filter((card) => card.biome === biome && card.difficulty === 6 + i));
    const wins = Array.from({ length: games }, (_, game) => {
      const ring = rings[game % rings.length]!;
      const level = levelOf(describeCard(ring[(game * 7) % ring.length]!.hex, event));
      const { team, ranks, fusions } = usualCompany(6 + (game % rings.length));
      return playPlan(level, game + 1, strategy(level, game + 1, team), true, ranks, fusions).status === 'won';
    });
    return wins.filter(Boolean).length / games;
  };

  it('asks as much of a good player as the forest', () => {
    expect(Math.abs(winRate('marsh', 400) - winRate('forest', 400))).toBeLessThan(0.1);
  }, 60_000);

  it('gives a fair chance against a wandering apothecary, and rewards those who keep their dragons apart', () => {
    expect(winRate('marsh', 250, 'wanderer', spread, 20)).toBeGreaterThan(winRate('marsh', 250, 'wanderer', skilled, 20) + 0.08);
    const rate = winRate('marsh', 250, 'wanderer', spread);
    expect(rate).toBeGreaterThan(0.5);
    expect(rate).toBeLessThan(0.72);
  }, 60_000);
});
