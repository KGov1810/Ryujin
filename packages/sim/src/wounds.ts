import type { Battle, Enemy, PlacedDragon } from './battle.ts';
import { POISON_LIMIT } from './dragons.ts';
import type { Touch } from './dragons.ts';
import { enemies, SHELL } from './enemies.ts';
import type { Fighter } from './fighters.ts';
import { fusedDamage, fusionsOf } from './fusions.ts';
import { squaredDistance, squaredReach, toPlane } from './hex.ts';
import { strengthen } from './progression.ts';
import { isCircle } from './reach.ts';
import { soulOf } from './souls.ts';

export const HEALTH_UNIT = 100;

const CIRCLE_DAMAGE = 125;
const STEADY_SLOW = 25;
export const SWAYS = [100, 50] as const;

function companyOf(battle: Battle, { id, hex }: PlacedDragon, range: number): number {
  const at = toPlane(hex);
  return battle.dragons.filter((other) => other.id !== id && squaredDistance(toPlane(other.hex), at) <= squaredReach(range)).length;
}

function boostOf(battle: Battle, placed: PlacedDragon): number {
  const { damage = 0, pack } = soulOf(battle, placed.id);
  return damage + (pack ? pack.damage * companyOf(battle, placed, pack.range) : 0);
}

export function damageOf(battle: Battle, placed: PlacedDragon, damage: number): number {
  const strengthened = fusedDamage(strengthen(damage * HEALTH_UNIT, battle.ranks[placed.id] ?? 1), fusionsOf(battle, placed.id));
  const boosted = Math.trunc((strengthened * (100 + boostOf(battle, placed))) / 100);
  return isCircle(battle.level, placed.hex) ? Math.trunc((boosted * CIRCLE_DAMAGE) / 100) : boosted;
}

export function against(battle: Battle, dragon: Fighter, { kind }: Enemy, damage: number): number {
  const { prey } = soulOf(battle, dragon);
  return prey?.kinds.includes(kind) ? Math.trunc((damage * (100 + prey.damage)) / 100) : damage;
}

export function throughArmor(battle: Battle, dragon: Fighter, enemy: Enemy, damage: number): number {
  const armor = Math.max(enemies[enemy.kind].armor ?? 0, enemy.shell > 0 ? SHELL.percent : 0);
  const left = Math.trunc((armor * (100 - (soulOf(battle, dragon).piercing ?? 0))) / 100);
  return Math.trunc((against(battle, dragon, enemy, damage) * (100 - left)) / 100);
}

export function hurt({ stats }: Battle, dragon: Fighter, enemy: Enemy, damage: number): void {
  stats.dealt[dragon] = (stats.dealt[dragon] ?? 0) + Math.min(damage, Math.max(0, enemy.health));
  enemy.health -= damage;
}

export function isDoomed({ kind, health, maxHealth }: Enemy, percent: number): boolean {
  return !enemies[kind].steady && health * 100 <= maxHealth * percent;
}

export function wound(battle: Battle, placed: PlacedDragon, enemy: Enemy, { damage, burn, slow, poison, stun, push, pierces, executes }: Touch, share = 100): void {
  const { steady, heavy, dauntless } = enemies[enemy.kind];
  const dealt = Math.trunc((damageOf(battle, placed, damage) * share) / 100);
  hurt(battle, placed.id, enemy, pierces ? against(battle, placed.id, enemy, dealt) : throughArmor(battle, placed.id, enemy, dealt));
  if (enemy.shell > 0) enemy.shell -= 1;
  if (burn) {
    const burnDamage = against(battle, placed.id, enemy, damageOf(battle, placed, burn.damage));
    if (enemy.burnTicks === 0 || burnDamage >= enemy.burnDamage) {
      enemy.burnTicks = burn.ticks;
      enemy.burnDamage = burnDamage;
      enemy.burnedBy = placed.id;
    }
  }
  if (poison) {
    enemy.poisonDamage = Math.max(enemy.poisonTicks > 0 ? enemy.poisonDamage : 0, against(battle, placed.id, enemy, damageOf(battle, placed, poison.damage)));
    enemy.poisonStacks = Math.min(POISON_LIMIT, (enemy.poisonTicks > 0 ? enemy.poisonStacks : 0) + poison.stacks);
    enemy.poisonTicks = Math.max(enemy.poisonTicks, poison.ticks);
    enemy.poisonedBy = placed.id;
  }
  if (slow && !dauntless) slowDown(enemy, steady ? Math.trunc(slow.percent / 2) : slow.percent, slow.ticks);
  if (stun && steady) slowDown(enemy, STEADY_SLOW, stun);
  if (stun && !steady && !dauntless) enemy.stunTicks = Math.max(enemy.stunTicks, stun);
  if (push && !steady && !dauntless) enemy.progress = Math.max(0, enemy.progress - (heavy ? Math.trunc(push / 2) : push));
  if (executes && isDoomed(enemy, executes)) hurt(battle, placed.id, enemy, Math.max(0, enemy.health));
}

export const isBraced = ({ swayed }: Enemy): boolean => swayed >= SWAYS.length;

export function swayFor(enemy: Enemy, amount: number): number {
  return Math.trunc((amount * (SWAYS[enemy.swayed] ?? 0)) / 100);
}

export function overpower(battle: Battle, placed: PlacedDragon, enemy: Enemy, power: Touch): void {
  const { slow, stun, push, ...blow } = power;
  const { steady, dauntless } = enemies[enemy.kind];
  const isSwayed = !dauntless && !isBraced(enemy) && Boolean(slow || stun || (push && !steady));
  if (!isSwayed) {
    wound(battle, placed, enemy, blow);
    return;
  }
  wound(battle, placed, enemy, {
    ...blow,
    ...(slow && { slow: { ...slow, ticks: swayFor(enemy, slow.ticks) } }),
    ...(stun && { stun: swayFor(enemy, stun) }),
    ...(push && { push: swayFor(enemy, push) }),
  });
  enemy.swayed += 1;
}

function slowDown(enemy: Enemy, percent: number, ticks: number): void {
  if (enemy.slowTicks > 0 && percent < enemy.slowPercent) return;
  enemy.slowTicks = ticks;
  enemy.slowPercent = percent;
}
