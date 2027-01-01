import { describe, expect, it } from 'vitest';
import { arrivals, describeCard, dragons, enemies, isBraced, levelOf, spiral, step, SWAYS } from '../src/index.ts';
import type { Battle, DragonId, Enemy, EnemyKind } from '../src/index.ts';
import { advanceTo, beside, field, lostBy, put, row, wait } from './field.ts';

const controls = ['shizuku', 'tsurara', 'kurogane', 'hayate'] as const;

function unleash(battle: Battle, dragon: DragonId): void {
  battle.energy[0] = 99;
  battle.recharge[dragon] = 0;
  step(battle, [{ type: 'power', dragon }]);
}

function facing(kind: EnemyKind, team: readonly DragonId[]): { battle: Battle; enemy: Enemy } {
  const battle = field([kind, 1]);
  battle.energy[0] = 99;
  for (const [i, dragon] of team.entries()) step(battle, [put(dragon, dragons[dragon].holds ? row[9]! : beside(4 + i))]);
  const enemy = advanceTo(battle, 1);
  while (enemy.progress < 4500) step(battle, []);
  return { battle, enemy };
}

const walkOver = (battle: Battle, enemy: Enemy, ticks: number): number => {
  const from = enemy.progress;
  wait(battle, ticks);
  return enemy.progress - from;
};

describe('an enemy that powers have already stopped twice', () => {
  it('resists the next one, but still takes its damage', () => {
    const { battle, enemy } = facing('colossus', ['tsurara', 'kurogane']);
    unleash(battle, 'tsurara');
    expect(enemy.stunTicks).toBeGreaterThan(50);
    unleash(battle, 'tsurara');
    for (const placed of battle.dragons) placed.cooldown = 100_000;
    wait(battle, dragons.tsurara.power.stun! + 2);
    const [hurt, stunned] = [lostBy(enemy), enemy.stunTicks];
    expect(stunned).toBe(0);
    unleash(battle, 'kurogane');
    expect(lostBy(enemy)).toBeGreaterThan(hurt);
    expect(enemy.stunTicks).toBe(0);
  });

  it.each(controls)('feels %s in full, then half as much, then not at all', (dragon) => {
    const { battle, enemy } = facing('colossus', [dragon]);
    const { slow, stun, push } = dragons[dragon].power;
    const effectOf = (): number => {
      for (const placed of battle.dragons) placed.cooldown = 100_000;
      Object.assign(enemy, { stunTicks: 0, slowTicks: 0, slowPercent: 0, progress: 4500 });
      unleash(battle, dragon);
      if (push) return Math.round(Math.max(0, 4500 - enemy.progress) / 100);
      return slow ? enemy.slowTicks : enemy.stunTicks;
    };
    const [first, second, third, fourth] = [effectOf(), effectOf(), effectOf(), effectOf()];
    expect(first).toBeGreaterThanOrEqual((push ? 14 : (slow?.ticks ?? stun!)) - 1);
    expect(Math.abs(second - first / 2)).toBeLessThanOrEqual(1);
    expect([third, fourth]).toEqual([0, 0]);
  });

  it('is stopped by a wall for as long as it stands, half as long by the next one, then walks through', () => {
    const { battle, enemy } = facing('colossus', ['ishigaki']);
    const { wall } = dragons.ishigaki.power;
    const stopOf = (): number => {
      enemy.progress = 8000;
      unleash(battle, 'ishigaki');
      let stopped = 0;
      while (battle.zones.length > 0) {
        if (enemy.barred > 0) stopped += 1;
        step(battle, []);
      }
      return stopped;
    };
    const [first, second] = [stopOf(), stopOf()];
    battle.enemies.push({ ...enemy, id: 99, swayed: 0 });
    const third = stopOf();
    expect(first).toBeGreaterThan(wall! - 4);
    expect(Math.abs(second - wall! / 2)).toBeLessThanOrEqual(3);
    expect(third).toBe(0);
  });

  it('counts the effects of all the dragons together', () => {
    const { battle, enemy } = facing('colossus', ['shizuku', 'tsurara', 'kurogane']);
    unleash(battle, 'shizuku');
    expect(enemy.slowTicks).toBeGreaterThan(dragons.shizuku.power.slow!.ticks - 3);
    for (const placed of battle.dragons) placed.cooldown = 100_000;
    unleash(battle, 'tsurara');
    expect(enemy.stunTicks).toBeGreaterThan(dragons.tsurara.power.stun! / 2 - 3);
    expect(enemy.stunTicks).toBeLessThanOrEqual(dragons.tsurara.power.stun! / 2);
    expect(isBraced(enemy)).toBe(true);
    enemy.stunTicks = 0;
    unleash(battle, 'kurogane');
    expect(enemy.stunTicks).toBe(0);
  });

  it('counts nothing for a power that left it alone', () => {
    const { battle, enemy } = facing('huntsman', ['hayate', 'shizuku']);
    const before = enemy.progress;
    unleash(battle, 'hayate');
    expect(enemy.progress).toBeGreaterThan(before);
    expect(enemy.swayed).toBe(0);
    unleash(battle, 'shizuku');
    expect(enemy.slowPercent).toBe(dragons.shizuku.power.slow!.percent / 2);
    expect(enemy.swayed).toBe(1);
  });

  it('keeps feeling the usual attacks of the dragons', () => {
    const { battle, enemy } = facing('colossus', ['shizuku', 'tsurara']);
    for (let i = 0; i < SWAYS.length; i++) unleash(battle, 'tsurara');
    wait(battle, 62);
    expect(isBraced(enemy)).toBe(true);
    enemy.progress = 4000;
    let isStunned = false;
    for (let i = 0; i < 80; i++) {
      step(battle, []);
      isStunned ||= enemy.stunTicks > 0;
    }
    expect(isStunned).toBe(true);
    expect(enemy.slowPercent).toBe(dragons.shizuku.slow!.percent);
  });
});

describe('a boss', () => {
  it('is slowed half as much as the others', () => {
    const slowOf = (kind: EnemyKind): number => {
      const { battle, enemy } = facing(kind, ['shizuku']);
      unleash(battle, 'shizuku');
      return enemy.slowPercent;
    };
    expect(slowOf('colossus')).toBe(80);
    expect(slowOf('smith')).toBe(40);
  });
});

describe('berserkers', () => {
  it.each(controls)('feel nothing of what %s does to slow them, only the damage', (dragon) => {
    const { battle, enemy } = facing('berserker', [dragon]);
    const before = lostBy(enemy);
    const from = enemy.progress;
    unleash(battle, dragon);
    expect(lostBy(enemy)).toBeGreaterThan(before);
    expect(enemy.progress).toBe(from + enemies.berserker.speed);
    expect(walkOver(battle, enemy, 60)).toBe(60 * enemies.berserker.speed);
    expect([enemy.stunTicks, enemy.slowTicks]).toEqual([0, 0]);
  });

  it('pass Ishigaki and his wall', () => {
    const { battle, enemy } = facing('berserker', ['ishigaki']);
    enemy.progress = 7000;
    battle.enemies.push({ ...enemy, id: 99, kind: 'soldier' });
    unleash(battle, 'ishigaki');
    expect(battle.zones).toHaveLength(1);
    expect(walkOver(battle, enemy, 70)).toBe(70 * enemies.berserker.speed);
    expect(enemy.heldBy).toBeNull();
  });

  it('come in every biome, and only from the ninth step', () => {
    const cards = Array.from({ length: 1200 }, (_, index) => describeCard(spiral(index))).filter(({ den }) => !den);
    const isThere = (difficulty: number): boolean[] => cards.filter((card) => card.difficulty === difficulty).map((card) => levelOf(card).waves.some(({ groups }) => groups.some(({ enemy }) => enemy === 'berserker')));
    expect(isThere(arrivals.berserker - 1)).not.toContain(true);
    for (const difficulty of [arrivals.berserker, 14]) expect(isThere(difficulty)).not.toContain(false);
  });
});
