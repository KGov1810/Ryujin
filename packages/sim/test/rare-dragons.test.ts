import { describe, expect, it } from 'vitest';
import { canUnleash, dragons, enemies, HEALTH_UNIT, paceOf, PACE, step, TICKS_PER_SECOND } from '../src/index.ts';
import type { Battle, BattleEvent, DragonId, Enemy } from '../src/index.ts';
import { advanceTo, beside, field, lostBy, put, unleash, wait } from './field.ts';

type Strike = Extract<BattleEvent, { targets: number[] }>;

const strikesOf = (events: BattleEvent[], dragon: DragonId): Strike[] => events.filter((event): event is Strike => event.type === 'attack' && event.dragon === dragon);
const powerOf = (events: BattleEvent[]): Strike => events.find((event): event is Strike => event.type === 'power')!;
const energyFrom = (events: BattleEvent[]): number => events.reduce((sum, event) => sum + (event.type === 'death' ? event.energy[0]! : 0), 0);

function weaken(battle: Battle, health: number): void {
  for (const enemy of battle.enemies) enemy.health = health;
}

function until(battle: Battle, isDone: () => boolean): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let i = 0; i < 2000 && !isDone(); i++) events.push(...wait(battle, 1));
  expect(isDone()).toBe(true);
  return events;
}

describe('kazan', () => {
  it('erupts under every enemy in range about every twelve seconds', () => {
    const battle = field(['colossus', 12, 60]);
    wait(battle, 1, put('kazan', beside(3)));
    const ticks: number[] = [];
    for (let i = 0; i < 700; i++) {
      const [strike] = strikesOf(wait(battle, 1), 'kazan');
      if (strike && battle.dragons[0]!.attacks % 6 === 0) ticks.push(battle.tick);
    }
    expect(ticks.length).toBeGreaterThan(1);
    expect(ticks[1]! - ticks[0]!).toBe(12 * TICKS_PER_SECOND);
  });

  it('covers with lava only the road within its reach', () => {
    const battle = field(['soldier', 3], ['glider', 1]);
    wait(battle, 1, put('kazan', beside(5)));
    advanceTo(battle, 3600);
    const glider = battle.enemies.find(({ kind }) => kind === 'glider')!;
    const before = lostBy(glider);
    wait(battle, 1, unleash('kazan'));
    const lava = battle.zones.filter(({ kind }) => kind === 'lava');
    expect(lava.length).toBeGreaterThan(3);
    expect(lava.length).toBeLessThan(8);
    battle.dragons = [];
    wait(battle, 40);
    expect(lostBy(battle.enemies.find(({ kind }) => kind === 'soldier')!)).toBeGreaterThan(0);
    expect(lostBy(glider) - before).toBeLessThanOrEqual(glider.burnDamage * 41);
    wait(battle, 8 * TICKS_PER_SECOND - 40);
    expect(battle.zones).toHaveLength(0);
  });
});

describe('inazuma', () => {
  it('jumps on five enemies, each hit fifteen percent softer', () => {
    const battle = field(['soldier', 7, 4]);
    advanceTo(battle, 3000);
    const events = wait(battle, 12, put('inazuma', beside(3)));
    const [strike] = strikesOf(events, 'inazuma');
    expect(new Set(strike!.targets).size).toBe(5);
    const losses = strike!.targets.map((id) => lostBy(battle.enemies.find((enemy) => enemy.id === id)!));
    const full = dragons.inazuma.damage * HEALTH_UNIT;
    expect(losses).toEqual([full, full * 0.85, full * 0.72, full * 0.61, full * 0.51].map(Math.round));
  });

  it('strikes twenty random bolts, the same ones for the same battle', () => {
    const strike = () => {
      const battle = field(['soldier', 6]);
      wait(battle, 1, put('inazuma', beside(10)));
      advanceTo(battle, 1200);
      return powerOf(wait(battle, 1, unleash('inazuma')));
    };
    const { targets } = strike();
    expect(targets).toHaveLength(20);
    expect(new Set(targets).size).toBeGreaterThan(3);
    expect(strike().targets).toEqual(targets);
  });
});

describe('shikkoku', () => {
  const almost = (enemy: Enemy, percent: number): number => Math.trunc((enemy.maxHealth * percent) / 100);

  it('finishes an enemy left under twelve percent, never the boss', () => {
    for (const [kind, survives] of [['colossus', false], ['huntsman', true]] as const) {
      const battle = field([kind, 1]);
      const enemy = advanceTo(battle, 2600);
      enemy.health = almost(enemy, 11) + dragons.shikkoku.damage * HEALTH_UNIT;
      wait(battle, 12, put('shikkoku', beside(3)));
      expect(battle.enemies.length === 1).toBe(survives);
    }
  });

  it('reaps the whole map under thirty percent', () => {
    const battle = field(['soldier', 4, 30], ['huntsman', 1]);
    wait(battle, 1, put('shikkoku', beside(12)));
    advanceTo(battle, 1500);
    expect(canUnleash(battle, 'shikkoku')).toBe('empty');
    const soldiers = battle.enemies.filter(({ kind }) => kind === 'soldier');
    const [weak, strong] = soldiers;
    weak!.health = almost(weak!, 29);
    strong!.health = almost(strong!, 32);
    wait(battle, 1, unleash('shikkoku'));
    expect(battle.enemies).not.toContain(weak);
    expect(battle.enemies).toContain(strong);
  });
});

describe('kodama', () => {
  it('earns one more energy for each kill in range that already gives some', () => {
    const near = field(['soldier', 3], ['swarm', 3]);
    advanceTo(near, 3000);
    wait(near, 1, put('kodama', beside(3)));
    weaken(near, 1);
    near.dragons[0]!.cooldown = 1e6;
    for (const enemy of near.enemies) Object.assign(enemy, { burnTicks: 10, burnDamage: 10, burnedBy: 'okibi' });
    expect(energyFrom(wait(near, 1))).toBe(3 * (1 + 1) + 1 + 1);
  });

  it('gives nothing more for a kill out of range', () => {
    const far = field(['soldier', 2]);
    advanceTo(far, 1500);
    wait(far, 1, put('kodama', beside(11)));
    for (const enemy of far.enemies) enemy.health = 0;
    expect(energyFrom(wait(far, 1))).toBe(2);
  });

  it('doubles the energy of every kill for eight seconds', () => {
    const battle = field(['soldier', 3, 200]);
    wait(battle, 1, put('kodama', beside(11)));
    advanceTo(battle, 1000);
    battle.enemies[0]!.health = 0;
    expect(energyFrom(wait(battle, 1, unleash('kodama')))).toBe(2);
    wait(battle, 8 * TICKS_PER_SECOND);
    until(battle, () => battle.enemies.length > 0);
    battle.enemies[0]!.health = 0;
    expect(energyFrom(wait(battle, 1))).toBe(1);
  });
});

describe('suigin', () => {
  it('bites the three most advanced enemies at once', () => {
    const battle = field(['soldier', 6]);
    advanceTo(battle, 3000);
    const [strike] = strikesOf(wait(battle, 12, put('suigin', beside(3))), 'suigin');
    const leaders = [...battle.enemies].sort((a, b) => b.progress - a.progress).slice(0, 3).map(({ id }) => id);
    expect(strike!.targets).toEqual(leaders);
  });

  it('attacks three times faster for six seconds, alone', () => {
    const battle = field(['soldier', 6]);
    wait(battle, 1, put('suigin', beside(3)));
    wait(battle, 1, put('okibi', beside(4)));
    advanceTo(battle, 2000);
    wait(battle, 1, unleash('suigin'));
    const [suigin, okibi] = battle.dragons;
    expect([paceOf(battle, suigin!), paceOf(battle, okibi!)]).toEqual([3 * PACE, PACE]);
    wait(battle, 6 * TICKS_PER_SECOND);
    expect(paceOf(battle, suigin!)).toBe(PACE);
  });

  it('wastes no part of its fury between two attacks', () => {
    const attacksIn = (ticks: number, fury: number): number => {
      const battle = field(['colossus', 1]);
      const enemy = advanceTo(battle, 5000);
      wait(battle, 1, put('suigin', beside(5)));
      for (let tick = 0; tick < ticks; tick++) {
        Object.assign(enemy, { progress: 5000, health: enemy.maxHealth });
        battle.dragons[0]!.fury = fury;
        step(battle, []);
      }
      return battle.dragons[0]!.attacks;
    };
    const { cooldown } = dragons.suigin;
    expect(attacksIn(4000, 2) / attacksIn(4000, 0)).toBeCloseTo((cooldown + 1) / (cooldown / 3 + 1), 1);
  });

  it('never adds the song to its fury', () => {
    const battle = field(['soldier', 6]);
    wait(battle, 1, put('suigin', beside(3)));
    wait(battle, 1, put('tsukikage', beside(4)));
    advanceTo(battle, 2000);
    wait(battle, 1, unleash('suigin'));
    wait(battle, 1, unleash('tsukikage'));
    expect(paceOf(battle, battle.dragons[0]!)).toBe(3 * PACE);
  });
});

describe('ryusei', () => {
  it('drops five meteors on the biggest group rather than on the leader', () => {
    const battle = field(['runner', 1, 0], ['colossus', 4, 1]);
    advanceTo(battle, 6000);
    const [strike] = strikesOf(wait(battle, 12, put('ryusei', beside(3))), 'ryusei');
    const kinds = strike!.targets.map((id) => battle.enemies.find((enemy) => enemy.id === id)!.kind);
    expect(kinds).toEqual(Array(5).fill('colossus'));
    expect(new Set(strike!.targets).size).toBe(4);
  });

  it('throws all five on a lone enemy', () => {
    const battle = field(['huntsman', 1]);
    const boss = advanceTo(battle, 1500);
    wait(battle, 12, put('ryusei', beside(3)));
    expect(lostBy(boss)).toBe(5 * dragons.ryusei.damage * HEALTH_UNIT);
  });

  it('crushes the fullest place of the map with its comet', () => {
    const battle = field(['runner', 1, 0], ['soldier', 5, 1]);
    wait(battle, 1, put('ryusei', beside(12)));
    advanceTo(battle, 5200);
    battle.dragons[0]!.cooldown = 1e6;
    const runner = battle.enemies.find(({ kind }) => kind === 'runner')!;
    const before = lostBy(runner);
    const power = powerOf(wait(battle, 1, unleash('ryusei')));
    expect(power.targets).toHaveLength(5);
    expect(lostBy(runner)).toBe(before);
  });
});

describe('gaikotsu', () => {
  it('raises one fallen hunter at a time, who walks back and wounds the others', () => {
    const battle = field(['soldier', 5, 25]);
    advanceTo(battle, 3500);
    wait(battle, 1, put('gaikotsu', beside(3)));
    battle.dragons[0]!.cooldown = 1e6;
    const [first, second] = battle.enemies;
    first!.health = second!.health = 0;
    wait(battle, 1);
    expect(battle.ghosts).toHaveLength(1);
    const from = battle.ghosts[0]!.progress;
    wait(battle, 40);
    expect(battle.ghosts[0]!.progress).toBe(from - 40 * enemies.soldier.speed);
    expect(battle.enemies.some((enemy) => lostBy(enemy) > 0)).toBe(true);
    wait(battle, 6 * TICKS_PER_SECOND);
    expect(battle.ghosts).toHaveLength(0);
  });

  it('leaves the colossus and the boss in their graves', () => {
    const battle = field(['colossus', 1], ['huntsman', 1]);
    advanceTo(battle, 2500);
    wait(battle, 1, put('gaikotsu', beside(2)));
    weaken(battle, 0);
    wait(battle, 1);
    expect([battle.ghosts.length, battle.fallen.length]).toEqual([0, 0]);
  });

  it('raises the last ten fallen of the whole map for ten seconds, once each', () => {
    const battle = field(['swarm', 14, 3], ['soldier', 2, 400]);
    wait(battle, 1, put('gaikotsu', beside(12)));
    advanceTo(battle, 5000);
    weaken(battle, 0);
    wait(battle, 1);
    until(battle, () => battle.enemies.length > 0);
    expect(battle.fallen).toHaveLength(10);
    wait(battle, 1, unleash('gaikotsu'));
    expect(battle.ghosts).toHaveLength(10);
    battle.recharge.gaikotsu = 0;
    expect(canUnleash(battle, 'gaikotsu')).toBe('empty');
    expect(battle.ghosts.every(({ left }) => left === 10 * TICKS_PER_SECOND - 1)).toBe(true);
  });

  it('remembers nobody when he is not in the team', () => {
    const battle = field(['soldier', 2]);
    battle.haunted = false;
    advanceTo(battle, 1000);
    weaken(battle, 0);
    wait(battle, 1);
    expect(battle.fallen).toHaveLength(0);
  });
});

describe('nichirin', () => {
  it('burns harder every second on the same target, up to twice', () => {
    const battle = field(['colossus', 1]);
    const enemy = advanceTo(battle, 500);
    wait(battle, 1, put('nichirin', beside(5)));
    const losses: number[] = [];
    let last = 0;
    for (let i = 0; i < 260; i++) {
      wait(battle, 1);
      if (lostBy(enemy) > last) losses.push(lostBy(enemy) - last);
      last = lostBy(enemy);
    }
    const full = dragons.nichirin.damage * HEALTH_UNIT;
    expect(losses[0]).toBe(full);
    expect(losses.at(-1)).toBe(2 * full);
    expect(losses.every((loss, i) => i === 0 || (loss >= losses[i - 1]! && loss - losses[i - 1]! <= full / 10))).toBe(true);
  });

  it('keeps its target, and starts again on the next one', () => {
    const battle = field(['colossus', 2, 10]);
    advanceTo(battle, 1500);
    wait(battle, 1, put('nichirin', beside(3)));
    const [first] = strikesOf(wait(battle, 40), 'nichirin');
    const target = battle.enemies.find(({ id }) => id === first!.targets[0])!;
    battle.enemies.find((enemy) => enemy !== target)!.progress = target.progress + 500;
    const strikes = strikesOf(wait(battle, 60), 'nichirin');
    expect(strikes.length).toBeGreaterThan(5);
    expect(strikes.every(({ targets }) => targets[0] === target.id)).toBe(true);
    target.health = 0;
    wait(battle, 8);
    const { focus, since } = battle.dragons[0]!;
    expect(focus).not.toBe(target.id);
    expect(battle.tick - since).toBeLessThan(10);
  });

  it('sweeps the whole map', () => {
    const battle = field(['soldier', 5, 40]);
    wait(battle, 1, put('nichirin', beside(12)));
    advanceTo(battle, 4000);
    const { length } = battle.enemies;
    battle.dragons[0]!.cooldown = 1e6;
    wait(battle, 1, unleash('nichirin'));
    expect(battle.enemies.filter((enemy) => lostBy(enemy) > 0)).toHaveLength(length);
  });
});

describe('kurayami', () => {
  it('drags everyone three cells back every twenty-five seconds, half for a colossus, never the boss', () => {
    const battle = field(['soldier', 1], ['colossus', 1], ['huntsman', 1]);
    advanceTo(battle, 6000);
    wait(battle, 1, put('kurayami', beside(12)));
    const placed = battle.dragons[0]!;
    placed.attacks = 19;
    placed.cooldown = 0;
    const before = new Map(battle.enemies.map(({ kind, progress }) => [kind, progress]));
    wait(battle, 1);
    const moved = (kind: Enemy['kind']): number => before.get(kind)! + enemies[kind].speed - battle.enemies.find((enemy) => enemy.kind === kind)!.progress;
    expect(['soldier', 'colossus', 'huntsman'].map((kind) => moved(kind as Enemy['kind']))).toEqual([3000, 1500, 0]);
    expect(20 * (dragons.kurayami.cooldown + 1)).toBe(25 * TICKS_PER_SECOND);
  });

  it('strikes anywhere on the map', () => {
    const battle = field(['soldier', 1]);
    wait(battle, 30, put('kurayami', beside(13)));
    expect(lostBy(battle.enemies[0]!)).toBeGreaterThan(0);
  });

  it('gathers everyone in one place, without killing time for the boss', () => {
    const battle = field(['soldier', 4, 30], ['huntsman', 1]);
    wait(battle, 1, put('kurayami', beside(12)));
    advanceTo(battle, 6000);
    battle.dragons[0]!.cooldown = 1e6;
    const boss = battle.enemies.find(({ kind }) => kind === 'huntsman')!;
    const { progress } = boss;
    wait(battle, 1, unleash('kurayami'));
    const places = battle.enemies.filter(({ kind }) => kind === 'soldier').map((enemy) => enemy.progress);
    expect(places.length).toBeGreaterThan(2);
    expect(Math.max(...places) - Math.min(...places)).toBe(0);
    expect(boss.progress).toBe(progress + enemies.huntsman.speed);
    expect(battle.enemies.every((enemy) => lostBy(enemy) > 0)).toBe(true);
  });

  it('brings the colossi only half as close as the others', () => {
    const battle = field(['colossus', 2, 200]);
    wait(battle, 1, put('kurayami', beside(12)));
    while (battle.enemies.length < 2) wait(battle, 1);
    battle.dragons[0]!.cooldown = 1e6;
    const gap = (): number => battle.enemies[0]!.progress - battle.enemies[1]!.progress;
    const before = gap();
    wait(battle, 1, unleash('kurayami'));
    expect(gap()).toBeGreaterThan(before * 0.45);
    expect(gap()).toBeLessThan(before * 0.55);
  });
});
