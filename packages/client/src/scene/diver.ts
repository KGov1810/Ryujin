import { enemies } from '@ryujin/sim';
import type { Enemy } from '@ryujin/sim';
import * as THREE from 'three';
import { smooth } from './ground.ts';
import { part } from './huntsman.ts';
import { isCalm } from './motion.ts';

const SUIT = '#256b7d';
const SLEEVE = '#2f8294';
const BRASS = '#eab04a';
const BRONZE = '#a9702c';
const GLASS = '#dafcff';
const GLOW = 1.5;
const LEATHER = '#6b4128';
const LEAD = '#4c525f';
const SASH = '#d6402f';
const BARREL = '#c68c4e';
const ROPE = '#f4e4ba';
const TUBE = '#2f3340';
const SHAFT = '#6b4a34';
const STEEL = '#e6edf3';

const SINKING = 6;
const SETTLING = 1;
const CALLED_UP = 0.35;
const SURFACING = { from: -4, to: 5 };

export const HELMET = [0, 1.1, 0.02] as const;
export const SUNK = 1.32;

export function depthOf({ kind, born, markTicks = 0 }: Pick<Enemy, 'kind' | 'born'> & Partial<Pick<Enemy, 'markTicks'>>, moment: number): number {
  const { dive } = enemies[kind];
  if (!dive) return 0;
  if (markTicks > 0) return depthOf({ kind, born }, moment) * (1 - smooth(0, SINKING, markTicks));
  const age = moment - born;
  const phase = age % dive.every;
  const start = dive.every - dive.ticks;
  const isUnder = phase >= start;
  if (isCalm()) return isUnder ? 1 : 0;
  const sunk = smooth(start - SINKING, start + SETTLING, phase);
  const left = 1 - smooth(SURFACING.from, SURFACING.to, isUnder ? phase - dive.every : phase);
  if (isUnder) return Math.min(sunk, left);
  return age < dive.every ? sunk : Math.max(sunk, left);
}

export class Dives {
  private readonly depths = new Map<number, number>();

  clear(): void {
    this.depths.clear();
  }

  depthOf(enemy: Enemy, moment: number, elapsed: number): number {
    const natural = depthOf(enemy, moment);
    const before = this.depths.get(enemy.id) ?? 0;
    const depth = enemy.markTicks > 0 && !isCalm() ? Math.max(natural, before - elapsed / CALLED_UP) : natural;
    if (depth > 0) this.depths.set(enemy.id, depth);
    else this.depths.delete(enemy.id);
    return depth;
  }
}

function porthole(turn: number, rise: number, size: number): THREE.Group {
  const g = new THREE.Group();
  g.add(
    part(new THREE.CylinderGeometry(size, size * 1.12, 0.08, 9, 1, true), BRONZE, [0, 0, 0.245], [Math.PI / 2, 0, 0]),
    part(new THREE.CircleGeometry(size * 0.98, 9), new THREE.Color(GLASS).multiplyScalar(GLOW), [0, 0, 0.288]),
  );
  g.position.set(...HELMET);
  g.rotation.set(rise, turn, 0, 'YXZ');
  return g;
}

function helmet(): THREE.Group {
  const g = new THREE.Group();
  const [x, y, z] = HELMET;
  g.add(
    part(new THREE.IcosahedronGeometry(0.275, 1), BRASS, [x, y, z]),
    part(new THREE.CylinderGeometry(0.24, 0.36, 0.13, 10, 1, true), BRASS, [0, 0.83, 0.02]),
    part(new THREE.CylinderGeometry(0.235, 0.235, 0.06, 10, 1, true), BRONZE, [0, 0.915, 0.02]),
    part(new THREE.CylinderGeometry(0.05, 0.07, 0.1, 6), BRONZE, [0, y + 0.29, z]),
    porthole(0, 0.05, 0.155),
    porthole(1.35, 0, 0.1),
    porthole(-1.35, 0, 0.1),
  );
  return g;
}

function barrel(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(new THREE.CylinderGeometry(0.17, 0.15, 0.42, 9), BARREL, [0, 0.66, -0.36]));
  for (const y of [0.54, 0.78]) g.add(part(new THREE.CylinderGeometry(0.178, 0.178, 0.05, 9, 1, true), ROPE, [0, y, -0.36]));
  g.add(part(new THREE.TorusGeometry(0.15, 0.04, 5, 8, Math.PI), TUBE, [0.02, 0.92, -0.3], [0, Math.PI / 2, 0]));
  return g;
}

function trident(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(new THREE.CylinderGeometry(0.026, 0.03, 0.96, 5, 1, true), SHAFT, [0, 0.5, 0]), part(new THREE.BoxGeometry(0.26, 0.05, 0.05), BRONZE, [0, 0.98, 0]));
  for (const x of [-0.11, 0, 0.11]) g.add(part(new THREE.ConeGeometry(0.04, x ? 0.22 : 0.3, 4), STEEL, [x, x ? 1.1 : 1.14, 0]));
  g.position.set(0.42, 0, 0.36);
  return g;
}

export function diver(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    part(new THREE.CylinderGeometry(0.25, 0.31, 0.36, 9), SUIT, [0, 0.36, 0]),
    part(new THREE.IcosahedronGeometry(0.28, 1), SUIT, [0, 0.64, 0]),
    part(new THREE.CylinderGeometry(0.31, 0.32, 0.11, 9, 1, true), SASH, [0, 0.45, 0]),
    helmet(),
    barrel(),
    trident(),
  );
  for (const x of [-0.17, 0.17]) g.add(part(new THREE.BoxGeometry(0.12, 0.13, 0.08), LEAD, [x, 0.45, 0.29], [0, x * 2.4, 0]));
  for (const side of [-1, 1]) {
    g.add(
      part(new THREE.BoxGeometry(0.06, 0.34, 0.05), LEATHER, [side * 0.14, 0.64, 0.25], [-0.12, 0, side * 0.35]),
      part(new THREE.BoxGeometry(0.19, 0.2, 0.28), LEAD, [side * 0.15, 0.1, 0.03]),
      part(new THREE.CylinderGeometry(0.1, 0.085, 0.27, 6), SLEEVE, [side * 0.33, 0.62, 0.1], [-0.4, 0, side * 0.35]),
      part(new THREE.CylinderGeometry(0.085, 0.07, 0.22, 6), SLEEVE, [side * 0.4, 0.5, 0.24], [1.3, 0, 0]),
      part(new THREE.IcosahedronGeometry(0.085, 0), LEATHER, [side * 0.41, 0.5, 0.36]),
    );
  }
  return g;
}
