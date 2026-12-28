import { describe, expect, it } from 'vitest';
import { canPlace, canUnleash, createBattle, step } from '../src/battle.ts';
import type { Battle, Command } from '../src/battle.ts';
import { dragons } from '../src/dragons.ts';
import type { DragonId } from '../src/dragons.ts';
import { fromOffset, hexDistance } from '../src/hex.ts';
import { forestEdge } from '../src/levels.ts';
import type { Level } from '../src/levels.ts';
import { enemyPosition } from '../src/routes.ts';

const besidePath = fromOffset(3, 1);

function levelWith(overrides: Partial<Level>): Level {
  return { ...forestEdge, ...overrides };
}

function run(battle: Battle, ticks: number, first: Command[] = []) {
  const events = [...step(battle, first)];
  for (let i = 1; i < ticks; i++) events.push(...step(battle, []));
  return events;
}

const loneSoldier: Level = levelWith({ waves: [{ delay: 0, groups: [{ enemy: 'soldier', count: 1, every: 20 }] }] });

describe('level', () => {
  it('has a continuous path from the gate to the sanctuary', () => {
    const path = forestEdge.path;
    path.slice(1).forEach((cell, i) => expect(hexDistance(path[i]!, cell)).toBe(1));
  });
});

describe('enemies', () => {
  it('walk along the path and wound the sanctuary at the end', () => {
    const battle = createBattle(loneSoldier, 1);
    const events = run(battle, 20 * 60);
    expect(events.some((e) => e.type === 'leak')).toBe(true);
    expect(battle.lives).toBe(19);
  });

  it('move twice as fast when they are runners', () => {
    const soldier = createBattle(loneSoldier, 1);
    const runner = createBattle(levelWith({ waves: [{ delay: 0, groups: [{ enemy: 'runner', count: 1, every: 20 }] }] }), 1);
    run(soldier, 100);
    run(runner, 100);
    expect(runner.enemies[0]!.progress).toBe(soldier.enemies[0]!.progress * 2);
  });

  it('expose a position on the path', () => {
    const battle = createBattle(loneSoldier, 1);
    run(battle, 50);
    const position = enemyPosition(battle.level, battle.enemies[0]!.progress);
    expect(Number.isInteger(position.x) && Number.isInteger(position.z)).toBe(true);
  });
});

describe('outcome', () => {
  it('is a defeat when the sanctuary has no life left', () => {
    const battle = createBattle(forestEdge, 1);
    run(battle, 20 * 60 * 8);
    expect(battle.lives).toBe(0);
    expect(battle.status).toBe('lost');
  });

  it('is a victory when every wave is beaten', () => {
    const battle = createBattle(levelWith({ waves: [{ delay: 0, groups: [{ enemy: 'soldier', count: 1, every: 20 }] }], startEnergy: 9 }), 1);
    run(battle, 20 * 60, [{ type: 'place', dragon: 'hibana', hex: besidePath }]);
    expect(battle.status).toBe('won');
  });
});

describe('energy', () => {
  it('is spent when a dragon lands', () => {
    const battle = createBattle(levelWith({ startEnergy: 10 }), 1);
    step(battle, [{ type: 'place', dragon: 'okibi', hex: besidePath }]);
    expect(battle.energy[0]).toBe(10 - dragons.okibi.cost);
  });

  it('never grows with time alone', () => {
    const battle = createBattle(loneSoldier, 1);
    run(battle, 200);
    expect(battle.energy[0]).toBe(loneSoldier.startEnergy);
  });

  it('comes from beaten enemies', () => {
    const battle = createBattle(levelWith({ ...loneSoldier, startEnergy: 3 }), 1);
    run(battle, 20 * 60, [{ type: 'place', dragon: 'hibana', hex: besidePath }]);
    expect(battle.energy[0]).toBe(1);
  });

  it('comes once every three beaten swarm enemies', () => {
    const battle = createBattle(levelWith({ startEnergy: 3, waves: [{ delay: 0, groups: [{ enemy: 'swarm', count: 6, every: 30 }] }] }), 1);
    run(battle, 20 * 60, [{ type: 'place', dragon: 'hibana', hex: besidePath }]);
    expect(battle.enemies).toHaveLength(0);
    expect(battle.lives).toBe(20);
    expect(battle.energy[0]).toBe(2);
  });

  it('is half refunded when a dragon leaves', () => {
    const battle = createBattle(levelWith({ startEnergy: 3 }), 1);
    step(battle, [{ type: 'place', dragon: 'okibi', hex: besidePath }]);
    step(battle, [{ type: 'retreat', dragon: 'okibi' }]);
    expect(battle.dragons).toHaveLength(0);
    expect(battle.energy[0]).toBe(1);
  });
});

describe('placement', () => {
  it('is refused on the path', () => {
    expect(canPlace(createBattle(forestEdge, 1), 'okibi', forestEdge.path[3]!)).toBe('blocked');
  });

  it('is refused on an obstacle', () => {
    expect(canPlace(createBattle(forestEdge, 1), 'okibi', forestEdge.obstacles[0]!)).toBe('blocked');
  });

  it('is refused outside the terrain', () => {
    expect(canPlace(createBattle(forestEdge, 1), 'okibi', { q: 99, r: 99 })).toBe('blocked');
  });

  it('is refused without enough energy', () => {
    const battle = createBattle(levelWith({ startEnergy: 5 }), 1);
    step(battle, [{ type: 'place', dragon: 'okibi', hex: besidePath }]);
    expect(canPlace(battle, 'shizuku', fromOffset(2, 1))).toBe('energy');
  });

  it('is refused twice for the same dragon', () => {
    const battle = createBattle(levelWith({ startEnergy: 20 }), 1);
    step(battle, [{ type: 'place', dragon: 'okibi', hex: besidePath }]);
    expect(canPlace(battle, 'okibi', fromOffset(2, 1))).toBe('placed');
  });

  it('is refused on an occupied cell', () => {
    const battle = createBattle(levelWith({ startEnergy: 20 }), 1);
    step(battle, [{ type: 'place', dragon: 'okibi', hex: besidePath }]);
    expect(canPlace(battle, 'hibana', besidePath)).toBe('blocked');
  });

  it('changes nothing when it is refused', () => {
    const battle = createBattle(forestEdge, 1);
    step(battle, [{ type: 'place', dragon: 'okibi', hex: forestEdge.path[3]! }]);
    expect(battle.dragons).toHaveLength(0);
    expect(battle.energy[0]).toBe(forestEdge.startEnergy);
  });
});

describe('abilities', () => {
  const crowd = levelWith({ startEnergy: 20, waves: [{ delay: 0, groups: [{ enemy: 'soldier', count: 6, every: 8 }] }] });

  it('lets Okibi burn several enemies with one breath', () => {
    const battle = createBattle(crowd, 1);
    let burned = 0;
    let widest = 0;
    step(battle, [{ type: 'place', dragon: 'okibi', hex: besidePath }]);
    for (let i = 0; i < 400; i++) {
      for (const event of step(battle, [])) if (event.type === 'attack') widest = Math.max(widest, event.targets.length);
      burned = Math.max(burned, battle.enemies.filter((e) => e.burnTicks > 0).length);
    }
    expect(widest).toBeGreaterThan(1);
    expect(burned).toBeGreaterThan(1);
  });

  it('keeps burning for three seconds after a breath', () => {
    expect(dragons.okibi.burn).toEqual(expect.objectContaining({ ticks: 60 }));
  });

  it('lets Shizuku slow its target by a quarter for two seconds', () => {
    const battle = createBattle(crowd, 1);
    const events = run(battle, 120, [{ type: 'place', dragon: 'shizuku', hex: besidePath }]);
    expect(events.some((e) => e.type === 'attack' && e.dragon === 'shizuku')).toBe(true);
    expect(battle.enemies.some((e) => e.slowTicks > 0 && e.slowPercent === 25)).toBe(true);
    expect(dragons.shizuku.slow).toEqual({ percent: 25, ticks: 40 });
  });

  it('lets Hibana strike a second enemy close to the first', () => {
    const battle = createBattle(crowd, 1);
    const events = run(battle, 200, [{ type: 'place', dragon: 'hibana', hex: besidePath }]);
    const strikes = events.filter((e) => e.type === 'attack');
    expect(strikes.some((e) => e.type === 'attack' && e.targets.length === 2)).toBe(true);
    expect(strikes.every((e) => e.type === 'attack' && e.targets.length <= 2)).toBe(true);
  });

  it('never reaches past the range of the dragon', () => {
    const battle = createBattle(crowd, 1);
    const far = fromOffset(6, 9);
    const events = run(battle, 100, [{ type: 'place', dragon: 'okibi', hex: far }]);
    expect(events.some((e) => e.type === 'attack')).toBe(false);
  });
});

describe('special powers', () => {
  const crowd = levelWith({ startEnergy: 60, waves: [{ delay: 0, groups: [{ enemy: 'soldier', count: 12, every: 6 }] }] });

  function battleWith(dragon: DragonId, ticks: number, level: Level = crowd): Battle {
    const battle = createBattle(level, 1);
    run(battle, ticks, [{ type: 'place', dragon, hex: besidePath }]);
    return battle;
  }

  it('cost energy once', () => {
    const battle = battleWith('okibi', 60);
    const before = battle.energy[0]!;
    const killed = step(battle, [{ type: 'power', dragon: 'okibi' }]).filter((e) => e.type === 'death').length;
    expect(battle.energy[0]).toBe(before - dragons.okibi.power.cost + killed);
  });

  it('are refused while the dragon is absent', () => {
    expect(canUnleash(createBattle(crowd, 1), 'okibi')).toBe('absent');
  });

  it('are refused without enough energy', () => {
    const battle = battleWith('okibi', 60, { ...crowd, startEnergy: 3 });
    expect(canUnleash(battle, 'okibi')).toBe('energy');
  });

  it('are refused when no enemy is within reach', () => {
    const battle = createBattle(levelWith({ startEnergy: 60 }), 1);
    step(battle, [{ type: 'place', dragon: 'okibi', hex: besidePath }]);
    expect(canUnleash(battle, 'okibi')).toBe('empty');
  });

  it('need to recharge before the next use', () => {
    const battle = battleWith('shizuku', 60, { ...crowd, lives: 999, waves: crowd.waves.map((wave) => ({ ...wave, health: 9000 })) });
    step(battle, [{ type: 'power', dragon: 'shizuku' }]);
    expect(canUnleash(battle, 'shizuku')).toBe('recharging');
    run(battle, dragons.shizuku.power.recharge);
    expect(battle.recharge.shizuku).toBe(0);
  });

  it('keep recharging when the dragon leaves and comes back', () => {
    const battle = battleWith('shizuku', 60);
    step(battle, [{ type: 'power', dragon: 'shizuku' }]);
    step(battle, [{ type: 'retreat', dragon: 'shizuku' }]);
    step(battle, [{ type: 'place', dragon: 'shizuku', hex: besidePath }]);
    expect(canUnleash(battle, 'shizuku')).toBe('recharging');
  });

  it('change nothing when they are refused', () => {
    const battle = createBattle(crowd, 1);
    step(battle, [{ type: 'power', dragon: 'okibi' }]);
    expect(battle.energy[0]).toBe(60);
    expect(battle.recharge.okibi).toBe(0);
  });

  it('let Okibi hit every enemy around him, even behind his back', () => {
    const battle = battleWith('okibi', 100);
    const near = battle.enemies.length;
    const blast = step(battle, [{ type: 'power', dragon: 'okibi' }]).find((e) => e.type === 'power');
    expect(blast?.type === 'power' && blast.targets.length).toBeGreaterThan(near / 2);
  });

  it('let Shizuku nearly stop the enemies she reaches', () => {
    const battle = battleWith('shizuku', 100);
    step(battle, [{ type: 'power', dragon: 'shizuku' }]);
    expect(battle.enemies.some((e) => e.slowPercent === dragons.shizuku.power.slow!.percent)).toBe(true);
  });

  it('are not weakened by a regular bubble', () => {
    const battle = battleWith('shizuku', 100);
    const wave = step(battle, [{ type: 'power', dragon: 'shizuku' }]).find((e) => e.type === 'power');
    const hit = wave?.type === 'power' ? wave.targets : [];
    run(battle, 25);
    const survivors = battle.enemies.filter((e) => hit.includes(e.id));
    expect(survivors.length).toBeGreaterThan(0);
    expect(survivors.every((e) => e.slowPercent === dragons.shizuku.power.slow!.percent)).toBe(true);
  });

  it('let Hibana strike the most advanced enemies anywhere', () => {
    const battle = createBattle(crowd, 1);
    run(battle, 160, [{ type: 'place', dragon: 'hibana', hex: fromOffset(6, 9) }]);
    const lead = battle.enemies.reduce((a, b) => (b.progress > a.progress ? b : a)).id;
    const storm = step(battle, [{ type: 'power', dragon: 'hibana' }]).find((e) => e.type === 'power');
    expect(storm?.type === 'power' && storm.targets[0]).toBe(lead);
    expect(storm?.type === 'power' && storm.targets.length).toBe(dragons.hibana.power.strikes);
  });
});

describe('fingerprint', () => {
  it('is identical for the same seed and commands', () => {
    const a = createBattle(forestEdge, 9);
    const b = createBattle(forestEdge, 9);
    run(a, 900, [{ type: 'place', dragon: 'okibi', hex: besidePath }]);
    run(b, 900, [{ type: 'place', dragon: 'okibi', hex: besidePath }]);
    expect(a.fingerprint).toBe(b.fingerprint);
  });

  it('changes when a dragon lands elsewhere', () => {
    const a = createBattle(forestEdge, 9);
    const b = createBattle(forestEdge, 9);
    run(a, 900, [{ type: 'place', dragon: 'okibi', hex: besidePath }]);
    run(b, 900, [{ type: 'place', dragon: 'okibi', hex: fromOffset(2, 1) }]);
    expect(a.fingerprint).not.toBe(b.fingerprint);
  });
});
