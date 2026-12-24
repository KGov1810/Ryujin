import { enemies, enemyPosition, PACE, ruleOf, TICKS_PER_SECOND } from '@ryujin/sim';
import type { Battle } from '@ryujin/sim';
import * as THREE from 'three';
import type { Walk } from './casts/spell.ts';
import { toWorld } from './units.ts';

/** Asks the simulation where an enemy will be, at the speed the game is played. */
export function walkOf({ level, enemies: crowd }: Battle, id: number, at: THREE.Vector3, speed: number): Walk {
  const enemy = crowd.find((other) => other.id === id);
  if (!enemy || enemy.stunTicks > 0 || enemy.heldBy) return () => at.clone();
  const { progress, route, kind, slowTicks, slowPercent } = enemy;
  const full = (enemies[kind].speed * ruleOf(level.rule).speed) / PACE;
  const pace = (slowTicks > 0 ? (full * (100 - slowPercent)) / 100 : full) * TICKS_PER_SECOND * speed;
  return (seconds) => toWorld(enemyPosition(level, Math.trunc(progress + pace * seconds), route), at.y);
}
