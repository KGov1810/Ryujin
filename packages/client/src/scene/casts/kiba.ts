import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { between, FULL_TURN, pick, around, spread } from './chance.ts';
import { above, footOf, SIGHT } from './ground.ts';
import type { Spell } from './spell.ts';

const SPLINTERS = ['#fff7df', '#ecdcb0', '#e0455a'];
const DUST = '#d9c7a2';

const RIGHT = new THREE.Vector3(1, 0, 0);
const UPWARD = new THREE.Vector3(0, 0.48, -0.88);
const UPPER = [[-0.66, 0.46, 0.12], [-0.36, 0.92, 0.17], [-0.1, 0.42, 0.11], [0.1, 0.42, 0.11], [0.36, 0.92, 0.17], [0.66, 0.46, 0.12]] as const;
const LOWER = [[-0.54, 0.7, 0.14], [-0.2, 0.44, 0.11], [0.2, 0.44, 0.11], [0.54, 0.7, 0.14]] as const;
const CURVE = 0.42;
const GUM = { half: 0.8, high: 0.5, bow: 0.3, width: 0.12 };

interface Bite {
  size: number;
  snap: number;
  hold: number;
  gaps: readonly number[];
}

function jaws(effects: Effects, heart: THREE.Vector3, size: number, gap: number, span: number): void {
  for (const [row, way] of [[UPPER, 1], [LOWER, -1]] as const) for (const [side, length, width] of row) {
    const root = heart.clone().addScaledVector(RIGHT, side * size).addScaledVector(UPWARD, way * size * (gap + 0.62 - CURVE * side * side));
    effects.crystals.link('bone', root, root.clone().addScaledVector(UPWARD, -way * length * size), width * size, span);
  }
}

function gums(effects: Effects, heart: THREE.Vector3, size: number, span: number): void {
  for (const way of [1, -1]) {
    const [left, right] = [-1, 1].map((side) => heart.clone().addScaledVector(RIGHT, side * GUM.half * size).addScaledVector(UPWARD, way * GUM.high * size));
    effects.ribbons.cut('silk', left!, right!, GUM.width * size, -way * GUM.bow * size, span);
  }
}

function slash(effects: Effects, heart: THREE.Vector3, size: number, lean: number): void {
  const reach = RIGHT.clone().multiplyScalar(size).addScaledVector(UPWARD, lean * size);
  effects.ribbons.cut('fire', heart.clone().add(reach), heart.clone().sub(reach), 0.1 * size, 0.18 * size, 0.38);
}

function bite(effects: Effects, target: THREE.Vector3, { size, snap, hold, gaps }: Bite): void {
  const heart = above(target, 0.35).addScaledVector(SIGHT, 0.7);
  gaps.forEach((gap, i) => effects.later((i / gaps.length) * snap, () => jaws(effects, heart, size, gap, (snap / gaps.length) * 1.6)));
  effects.later(snap, () => {
    jaws(effects, heart, size, 0, hold);
    gums(effects, heart, size, hold);
    effects.several(10, (share) => effects.sparks.emit({ look: 'shard', at: heart, velocity: around(share * FULL_TURN + spread(0.4), between(1.6, 3.4) * Math.sqrt(size), between(0.6, 2)), color: pick(SPLINTERS), size: between(0.1, 0.17) * Math.sqrt(size), span: between(0.25, 0.4), gravity: 5 }));
  });
}

export const kiba: Spell = {
  attack: (effects, { points: [target] }) => {
    bite(effects, target, { size: 0.95, snap: 0.1, hold: 0.42, gaps: [0.55] });
    effects.later(0.16, () => slash(effects, above(target, 0.4).addScaledVector(SIGHT, 1), 0.8, 0.5));
  },
  power: (effects, { points: [target] }) => {
    if (!target) return;
    bite(effects, target, { size: 2.4, snap: 0.34, hold: 0.8, gaps: [0.7, 0.6, 0.3] });
    effects.later(0.34, () => {
      effects.quake(target, 3, 0.35);
      effects.rings.burst('dust', footOf(target), 2.6, 0.6);
      effects.dust(footOf(target), 1.4, 14, DUST);
    });
    [0.5, 0, -0.5].forEach((lean, i) => effects.later(0.42 + i * 0.07, () => slash(effects, above(target, 0.5).addScaledVector(SIGHT, 1.4 + i * 0.1), 1.9, lean + 0.1)));
  },
};
