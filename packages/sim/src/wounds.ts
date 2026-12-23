import type { Battle, Enemy, PlacedDragon } from './battle.ts';
import { POISON_LIMIT } from './dragons.ts';
import type { Touch } from './dragons.ts';
import { enemies } from './enemies.ts';
import { fusedDamage } from './fusions.ts';
import { strengthen } from './progression.ts';
import { isCircle } from './reach.ts';

export const HEALTH_UNIT = 100;

const CIRCLE_DAMAGE = 125;
const STEADY_SLOW = 50;

export function damageOf(battle: Battle, { id, hex }: PlacedDragon, damage: number): number {
  const strengthened = fusedDamage(strengthen(damage * HEALTH_UNIT, battle.ranks[id] ?? 1), battle.fusions[id] ?? 0);
  return isCircle(battle.level, hex) ? Math.trunc((strengthened * CIRCLE_DAMAGE) / 100) : strengthened;
}

export function throughArmor(enemy: Enemy, damage: number): number {
  return Math.trunc((damage * (100 - (enemies[enemy.kind].armor ?? 0))) / 100);
}

export function isDoomed({ kind, health, maxHealth }: Enemy, percent: number): boolean {
  return !enemies[kind].steady && health * 100 <= maxHealth * percent;
}

export function wound(battle: Battle, placed: PlacedDragon, enemy: Enemy, { damage, burn, slow, poison, stun, push, pierces, executes }: Touch, share = 100): void {
  const { steady, heavy } = enemies[enemy.kind];
  const dealt = Math.trunc((damageOf(battle, placed, damage) * share) / 100);
  enemy.health -= pierces ? dealt : throughArmor(enemy, dealt);
  if (burn) {
    const burnDamage = damageOf(battle, placed, burn.damage);
    if (enemy.burnTicks === 0 || burnDamage >= enemy.burnDamage) {
      enemy.burnTicks = burn.ticks;
      enemy.burnDamage = burnDamage;
    }
  }
  if (poison) {
    enemy.poisonDamage = Math.max(enemy.poisonTicks > 0 ? enemy.poisonDamage : 0, damageOf(battle, placed, poison.damage));
    enemy.poisonStacks = Math.min(POISON_LIMIT, (enemy.poisonTicks > 0 ? enemy.poisonStacks : 0) + poison.stacks);
    enemy.poisonTicks = Math.max(enemy.poisonTicks, poison.ticks);
  }
  if (slow) slowDown(enemy, slow.percent, slow.ticks);
  if (stun && steady) slowDown(enemy, STEADY_SLOW, stun);
  if (stun && !steady) enemy.stunTicks = Math.max(enemy.stunTicks, stun);
  if (push && !steady) enemy.progress = Math.max(0, enemy.progress - (heavy ? Math.trunc(push / 2) : push));
  if (executes && isDoomed(enemy, executes)) enemy.health = 0;
}

function slowDown(enemy: Enemy, percent: number, ticks: number): void {
  if (enemy.slowTicks > 0 && percent < enemy.slowPercent) return;
  enemy.slowTicks = ticks;
  enemy.slowPercent = percent;
}
