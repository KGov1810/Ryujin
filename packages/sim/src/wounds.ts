import type { Battle, Enemy, PlacedDragon } from './battle.ts';
import { pullWebs } from './bonds.ts';
import { companyOf, giftsTo, sumOf } from './company.ts';
import { POISON_LIMIT } from './dragons.ts';
import type { Mark, Rust, Spores, Touch } from './dragons.ts';
import { enemies, SHELL } from './enemies.ts';
import { seatOf } from './fighters.ts';
import type { Fighter } from './fighters.ts';
import { definitionOf, fusedDamage, fusionsOf } from './fusions.ts';
import { strengthen } from './progression.ts';
import { isCircle } from './reach.ts';
import { soulOf } from './souls.ts';

export const HEALTH_UNIT = 100;

const CIRCLE_DAMAGE = 125;
export const STEADY_SLOW = 25;
export const SWAYS = [100, 50] as const;

function boostOf(battle: Battle, placed: PlacedDragon): number {
  const { damage = 0, pack, thriving, solitude, grudge } = soulOf(battle, placed.id);
  const { hoards } = definitionOf(battle, placed.id);
  let boost = damage + sumOf(giftsTo(battle, placed.id, placed.hex, 'kinship'));
  if (pack) boost += pack.damage * companyOf(battle, placed, pack.range);
  if (thriving) boost += Math.min(thriving.limit, thriving.damage * placed.felled);
  if (solitude && companyOf(battle, placed, solitude.range) === 0) boost += solitude.damage;
  if (grudge) boost += Math.min(grudge.limit, grudge.damage * (battle.level.lives - battle.lives));
  if (hoards) boost += Math.min(hoards.limit, hoards.percent * battle.energy[seatOf(placed.id)]!);
  return boost;
}

export function damageOf(battle: Battle, placed: PlacedDragon, damage: number): number {
  const strengthened = fusedDamage(strengthen(damage * HEALTH_UNIT, battle.ranks[placed.id] ?? 1), fusionsOf(battle, placed.id));
  const boosted = Math.trunc((strengthened * (100 + boostOf(battle, placed))) / 100);
  return isCircle(battle.level, placed.hex) ? Math.trunc((boosted * CIRCLE_DAMAGE) / 100) : boosted;
}

export function against(battle: Battle, dragon: Fighter, { kind }: Enemy, damage: number, bonus = 0): number {
  const { prey } = soulOf(battle, dragon);
  const extra = (prey?.kinds.includes(kind) ? prey.damage : 0) + bonus;
  return extra > 0 ? Math.trunc((damage * (100 + extra)) / 100) : damage;
}

export function throughArmor(battle: Battle, dragon: Fighter, enemy: Enemy, damage: number, bonus = 0): number {
  const armor = Math.max((enemies[enemy.kind].armor ?? 0) - enemy.rust, enemy.shell > 0 ? SHELL.percent : 0);
  const left = Math.trunc((armor * (100 - (soulOf(battle, dragon).piercing ?? 0))) / 100);
  return Math.trunc((against(battle, dragon, enemy, damage, bonus) * (100 - left)) / 100);
}

export function hurt({ stats }: Battle, dragon: Fighter, enemy: Enemy, damage: number): number {
  const dealt = enemy.markTicks > 0 ? Math.trunc((damage * (100 + enemy.markPercent)) / 100) : damage;
  const felt = Math.min(dealt, Math.max(0, enemy.health));
  stats.dealt[dragon] = (stats.dealt[dragon] ?? 0) + felt;
  enemy.health -= dealt;
  return felt;
}

export function isDoomed({ kind, health, maxHealth }: Enemy, percent: number): boolean {
  return !enemies[kind].steady && health * 100 <= maxHealth * percent;
}

export function wound(battle: Battle, placed: PlacedDragon, enemy: Enemy, { damage, aloft, burn, slow, poison, stun, push, pierces, executes, rust, mark, spores, fresh = 0, halts, prolongs }: Touch, share = 100): void {
  const { steady, heavy, dauntless, flies } = enemies[enemy.kind];
  const bonus = (flies ? (aloft ?? 0) : 0) + (enemy.health * 2 > enemy.maxHealth ? fresh : 0);
  const dealt = Math.trunc((damageOf(battle, placed, damage) * share) / 100);
  const felt = hurt(battle, placed.id, enemy, pierces ? against(battle, placed.id, enemy, dealt, bonus) : throughArmor(battle, placed.id, enemy, dealt, bonus));
  if (felt > 0 && battle.webs.length > 0) pullWebs(battle, enemy, felt);
  enemy.shell = Math.max(0, enemy.shell - (rust?.shell ?? 1));
  if (rust) corrode(enemy, rust, prolongs);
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
  if (slow && !dauntless) slowDown(enemy, steady ? Math.trunc(slow.percent / 2) : slow.percent, slow.ticks, prolongs);
  if (stun && steady) slowDown(enemy, STEADY_SLOW, stun, prolongs);
  if (stun && !steady && !dauntless) enemy.stunTicks = prolongs ? enemy.stunTicks + stun : Math.max(enemy.stunTicks, stun);
  if (push && !steady && !dauntless) enemy.progress = Math.max(0, enemy.progress - (heavy ? Math.trunc(push / 2) : push));
  if (halts && !dauntless) {
    const still = steady ? halts.steady : halts.ticks;
    enemy.stunTicks = prolongs ? enemy.stunTicks + still : Math.max(enemy.stunTicks, still);
  }
  if (mark) light(enemy, mark, prolongs);
  if (spores) sow(battle, placed, enemy, spores);
  if (executes && isDoomed(enemy, executes)) hurt(battle, placed.id, enemy, Math.max(0, enemy.health));
}

export const isBraced = ({ swayed }: Enemy): boolean => swayed >= SWAYS.length;

export function swayFor(enemy: Enemy, amount: number): number {
  return Math.trunc((amount * (SWAYS[enemy.swayed] ?? 0)) / 100);
}

export function overpower(battle: Battle, placed: PlacedDragon, enemy: Enemy, power: Touch): void {
  const { slow, stun, push, halts, ...blow } = power;
  const { steady, dauntless } = enemies[enemy.kind];
  const isSwayed = !dauntless && !isBraced(enemy) && Boolean(slow || stun || halts || (push && !steady));
  if (!isSwayed) {
    wound(battle, placed, enemy, blow);
    return;
  }
  wound(battle, placed, enemy, {
    ...blow,
    ...(slow && { slow: { ...slow, ticks: swayFor(enemy, slow.ticks) } }),
    ...(stun && { stun: swayFor(enemy, stun) }),
    ...(push && { push: swayFor(enemy, push) }),
    ...(halts && { halts: { ticks: swayFor(enemy, halts.ticks), steady: swayFor(enemy, halts.steady) } }),
  });
  enemy.swayed += 1;
}

function sow(battle: Battle, placed: PlacedDragon, enemy: Enemy, { damage, radius, ticks }: Spores): void {
  const strength = damageOf(battle, placed, damage);
  if (enemy.spores && enemy.spores.damage > strength) return;
  enemy.spores = { dragon: placed.id, damage: strength, radius, left: ticks };
}

function corrode(enemy: Enemy, { armor, ticks = 0 }: Rust, prolongs = false): void {
  enemy.rust = Math.min(100, enemy.rust + armor);
  enemy.bareTicks = prolongs ? enemy.bareTicks + ticks : Math.max(enemy.bareTicks, ticks);
}

function light(enemy: Enemy, { percent, ticks }: Mark, prolongs = false): void {
  const lasting = ticks + (prolongs && percent === enemy.markPercent ? enemy.markTicks : 0);
  if (percent * lasting < enemy.markPercent * enemy.markTicks) return;
  enemy.markTicks = lasting;
  enemy.markPercent = percent;
}

function slowDown(enemy: Enemy, percent: number, ticks: number, prolongs = false): void {
  if (enemy.slowTicks > 0 && percent < enemy.slowPercent) return;
  enemy.slowTicks = ticks + (prolongs && percent === enemy.slowPercent ? enemy.slowTicks : 0);
  enemy.slowPercent = percent;
}
