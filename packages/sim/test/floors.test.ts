import { describe, expect, it } from 'vitest';
import { biomeRules, buildableCells, crewTeamSize, describeFloor, enlist, fightersOf, findTerrainProblems, FLOORS, floorLevel, floors, hexDistance, isShoreOfLava, LEAST_PLAYERS, MOST_PLAYERS, parseTerrain, recordPlan, skilled, spread, usualCrew } from '../src/index.ts';

const LEAST_CELLS = 26;
const GAMES = 12;
const everyFloor = Array.from({ length: FLOORS }, (_, i) => i + 1);
const everyCount = Array.from({ length: MOST_PLAYERS - LEAST_PLAYERS + 1 }, (_, i) => LEAST_PLAYERS + i);
const roadOf = (rows: readonly string[]): string => rows.join('').replace(/[^S#~@G]/g, '.');

describe('the grounds of Tenkaku', () => {
  it('are twenty valid terrains that no card shares', () => {
    expect(floors).toHaveLength(FLOORS);
    const cards = Object.values(biomeRules).flatMap(({ terrains }) => terrains);
    const roads = new Set(cards.map(({ rows }) => roadOf(rows)));
    for (const [i, { rows }] of floors.entries()) {
      expect(findTerrainProblems(rows), `floor ${i + 1}`).toEqual([]);
      expect(roads.has(roadOf(rows)), `floor ${i + 1}`).toBe(false);
      roads.add(roadOf(rows));
    }
  });

  it('have room for twenty dragons, and special cells for every player', () => {
    for (const floor of everyFloor) {
      const level = floorLevel(floor, MOST_PLAYERS);
      expect(buildableCells(level).length, `floor ${floor}`).toBeGreaterThanOrEqual(LEAST_CELLS);
      expect(level.highlands, `floor ${floor}`).toHaveLength(MOST_PLAYERS);
      expect(level.circles, `floor ${floor}`).toHaveLength(MOST_PLAYERS);
      for (const cell of [...level.highlands!, ...level.circles!]) expect(level.path.some((step) => hexDistance(step, cell) === 1)).toBe(true);
    }
  });

  it('are other levels when the number of players changes, so that no phone keeps the old difficulty', () => {
    for (const floor of everyFloor) expect(new Set(everyCount.map((players) => floorLevel(floor, players).id)).size, `floor ${floor}`).toBe(everyCount.length);
  });

  it('keep what makes each land different', () => {
    for (const floor of everyFloor) {
      const { biome } = describeFloor(floor);
      const { mud, spring, rods } = parseTerrain(floors[floor - 1]!.rows);
      const level = floorLevel(floor, LEAST_PLAYERS);
      expect(level.biome).toBe(biome);
      expect(Boolean(spring) && mud.length > 0, `floor ${floor}`).toBe(biome === 'marsh');
      expect((level.shoals?.length ?? 0) > 0, `floor ${floor}`).toBe(biome === 'reef');
      expect(level.path.some((cell) => isShoreOfLava(level, cell)), `floor ${floor}`).toBe(biome === 'volcano');
      expect(rods.length > 0, `floor ${floor}`).toBe(biome === 'storm');
    }
  });

  it('end with the boss of their land every fourth floor, and nowhere else', () => {
    for (const floor of everyFloor) {
      const { biome, boss } = describeFloor(floor);
      const kinds = floorLevel(floor, LEAST_PLAYERS).waves.map(({ groups }) => groups.map(({ enemy }) => enemy));
      const [chief] = biomeRules[biome].finale;
      expect(kinds.at(-1)!.includes(chief!.enemy), `floor ${floor}`).toBe(boss);
      expect(kinds.slice(0, -1).flat()).not.toContain(chief!.enemy);
    }
  });
});

describe('the difficulty of Tenkaku', () => {
  const rates = everyFloor.map((floor) => everyCount.map((players) => {
    const { biome, boss, difficulty } = describeFloor(floor);
    const level = floorLevel(floor, players);
    const crew = enlist(usualCrew(difficulty, players));
    const strategy = boss && biome === 'marsh' ? spread : skilled;
    const wins = Array.from({ length: GAMES }, (_, game) => recordPlan(level, 5000 + game, strategy(level, 5000 + game, fightersOf(crew.ranks)), { powers: true, ...crew }).battle.status === 'won');
    return wins.filter(Boolean).length / GAMES;
  }));
  const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;

  it('gives the usual crew one chance out of two, whatever its size', () => {
    for (const [i, players] of everyCount.entries()) {
      const rate = mean(rates.map((byCount) => byCount[i]!));
      expect(rate, `${players} players`).toBeGreaterThan(0.38);
      expect(rate, `${players} players`).toBeLessThan(0.62);
    }
  });

  it('never makes a floor hopeless nor given', () => {
    for (const [i, byCount] of rates.entries()) {
      expect(mean(byCount), `floor ${i + 1}`).toBeGreaterThan(0.2);
      expect(mean(byCount), `floor ${i + 1}`).toBeLessThan(0.8);
    }
  });

  it('brings the team that each player may bring', () => {
    for (const players of everyCount) for (const rank of [1, 12, 33, 60]) {
      const crew = usualCrew(rank, players);
      expect(crew).toHaveLength(players);
      for (const { ranks } of crew) expect(Object.keys(ranks)).toHaveLength(crewTeamSize(rank, players));
    }
  });
});
