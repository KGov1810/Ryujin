import { describe, expect, it } from 'vitest';
import { buildableCells, canUnleash, companionsAt, createBattle, dragonIds, dragons, enemies, forestEdge, hexDistance, lessonLevel, sameRank, starterIds, STARTING_TEAM, step } from '../src/index.ts';
import type { Battle, DragonId, Hex } from '../src/index.ts';

const LONGEST = 150 * 20;

const launchers = dragonIds.filter((id) => !dragons[id].power.echoes && !dragons[id].power.hastens);

const placesOf = (dragon: DragonId): Hex[] => (dragons[dragon].holds ? forestEdge.path : buildableCells(lessonLevel(dragon)));

function fight(dragon: DragonId, hex: Hex | null, usesPower: boolean): { battle: Battle; power: { kills: number; left: number } | null } {
  const battle = createBattle(lessonLevel(dragon), 7, sameRank([dragon], 1));
  let power: { kills: number; left: number } | null = null;
  step(battle, hex ? [{ type: 'place', dragon, hex }] : []);
  while (battle.status === 'running' && battle.tick < LONGEST) {
    const isReady = canUnleash(battle, dragon) === 'ok';
    if (isReady) power ??= { kills: Object.values(battle.kills).reduce((sum, count) => sum + count, 0), left: battle.enemies.length + battle.spawns.length - battle.spawned };
    step(battle, isReady && usesPower ? [{ type: 'power', dragon }] : []);
  }
  return { battle, power };
}

describe('the guided battle', () => {
  it('lets every dragon whose power works alone use it, wherever it stands', () => {
    for (const dragon of launchers) {
      const places = placesOf(dragon).filter((hex) => fight(dragon, hex, true).battle.dragons.length > 0);
      expect(places.length, dragon).toBeGreaterThan(9);
      for (const hex of places) {
        const { battle, power } = fight(dragon, hex, true);
        expect(battle.status, `${dragon} at ${hex.q}, ${hex.r}`).toBe('won');
        expect(power?.left ?? 0, `${dragon} at ${hex.q}, ${hex.r}`).toBeGreaterThan(0);
        expect(power?.kills ?? 0, `${dragon} at ${hex.q}, ${hex.r}`).toBeGreaterThanOrEqual(1);
        expect(battle.stats.powers).toBeGreaterThan(0);
      }
    }
  });

  it('is a level of its own for each dragon, so that the next one opens with the right energy', () => {
    expect(new Set(dragonIds.map((dragon) => lessonLevel(dragon).id)).size).toBe(dragonIds.length);
  });

  it('cannot be lost, even without a dragon', () => {
    const { waves, lives } = lessonLevel('okibi');
    const damage = waves.flatMap(({ groups }) => groups).reduce((sum, { enemy, count }) => sum + enemies[enemy].damage * count, 0);
    expect(damage).toBeLessThan(lives);
    expect(fight('okibi', null, false).battle.status).toBe('won');
  });

  it('asks for a few victories before the power, never for the dragon itself', () => {
    for (const dragon of dragonIds) {
      const { cost, power } = dragons[dragon];
      const missing = cost + power.cost - lessonLevel(dragon).startEnergy;
      expect(missing, dragon).toBe(3);
      expect(lessonLevel(dragon).startEnergy, dragon).toBeGreaterThanOrEqual(cost);
    }
  });

  it('only leaves cells beside the path', () => {
    const cells = buildableCells(lessonLevel('okibi'));
    for (const hex of cells) expect(Math.min(...forestEdge.path.map((step) => hexDistance(step, hex)))).toBe(1);
  });
});

describe('the dragons offered to a new player', () => {
  it('are the same three commons for everyone, one then two', () => {
    expect([companionsAt(0, []), companionsAt(1, ['okibi']), companionsAt(2, ['okibi'])]).toEqual([['okibi'], [], ['shizuku', 'hibana']]);
    for (const id of starterIds) expect(dragons[id].rarity).toBe('common');
  });

  it('are never one the player already has', () => {
    for (const first of dragonIds) {
      const team = [first, ...companionsAt(2, [first])];
      expect(new Set(team).size, first).toBe(STARTING_TEAM);
    }
  });
});
