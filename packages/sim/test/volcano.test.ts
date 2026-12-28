import { describe, expect, it } from 'vitest';
import { buildableCells, challengeState, createBattle, enemies, FORGE, fromOffset, isHalted, isMolten, isScorched, LAVA, parseTerrain, SHELL, step, trainingLevel, volcano } from '../src/index.ts';
import type { Battle, BattleEvent, Enemy, EnemyKind, Level } from '../src/index.ts';
import { advanceTo, beside, field, lostBy, put, road, wait } from './field.ts';

const slope = (...groups: [EnemyKind, number, number?][]): Level => ({ ...road(groups), lava: true });
const from = (step: number): number => LAVA.first + step * LAVA.pace;

function justBefore(kind: EnemyKind): { battle: Battle; enemy: Enemy } {
  const battle = createBattle(slope([kind, 1]), 1);
  const enemy = advanceTo(battle, 1);
  while (battle.tick < LAVA.first - 1) {
    enemy.progress = 2000;
    step(battle, []);
  }
  return { battle, enemy };
}

describe('the lava', () => {
  const level = slope(['soldier', 1]);

  it('runs down the road one cell after the other, and stays four seconds on each', () => {
    for (const step of [0, 1, 9]) {
      const molten = Array.from({ length: LAVA.first + 2 * LAVA.every }, (_, tick) => isMolten(level, step, tick));
      expect(molten.indexOf(true)).toBe(from(step));
      expect(molten.slice(from(step), from(step) + LAVA.every).filter(Boolean)).toHaveLength(LAVA.ticks);
      expect(molten[from(step) + LAVA.every]).toBe(true);
    }
    expect(isMolten(level, -1, LAVA.first)).toBe(false);
    expect(isMolten({ ...level, lava: undefined as never }, 0, LAVA.first)).toBe(false);
  });

  it('is gone from the longest road before it comes back', () => {
    const longest = Math.max(...volcano.map(({ rows }) => parseTerrain(rows).path.length));
    expect((longest - 1) * LAVA.pace + LAVA.ticks).toBeLessThan(LAVA.every);
  });

  it('burns a fifth of the life of a walker it runs over, and much less of a boss', () => {
    const burntOf = (kind: EnemyKind): number => {
      const { battle, enemy } = justBefore(kind);
      wait(battle, LAVA.every - 1);
      return lostBy(enemy) / enemy.maxHealth;
    };
    expect(burntOf('soldier')).toBeGreaterThan(0.15);
    expect(burntOf('soldier')).toBeLessThan(0.4);
    expect(burntOf('huntsman')).toBeGreaterThan(0.02);
    expect(burntOf('huntsman')).toBeLessThan(burntOf('soldier') / 2);
  });

  it('does nothing to those who fly', () => {
    const { battle, enemy } = justBefore('glider');
    wait(battle, LAVA.every - 1);
    expect(lostBy(enemy)).toBe(0);
  });

  it('defeats a walker for good, with its energy', () => {
    const { battle, enemy } = justBefore('soldier');
    enemy.health = 1;
    const energy = battle.energy[0]!;
    const events: BattleEvent[] = wait(battle, 140);
    expect(events.filter(({ type }) => type === 'death')).toHaveLength(1);
    expect(battle.energy[0]).toBe(energy + enemies.soldier.energy);
    expect(battle.status).toBe('won');
  });

  it('stops the dragons beside it while it passes, and only those', () => {
    const [near, far] = [beside(6), fromOffset(6, 0)];
    const hot = Array.from({ length: LAVA.first + LAVA.every }, (_, tick) => isScorched(level, near, tick));
    expect(hot.indexOf(true)).toBe(from(6));
    expect(hot.filter(Boolean)).toHaveLength(LAVA.ticks + LAVA.pace);
    expect(Array.from({ length: LAVA.first + LAVA.every }, (_, tick) => isHalted(level, far, tick))).not.toContain(true);
    const shotsAt = (hex: typeof near): number => {
      const battle = createBattle(slope(['colossus', 12, 30]), 1);
      step(battle, [put('shizuku', hex)]);
      while (battle.tick < from(6)) step(battle, []);
      return wait(battle, LAVA.ticks - 1).filter(({ type }) => type === 'attack').length;
    };
    expect(shotsAt(near)).toBe(0);
    expect(shotsAt(far)).toBeGreaterThan(1);
  });
});

describe('plated hunters', () => {
  it('lose their armour after six hits, and take full damage afterwards', () => {
    const battle = field(['plated', 1]);
    step(battle, [put('hibana', beside(4))]);
    const plated = advanceTo(battle, 1);
    const losses: number[] = [];
    while (losses.length < SHELL.hits + 2) {
      const [before, shell] = [plated.health, plated.shell];
      step(battle, []);
      if (plated.health === before) continue;
      losses.push(before - plated.health);
      expect(plated.shell).toBe(Math.max(0, shell - 1));
    }
    const full = losses.at(-1)!;
    expect(new Set(losses.slice(0, SHELL.hits))).toEqual(new Set([Math.trunc((full * (100 - SHELL.percent)) / 100)]));
    expect(losses[SHELL.hits]).toBe(full);
  });
});

describe('the smith', () => {
  function untilForge(battle: Battle): Extract<BattleEvent, { type: 'forge' }> {
    for (let i = 0; i < 2 * FORGE.every; i++) {
      const forged = step(battle, []).find((event) => event.type === 'forge');
      if (forged) return forged;
    }
    throw new Error('No armour');
  }

  it('gives an armour to the enemies around him three seconds after he comes, not to himself', () => {
    const battle = field(['smith', 1], ['bearer', 3, 30], ['runner', 1, 1]);
    while (!battle.enemies.some(({ kind }) => kind === 'smith')) step(battle, []);
    const smith = battle.enemies.find(({ kind }) => kind === 'smith')!;
    const { enemies: armed } = untilForge(battle);
    expect(battle.tick - smith.born).toBe(FORGE.first);
    expect(armed.length).toBeGreaterThan(0);
    expect(armed).not.toContain(smith.id);
    expect(smith.shell).toBe(0);
    for (const enemy of battle.enemies) expect(enemy.shell, enemy.kind).toBe(armed.includes(enemy.id) ? FORGE.hits : 0);
  });

  it('puts on an armour himself when he is alone, and does it again every ten seconds', () => {
    const battle = field(['smith', 1]);
    const smith = advanceTo(battle, 1);
    for (const age of [FORGE.first, FORGE.first + FORGE.every]) {
      expect(untilForge(battle).enemies).toEqual([smith.id]);
      expect(battle.tick - smith.born).toBe(age);
      expect(smith.shell).toBe(FORGE.hits);
      smith.shell = 0;
    }
    expect(challengeState(battle, 'unforged')).toBe('open');
  });

  it('never weakens an armour that is still whole', () => {
    const battle = field(['smith', 1], ['plated', 1], ['soldier', 1]);
    while (battle.enemies.length < 3) step(battle, []);
    const [smith, plated, soldier] = (['smith', 'plated', 'soldier'] as const).map((kind) => battle.enemies.find((enemy) => enemy.kind === kind)!);
    while (battle.tick - smith!.born < FORGE.first - 1) step(battle, []);
    for (const enemy of battle.enemies) enemy.progress = smith!.progress;
    step(battle, []);
    expect([plated!.shell, soldier!.shell]).toEqual([SHELL.hits, FORGE.hits]);
  });

  it('fails the challenge of his den as soon as he arms four enemies at once', () => {
    const stateWith = (count: number): string => {
      const battle = field(['smith', 1], ['bearer', count, 4]);
      while (battle.enemies.length < count + 1) step(battle, []);
      const smith = battle.enemies.find(({ kind }) => kind === 'smith')!;
      while (battle.tick - smith.born < FORGE.first - 1) step(battle, []);
      for (const enemy of battle.enemies) enemy.progress = smith.progress;
      step(battle, []);
      return challengeState(battle, 'unforged');
    };
    expect(stateWith(3)).toBe('open');
    expect(stateWith(4)).toBe('failed');
  });
});

describe('the terrains of the volcano', () => {
  it('all have lava and safe cells within reach of the road', () => {
    expect(volcano).toHaveLength(27);
    for (let place = 0; place < volcano.length; place++) {
      const level = trainingLevel('siege', 8, place, 'volcano');
      expect(level.lava).toBe(true);
      const safe = buildableCells(level).filter((hex) => !level.path.some((_, step) => isScorched(level, hex, from(step))));
      expect(safe.length, `terrain ${place}`).toBeGreaterThanOrEqual(8);
    }
  });

  it('is the only biome with lava', () => {
    for (const biome of ['forest', 'marsh', 'reef', 'storm'] as const) expect(trainingLevel('siege', 8, 1, biome).lava).toBeUndefined();
  });
});
