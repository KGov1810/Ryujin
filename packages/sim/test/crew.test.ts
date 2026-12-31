import { describe, expect, it } from 'vitest';
import { breedOf, canPlace, combineCrewFingerprints, createBattle, CREW_FINGERPRINT, CREW_GAMES, crewTeamSize, describeFloor, dragonIds, dragons, enemies, energyOf, enlist, fighterOf, FLOORS, floorLevel, lineupOf, NET, paceOf, playCrewReference, refundOf, replay, sameRank, seatOf, seats, step } from '../src/index.ts';
import type { Battle, DragonId, EnemyKind, Lineup, Seat, Souls } from '../src/index.ts';
import { advanceTo, beside, put, road, unleash, wait } from './field.ts';

const lineup = (team: readonly DragonId[], souls: Souls = {}): Lineup => ({ ranks: sameRank(team, 1), fusions: {}, souls });

function together(lineups: Lineup[], ...groups: [EnemyKind, number, number?][]): Battle {
  const { ranks, fusions, souls } = enlist(lineups);
  return createBattle(road(groups), 3, ranks, fusions, souls);
}

const [mine, theirs] = [fighterOf('okibi', 0), fighterOf('okibi', 1)];

describe('fighters', () => {
  it('keeps the name of a dragon for the first player, and gives another one to each player', () => {
    for (const breed of dragonIds) {
      const names = seats.map((seat) => fighterOf(breed, seat));
      expect(names[0]).toBe(breed);
      expect(new Set(names).size).toBe(seats.length);
      expect(names.map(breedOf)).toEqual(seats.map(() => breed));
      expect(names.map(seatOf)).toEqual(seats);
    }
  });

  it('shares twenty dragons between the players', () => {
    expect([2, 3, 4].map((players) => crewTeamSize(60, players))).toEqual([9, 6, 5]);
    expect([2, 3, 4].map((players) => crewTeamSize(1, players))).toEqual([3, 3, 3]);
  });
});

describe('a battle with two players', () => {
  it('lets both place the same dragon, each with their own energy', () => {
    const battle = together([lineup(['okibi']), lineup(['okibi', 'hibana'])], ['soldier', 1]);
    battle.energy = [dragons.okibi.cost, 50];
    wait(battle, 1, put(mine, beside(3)), put(theirs, beside(5)));
    expect(battle.dragons.map(({ id }) => id)).toEqual([mine, theirs]);
    expect(battle.energy).toEqual([0, 50 - dragons.okibi.cost]);
    expect(canPlace(battle, theirs, beside(6))).toBe('placed');
  });

  it('refuses a cell taken by the other player, or a dragon that the owner cannot pay', () => {
    const battle = together([lineup(['okibi']), lineup(['okibi'])], ['soldier', 1]);
    battle.energy = [50, 0];
    wait(battle, 1, put(mine, beside(3)));
    expect(canPlace(battle, theirs, beside(5))).toBe('energy');
    battle.energy = [0, 50];
    expect(canPlace(battle, theirs, beside(3))).toBe('blocked');
  });

  it('multiplies the health of the enemies by the number of players', () => {
    const healthWith = (players: number): number => advanceTo(together(Array.from({ length: players }, () => lineup(['okibi'])), ['soldier', 1]), 1).maxHealth;
    expect([2, 3, 4].map((players) => healthWith(players) / healthWith(1))).toEqual([2, 3, 4]);
  });

  it('pays everyone for each enemy defeated', () => {
    const battle = together([lineup(['okibi']), lineup(['okibi'])], ['soldier', 1]);
    const enemy = advanceTo(battle, 3000);
    const before = [...battle.energy];
    enemy.health = 0;
    const events = wait(battle, 1);
    expect(battle.energy).toEqual(before.map((energy) => energy + enemies.soldier.energy));
    expect(events.find(({ type }) => type === 'death')).toMatchObject({ energy: [enemies.soldier.energy, enemies.soldier.energy] });
  });

  it('gives the refund and the cost of a power to their owner only', () => {
    const battle = together([lineup(['okibi']), lineup(['okibi'])], ['soldier', 6]);
    battle.energy = [90, 90];
    advanceTo(battle, 3000);
    wait(battle, 1, put(mine, beside(3)), put(theirs, beside(4)));
    const [first, second] = [energyOf(battle, mine), energyOf(battle, theirs)];
    wait(battle, 1, unleash(theirs));
    expect(battle.energy).toEqual([first, second - dragons.okibi.power.cost]);
    expect(battle.recharge[mine] ?? 0).toBe(0);
    expect(battle.recharge[theirs]).toBeGreaterThan(0);
    wait(battle, 1, { type: 'retreat', dragon: mine });
    expect(battle.energy).toEqual([first + refundOf(battle, mine), second - dragons.okibi.power.cost]);
    expect(battle.dragons.map(({ id }) => id)).toEqual([theirs]);
  });

  it('gives back to each player what they brought', () => {
    const brought = [{ ranks: { okibi: 4, hibana: 7 }, fusions: { okibi: 2, hibana: 0 }, souls: { hibana: 'harvest' } }, { ranks: { okibi: 9 }, fusions: { okibi: 1 }, souls: {} }] satisfies Lineup[];
    expect([0, 1].map((seat) => lineupOf(enlist(brought), seat as Seat))).toEqual(brought);
  });

  it('keeps for its owner the harvest and the bloom of a Kodama, and what a soul gathers', () => {
    const gainsOf = (lineups: Lineup[], isBlooming = false): number[] => {
      const battle = together(lineups, ['soldier', 1]);
      battle.energy = lineups.map(() => 400);
      const enemy = advanceTo(battle, 3000);
      wait(battle, 1, ...battle.fighters.map((id, i) => put(id, beside(3 + i))));
      if (isBlooming) wait(battle, 1, unleash('kodama'));
      const before = [...battle.energy];
      enemy.health = 0;
      wait(battle, 1);
      return battle.energy.map((energy, seat) => energy - before[seat]!);
    };
    const { energy: worth } = enemies.soldier;
    expect(gainsOf([lineup(['kodama']), lineup(['okibi'])])).toEqual([worth + 1, worth]);
    expect(gainsOf([lineup(['kodama']), lineup(['kodama'])])).toEqual([worth + 1, worth + 1]);
    expect(gainsOf([lineup(['kodama']), lineup(['okibi'])], true)).toEqual([2 * (worth + 1), worth]);

    const harvests = Array.from({ length: 40 }, (_, seed) => {
      const { ranks, fusions, souls } = enlist([lineup(['okibi'], { okibi: 'harvest' }), lineup(['okibi'])]);
      const battle = createBattle(road([['soldier', 1]]), seed, ranks, fusions, souls);
      battle.energy = [400, 400];
      const enemy = advanceTo(battle, 3000);
      wait(battle, 1, put(mine, beside(3)), put(theirs, beside(4)));
      const before = [...battle.energy];
      enemy.health = 0;
      wait(battle, 1);
      return battle.energy.map((energy, seat) => energy - before[seat]!);
    });
    expect(new Set(harvests.map(([own]) => own))).toEqual(new Set([enemies.soldier.energy, enemies.soldier.energy + 1]));
    expect(new Set(harvests.map(([, other]) => other))).toEqual(new Set([enemies.soldier.energy]));
  });

  it('does not add up the songs of two Tsukikage', () => {
    const paceWith = (singers: number): number => {
      const battle = together([lineup(['okibi', 'tsukikage']), lineup(singers > 1 ? ['tsukikage'] : ['hibana'])], ['soldier', 1]);
      battle.energy = [400, 400];
      wait(battle, 1, ...battle.fighters.map((id, i) => put(id, beside(3 + i))));
      return paceOf(battle, battle.dragons.find(({ id }) => id === mine)!);
    };
    expect(paceWith(2)).toBe(paceWith(1));
    expect(paceWith(1)).toBeGreaterThan(100);
  });

  it('lets anyone free a dragon caught in a net', () => {
    const battle = together([lineup(['okibi']), lineup(['okibi'])], ['soldier', 1]);
    battle.energy = [50, 50];
    wait(battle, 1, put(mine, beside(3)), put(theirs, beside(5)));
    battle.dragons[1]!.held = NET.hold;
    wait(battle, 1, { type: 'free', dragon: theirs });
    expect(battle.dragons[1]!.held).toBe(0);
  });
});

describe('the battles of reference with several players', () => {
  it('give the fingerprint of this version', () => {
    expect(combineCrewFingerprints(1, CREW_GAMES)).toBe(CREW_FINGERPRINT);
  }, 120_000);

  it('are the same when they are played again, tick by tick', () => {
    for (const game of [1, 2, 3, 6]) {
      const { battle, recording, crew, seed } = playCrewReference(game);
      const again = createBattle(battle.level, seed, crew.ranks, crew.fusions, crew.souls);
      for (let next = 0; again.status === 'running'; ) {
        const commands = [];
        while (recording[next]?.tick === again.tick) commands.push(recording[next++]!.command);
        step(again, commands);
      }
      expect(again.fingerprint).toBe(battle.fingerprint);
      expect(replay(battle.level, seed, crew.ranks, recording, crew.fusions, crew.souls).fingerprint).toBe(battle.fingerprint);
    }
  });
});

describe('the floors of Tenkaku', () => {
  const floors = Array.from({ length: FLOORS }, (_, i) => describeFloor(i + 1));

  it('climb from three to sixty, four in each land, with a boss on the last', () => {
    expect(floors.map(({ difficulty }) => difficulty)).toEqual(floors.map(({ floor }) => 3 * floor));
    expect(new Set(floors.map(({ biome }) => biome)).size).toBe(5);
    expect(floors.filter(({ boss }) => boss).map(({ floor }) => floor)).toEqual([4, 8, 12, 16, 20]);
  });

  it('have their own names', () => {
    expect(new Set(floors.map(({ floor }) => floorLevel(floor, 2).id)).size).toBe(FLOORS);
    expect(floorLevel(1, 2).name).toBe('Tenkaku, étage 1');
  });
});
