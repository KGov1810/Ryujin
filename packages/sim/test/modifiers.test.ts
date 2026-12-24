import { describe, expect, it } from 'vitest';
import {
  canCall,
  challengeState,
  createBattle,
  dragons,
  enemies,
  enemyPosition,
  forestEdge,
  fromOffset,
  hexDistance,
  isChallengeWon,
  powerCostOf,
  powerRangeOf,
  rangeOf,
  routeLength,
  step,
  toPlane,
} from '../src/index.ts';
import type { Battle, EnemyKind, Level } from '../src/index.ts';

const wave = (enemy: EnemyKind, count = 1, delay = 1, health = 100) => ({ delay, health, groups: [{ enemy, count, every: 1 }] });
const level = (changes: Partial<Level>): Level => ({ ...forestEdge, startEnergy: 99, waves: [wave('soldier')], ...changes });
const spot = fromOffset(3, 3);

function run(battle: Battle, ticks: number): Battle {
  for (let i = 0; i < ticks; i++) step(battle, []);
  return battle;
}

describe('special cells', () => {
  it('adds one cell of range on high rocks, for attacks and powers', () => {
    const high = level({ highlands: [spot] });
    expect(rangeOf({ level: high, souls: {} }, 'okibi', spot)).toBe(dragons.okibi.range + 1);
    expect(rangeOf({ level: high, souls: {} }, 'okibi', fromOffset(2, 3))).toBe(dragons.okibi.range);
    expect(powerRangeOf(high, 'okibi', spot)).toBe(dragons.okibi.power.range! + 1);
    expect(powerRangeOf(high, 'hibana', spot)).toBe(Infinity);
  });

  it('adds a quarter of damage in stone circles', () => {
    const hurt = (changes: Partial<Level>): number => {
      const battle = createBattle(level({ waves: [wave('soldier', 1, 1, 1000)], path: [fromOffset(3, 2), fromOffset(4, 2), fromOffset(5, 2)], ...changes }), 1);
      step(battle, [{ type: 'place', dragon: 'hibana', hex: spot }]);
      while (battle.enemies.every((e) => e.health === e.maxHealth)) step(battle, []);
      return battle.enemies[0]!.maxHealth - battle.enemies[0]!.health;
    };
    expect(hurt({})).toBe(dragons.hibana.damage * 100);
    expect(hurt({ circles: [spot] })).toBe(dragons.hibana.damage * 125);
  });
});

describe('special rules', () => {
  it('shortens ranges in the fog, never below one cell', () => {
    expect(rangeOf({ level: level({ rule: 'fog' }), souls: {} }, 'okibi', spot)).toBe(1);
    expect(rangeOf({ level: level({ rule: 'fog' }), souls: {} }, 'hibana', spot)).toBe(2);
    expect(rangeOf({ level: level({ rule: 'fog', highlands: [spot] }), souls: {} }, 'hibana', spot)).toBe(3);
  });

  it('makes enemies a fifth faster on a forced march', () => {
    const progress = (changes: Partial<Level>) => run(createBattle(level(changes), 1), 50).enemies[0]!.progress;
    expect(progress({ rule: 'march' })).toBe((progress({}) * 6) / 5);
  });

  it('makes powers cheaper in a fury', () => {
    expect(powerCostOf({ level: level({ rule: 'fury' }), souls: {} }, 'okibi')).toBe(7);
    expect(powerCostOf({ level: level({}), souls: {} }, 'okibi')).toBe(10);
  });

  it('splits walkers between two entrances', () => {
    const detour = [fromOffset(6, 0), ...forestEdge.path.slice(5)];
    const battle = run(createBattle(level({ detour, waves: [wave('soldier', 6)] }), 1), 20);
    expect(battle.enemies.filter((e) => e.route === 'detour')).toHaveLength(3);
    expect(battle.enemies.filter((e) => e.route === 'path')).toHaveLength(3);
  });
});

describe('gliders', () => {
  const sky = level({ waves: [wave('glider')] });

  it('fly straight to the sanctuary', () => {
    const start = forestEdge.path[0]!;
    const goal = forestEdge.path.at(-1)!;
    expect(routeLength(sky, 'air')).toBe(hexDistance(start, goal) * 1000);
    expect(enemyPosition(sky, 0, 'air')).toEqual(toPlane(start));
    expect(enemyPosition(sky, routeLength(sky, 'air'), 'air')).toEqual(toPlane(goal));
    const half = enemyPosition(sky, routeLength(sky, 'air') / 2, 'air');
    expect(half.x).toBe(Math.trunc((toPlane(start).x + toPlane(goal).x) / 2));
  });

  it('hurt the sanctuary and give two energy when beaten', () => {
    const battle = createBattle(sky, 1);
    while (battle.status === 'running') step(battle, []);
    expect([battle.lives, battle.stats.leaks.glider]).toEqual([19, 1]);
    expect(enemies.glider.energy).toBe(2);
  });

  it('are targeted before walkers when they are closer to the sanctuary', () => {
    const near = [fromOffset(3, 2), fromOffset(3, 3), fromOffset(3, 4)];
    const battle = createBattle(level({ path: near, waves: [{ delay: 1, health: 5000, groups: [{ enemy: 'soldier', count: 1, every: 1 }, { enemy: 'glider', count: 1, every: 1 }] }] }), 3);
    battle.enemies = [];
    step(battle, [{ type: 'place', dragon: 'shizuku', hex: fromOffset(2, 3) }]);
    let targets: number[] = [];
    while (targets.length === 0) targets = step(battle, []).flatMap((e) => (e.type === 'attack' ? e.targets : []));
    const left = battle.enemies.map((e) => ({ id: e.id, remaining: routeLength(battle.level, e.route) - e.progress })).sort((a, b) => a.remaining - b.remaining);
    expect(targets[0]).toBe(left[0]!.id);
  });
});

describe('calling the next wave', () => {
  const calm = level({ waves: [wave('soldier', 1, 5), wave('soldier', 2, 400), wave('soldier', 1, 400)] });

  it('sends it at once, then keeps the usual rhythm', () => {
    const battle = run(createBattle(calm, 1), 12);
    expect([battle.wave, canCall(battle)]).toEqual([1, true]);
    step(battle, [{ type: 'call' }]);
    expect(battle.wave).toBe(2);
    run(battle, 380);
    expect(battle.wave).toBe(2);
    run(battle, 40);
    expect(battle.wave).toBe(3);
  });

  it('is refused while a wave is still arriving, or after the last one', () => {
    const battle = createBattle(level({ waves: [{ delay: 1, health: 100, groups: [{ enemy: 'soldier', count: 5, every: 30 }] }, wave('soldier', 1, 10)] }), 1);
    run(battle, 20);
    expect(canCall(battle)).toBe(false);
    const before = battle.ahead;
    step(battle, [{ type: 'call' }]);
    expect([battle.ahead, battle.stats.calls]).toEqual([before, 0]);
    run(battle, 200);
    expect(canCall(battle)).toBe(false);
  });
});

describe('challenges', () => {
  const leaked = (kind: EnemyKind) => ({ ...createBattle(forestEdge, 1).stats.leaks, [kind]: 1 });
  const finished = (changes: Partial<Battle['stats']>, lives = 20, status: Battle['status'] = 'won'): Battle => {
    const battle = createBattle(forestEdge, 1);
    return { ...battle, lives, status, stats: { ...battle.stats, ...changes } };
  };

  it.each([
    ['untouched', finished({}), finished({}, 19)],
    ['steadfast', finished({}), finished({ retreats: 1 })],
    ['duo', finished({ placed: ['okibi', 'hibana'] }), finished({ placed: ['okibi', 'hibana', 'shizuku'] })],
    ['grounded', finished({}), finished({ leaks: leaked('glider') })],
    ['toppled', finished({}), finished({ leaks: leaked('colossus') })],
    ['powerful', finished({ powers: 5 }), finished({ powers: 4 })],
    ['burst', finished({ widestPower: 8 }), finished({ widestPower: 7 })],
    ['swift', finished({ calls: 3 }), finished({ calls: 2 })],
  ] as const)('%s is won or missed', (challenge, won, missed) => {
    expect(isChallengeWon(won, challenge)).toBe(true);
    expect(isChallengeWon(missed, challenge)).toBe(false);
  });

  it('is never won in a lost battle', () => {
    expect(isChallengeWon(finished({ powers: 9 }, 0, 'lost'), 'powerful')).toBe(false);
  });

  it('tells during the battle whether it is still possible', () => {
    expect(challengeState(finished({}, 20, 'running'), 'untouched')).toBe('open');
    expect(challengeState(finished({}, 18, 'running'), 'untouched')).toBe('failed');
    expect(challengeState(finished({ powers: 5 }, 20, 'running'), 'powerful')).toBe('met');
  });
});
