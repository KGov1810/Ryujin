import { enemies, enemyPosition, footingOf, PACE, ruleOf, TICKS_PER_SECOND } from '@ryujin/sim';
import type { Battle } from '@ryujin/sim';
import * as THREE from 'three';
import type { Walk } from './casts/spell.ts';
import { toWorld } from './units.ts';

export function walkOf({ level, enemies: crowd }: Battle, id: number, at: THREE.Vector3, speed: number): Walk {
  const enemy = crowd.find((other) => other.id === id);
  if (!enemy || enemy.heldBy || enemy.barred > 0) return () => at.clone();
  const { progress, route, kind, slowTicks, slowPercent, stunTicks } = enemy;
  const full = (enemies[kind].speed * ruleOf(level.rule).speed * footingOf(level, progress, route)) / (100 * PACE);
  const pace = (slowTicks > 0 ? (full * (100 - slowPercent)) / 100 : full) * TICKS_PER_SECOND * speed;
  const still = stunTicks / (TICKS_PER_SECOND * speed);
  return (seconds) => (seconds <= still ? at.clone() : toWorld(enemyPosition(level, Math.trunc(progress + pace * (seconds - still)), route), at.y));
}
