import { describe, expect, it } from 'vitest';
import { canUnleash, costOf, createBattle, dragonIds, dragons, energyOf, HEALTH_UNIT, POISON_LIMIT, powerCostOf, rangeOf, rechargeOf, sameRank, seatOf, soulIds, souls, step, suits } from '../src/index.ts';
import type { Battle, BattleEvent, DragonId, Enemy, EnemyKind, SoulId, Souls } from '../src/index.ts';
import { advanceTo, beside, lostBy, put, road, unleash, wait } from './field.ts';

const LONE = 3000;
const NEVER = 1_000_000;

const placedOf = (battle: Battle, dragon: DragonId) => battle.dragons.find(({ id }) => id === dragon)!;
const raised = (amount: number, percent: number): number => Math.trunc((amount * (100 + percent)) / 100);
const powersIn = (events: BattleEvent[]): BattleEvent[] => events.filter(({ type }) => type === 'power');

function souledField(worn: Souls, ...groups: [EnemyKind, number, number?][]): Battle {
  return createBattle(road(groups), 3, sameRank(dragonIds, 1), {}, worn);
}

function arena(worn: Souls, places: Partial<Record<DragonId, number>>, kind: EnemyKind = 'colossus'): { battle: Battle; enemy: Enemy } {
  const battle = souledField(worn, [kind, 1]);
  const enemy = advanceTo(battle, LONE);
  for (const [dragon, column] of Object.entries(places)) wait(battle, 1, put(dragon as DragonId, beside(column)));
  battle.dragons.forEach((placed) => (placed.cooldown = NEVER));
  return { battle, enemy };
}

function strike({ battle, enemy }: { battle: Battle; enemy: Enemy }, dragon: DragonId): number {
  const before = enemy.health;
  placedOf(battle, dragon).cooldown = 0;
  wait(battle, 1);
  placedOf(battle, dragon).cooldown = NEVER;
  return before - enemy.health;
}

const plain = dragons.hayate.damage * HEALTH_UNIT;

function attacksDuring(ticks: number, worn: Souls, places: Partial<Record<DragonId, number>>): number {
  const { battle, enemy } = arena(worn, places);
  placedOf(battle, 'hayate').cooldown = 0;
  let count = 0;
  for (let tick = 0; tick < ticks; tick++) {
    enemy.progress = LONE;
    enemy.health = enemy.maxHealth;
    count += step(battle, []).filter((event) => event.type === 'attack' && event.dragon === 'hayate').length;
  }
  return count;
}

describe('the thirty souls', () => {
  it('are fewer and fewer as they get rarer', () => {
    const count = (rarity: string): number => soulIds.filter((id) => souls[id].rarity === rarity).length;
    expect(['common', 'uncommon', 'rare', 'epic', 'legendary'].map(count)).toEqual([9, 8, 6, 4, 3]);
  });

  it('are refused where the price of a reckless soul would not be paid', () => {
    expect(dragonIds.filter((dragon) => !suits('reckless', dragon))).toEqual(['ishigaki', 'kurogane', 'kurayami']);
  });
});

describe('double-edged souls', () => {
  it('glutton hits harder but costs a fifth more to place, rounded up', () => {
    const { battle, enemy } = arena({ hayate: 'glutton' }, { hayate: 3 });
    expect(strike({ battle, enemy }, 'hayate')).toBe(raised(plain, 12));
    const empty = souledField({ okibi: 'glutton', nichirin: 'glutton' }, ['soldier', 1]);
    expect([costOf(empty, 'okibi'), costOf(empty, 'nichirin'), costOf(empty, 'hibana')]).toEqual([4, 22, 3]);
    const energy = energyOf(empty, 'okibi');
    wait(empty, 1, put('okibi', beside(3)));
    expect(energyOf(empty, 'okibi')).toBe(energy - 4);
  });

  it('always leaves enough energy for a first dragon', () => {
    const level = { ...road([['soldier', 1]]), startEnergy: 1 };
    const battle = createBattle(level, 3, { suzaku: 1 }, {}, { suzaku: 'glutton' });
    expect(battle.energy).toEqual([22]);
  });

  it('reckless hits harder from one cell closer', () => {
    const { battle, enemy } = arena({ hayate: 'reckless' }, { hayate: 3 });
    expect(strike({ battle, enemy }, 'hayate')).toBe(raised(plain, 35));
    expect(rangeOf(battle, 'hayate', beside(3))).toBe(dragons.hayate.range - 1);
  });

  it('ponderous hits harder and attacks a fifth slower', () => {
    expect(strike(arena({ hayate: 'ponderous' }, { hayate: 3 }), 'hayate')).toBe(raised(plain, 45));
    const ratio = attacksDuring(4000, { hayate: 'ponderous' }, { hayate: 3 }) / attacksDuring(4000, {}, { hayate: 3 });
    expect(ratio).toBeGreaterThan(0.78);
    expect(ratio).toBeLessThan(0.82);
  });

  it('ponderous lets the poison of Dokunuma pile up between two slower attacks', () => {
    const { battle, enemy } = arena({ dokunuma: 'ponderous' }, { dokunuma: 3 });
    placedOf(battle, 'dokunuma').cooldown = 0;
    for (let tick = 0; tick < 500; tick++) {
      Object.assign(enemy, { progress: LONE, health: enemy.maxHealth });
      wait(battle, 1);
    }
    expect(enemy.poisonStacks).toBe(POISON_LIMIT);
  });

  it('demon hits much harder and seals the power', () => {
    const { battle, enemy } = arena({ hayate: 'demon' }, { hayate: 3, shizuku: 5 });
    expect(strike({ battle, enemy }, 'hayate')).toBe(raised(plain, 80));
    expect([canUnleash(battle, 'hayate'), canUnleash(battle, 'shizuku')]).toEqual(['sealed', 'ok']);
    expect(powersIn(wait(battle, 1, unleash('hayate')))).toEqual([]);
  });

  it('hermit only helps a dragon that stands alone', () => {
    expect(strike(arena({ hayate: 'hermit' }, { hayate: 3 }), 'hayate')).toBe(raised(plain, 40));
    expect(strike(arena({ hayate: 'hermit' }, { hayate: 3, okibi: 6 }), 'hayate')).toBe(raised(plain, 40));
    expect(strike(arena({ hayate: 'hermit' }, { hayate: 3, okibi: 5 }), 'hayate')).toBe(plain);
  });
});

describe('souls that help the neighbours', () => {
  it('kinship strengthens the dragons next to it, not its bearer', () => {
    const near = arena({ okibi: 'kinship', shizuku: 'kinship' }, { hayate: 3, okibi: 4, shizuku: 2 });
    expect(strike(near, 'hayate')).toBe(raised(plain, 12));
    expect(strike(arena({ okibi: 'kinship' }, { hayate: 3, okibi: 5 }), 'hayate')).toBe(plain);
    expect(strike(arena({ hayate: 'kinship' }, { hayate: 3 }), 'hayate')).toBe(plain);
  });

  it('banner quickens the dragons next to it', () => {
    const ratio = attacksDuring(4000, { okibi: 'banner' }, { hayate: 3, okibi: 4 }) / attacksDuring(4000, {}, { hayate: 3, okibi: 4 });
    expect(ratio).toBeGreaterThan(1.1);
    expect(ratio).toBeLessThan(1.13);
  });

  it('beacon lets the dragons around see one cell further, only once', () => {
    const { battle } = arena({ okibi: 'beacon', shizuku: 'beacon' }, { hibana: 3, okibi: 5, shizuku: 1, hayate: 8 });
    expect(rangeOf(battle, 'hibana', beside(3))).toBe(dragons.hibana.range + 1);
    expect(rangeOf(battle, 'hayate', beside(8))).toBe(dragons.hayate.range);
    expect(rangeOf(battle, 'okibi', beside(5))).toBe(dragons.okibi.range);
    expect(strike(arena({ okibi: 'beacon' }, { hayate: 3, okibi: 5 }), 'hayate')).toBe(raised(plain, 10));
  });
});

describe('souls for the special power', () => {
  it('cadence recharges it faster', () => {
    const { battle } = arena({ hayate: 'cadence' }, { hayate: 3, okibi: 6 });
    Object.assign(battle.recharge, { hayate: 300, okibi: 300 });
    wait(battle, 100);
    expect([rechargeOf(battle, 'hayate'), rechargeOf(battle, 'okibi')]).toEqual([170, 200]);
  });

  it('adds up with renge', () => {
    const { battle } = arena({ hayate: 'cadence' }, { hayate: 3, renge: 5 });
    battle.recharge.hayate = 300;
    wait(battle, 100);
    expect(rechargeOf(battle, 'hayate')).toBe(140);
  });

  it('resonance makes it hit harder, or last longer', () => {
    const powerLoss = (worn: Souls): number => {
      const { battle, enemy } = arena(worn, { hibana: 3 });
      wait(battle, 1, unleash('hibana'));
      return lostBy(enemy);
    };
    expect(powerLoss({ hibana: 'resonance' })).toBe(raised(powerLoss({}), 40));
    const { battle } = arena({ tsukikage: 'resonance' }, { tsukikage: 3 });
    wait(battle, 1, unleash('tsukikage'));
    expect(battle.haste).toEqual({ percent: 100, ticks: 167 });
  });

  it('hourglass brings it back sooner with every enemy defeated in reach', () => {
    const { battle, enemy } = arena({ hayate: 'hourglass' }, { hayate: 3 });
    battle.recharge.hayate = 100;
    enemy.health = 0;
    wait(battle, 1);
    expect(rechargeOf(battle, 'hayate')).toBe(79);
    expect(powerCostOf(battle, 'hayate')).toBe(7);
  });

  it('encore casts it a second time two seconds later, for free', () => {
    const { battle, enemy } = arena({ hibana: 'encore' }, { hibana: 3 });
    const energy = energyOf(battle, 'hibana');
    expect(powersIn(wait(battle, 39, unleash('hibana')))).toHaveLength(1);
    const once = lostBy(enemy);
    expect(powersIn(wait(battle, 1))).toHaveLength(1);
    expect(lostBy(enemy)).toBe(2 * once);
    expect(energyOf(battle, 'hibana')).toBe(energy - dragons.hibana.power.cost);
    expect(powersIn(wait(battle, 100))).toEqual([]);
  });

  it('encore makes a lasting power last twice as long', () => {
    const { battle } = arena({ tsukikage: 'encore' }, { tsukikage: 3 });
    wait(battle, 41, unleash('tsukikage'));
    expect(battle.haste.ticks).toBe(2 * 120 - 41);
  });

  it('encore says nothing when nobody is left, or when the dragon is gone', () => {
    const { battle } = arena({ hibana: 'encore' }, { hibana: 3 });
    wait(battle, 1, unleash('hibana'));
    wait(battle, 1, { type: 'retreat', dragon: 'hibana' });
    expect(powersIn(wait(battle, 60))).toEqual([]);
  });
});

describe('souls that grow', () => {
  const after = (soul: SoulId, felled: number): number => {
    const { battle, enemy } = arena({ hayate: soul }, { hayate: 3 });
    placedOf(battle, 'hayate').felled = felled;
    return strike({ battle, enemy }, 'hayate');
  };

  it('growth gains one percent per enemy defeated in reach, up to ten', () => {
    expect([0, 1, 10, 80].map((felled) => after('growth', felled))).toEqual([0, 1, 10, 10].map((percent) => raised(plain, percent)));
    const { battle, enemy } = arena({ hayate: 'growth' }, { hayate: 3, okibi: 6 });
    enemy.health = 0;
    wait(battle, 1);
    expect([placedOf(battle, 'hayate').felled, placedOf(battle, 'okibi').felled]).toEqual([1, 0]);
  });

  it('devourer has no limit', () => {
    const { damage } = souls.devourer.thriving!;
    expect(after('devourer', 200)).toBe(raised(plain, 200 * damage));
  });

  it('grudge gains five percent per life lost, up to sixty', () => {
    const angry = (lost: number): number => {
      const { battle, enemy } = arena({ hayate: 'grudge' }, { hayate: 3 });
      battle.lives -= lost;
      return strike({ battle, enemy }, 'hayate');
    };
    expect([0, 5, 19].map(angry)).toEqual([0, 25, 60].map((percent) => raised(plain, percent)));
    expect(seatOf('hayate')).toBe(0);
  });
});
