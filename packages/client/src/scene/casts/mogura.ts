import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { footOf, MANY } from './ground.ts';
import type { Spell } from './spell.ts';

const EARTH = ['#8a6238', '#6b4826', '#a67c4a'];
const PIT = ['#160c06', '#6f4a28'] as const;
const CLODS = ['stone', 'stone', 'rock'] as const;
const TREMOR = 0.5;

function soil(effects: Effects, at: THREE.Vector3, count: number, reach: number, size: number): void {
  effects.several(count, (share) => {
    const angle = share * FULL_TURN + spread(0.4);
    effects.sparks.emit({ look: 'dust', at: at.clone().add(around(angle, reach * 0.3, 0.15)), velocity: around(angle, reach * between(0.6, 1), between(0.6, 1.5)), color: pick(EARTH), size: size * between(0.8, 1.2), span: between(0.5, 0.75) });
  });
}

function stones(effects: Effects, at: THREE.Vector3, count: number, pace: number, size: number): void {
  effects.several(count, (share) => {
    const angle = share * FULL_TURN + spread(0.5);
    effects.crystals.toss(pick(CLODS), at.clone().add(around(angle, 0.2, 0.1)), around(angle, pace * between(0.4, 1), between(3, 5.2)), size * between(0.6, 1.3), between(0.75, 1), 10);
  });
}

function slabs(effects: Effects, foot: THREE.Vector3, count: number, reach: number, size: number, span: number): void {
  const turn = between(0, FULL_TURN);
  for (let i = 0; i < count; i++) {
    const angle = turn + (i / count) * FULL_TURN;
    effects.pieces.show('slab', foot.clone().add(around(angle, reach * between(0.8, 1.05), 0.06)), { size: size * between(0.85, 1.2), span, from: foot.clone().add(around(angle, 0.2, -0.3)), turn: -angle, rise: 0.3, fall: 0.25 });
  }
}

export function openGround(effects: Effects, at: THREE.Vector3, size: number, span: number): void {
  const foot = footOf(at);
  effects.rings.mark('crater', foot, { radius: 1.25 * size, span, fill: PIT });
  soil(effects, foot, 8, 1.1 * size, 0.6 * size);
  stones(effects, foot, 9, 1.8 * size, 0.13 * size);
  slabs(effects, foot, 5, 0.85 * size, 0.42 * size, span * 0.9);
}

export const mogura: Spell = {
  attack: (effects, { points: [target] }) => {
    soil(effects, footOf(target), 4, 0.5, 0.4);
    effects.later(0.08, () => openGround(effects, target, 1, 1.1));
  },
  power: (effects, { center, radius, points, walks }) => {
    effects.quake(center, radius, TREMOR);
    soil(effects, footOf(center), 12, 2.4, 0.9);
    const isFull = points.length <= MANY;
    points.forEach((point, i) => effects.later(0.1 + 0.3 * (i / points.length), () => {
      if (isFull) openGround(effects, point, 1.2, 1.7);
      else {
        effects.rings.mark('crater', footOf(point), { radius: 1.1, span: 1.6, fill: PIT });
        stones(effects, footOf(point), 3, 1.6, 0.13);
        soil(effects, footOf(point), 3, 0.9, 0.65);
        slabs(effects, footOf(point), 2, 0.7, 0.4, 1.4);
      }
      effects.later(0.3, () => soil(effects, footOf(walks[i]?.(0.4) ?? point), isFull ? 5 : 2, 0.7, 0.5));
    }));
  },
};
