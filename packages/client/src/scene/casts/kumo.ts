import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, spread } from './chance.ts';
import { above, footOf, sideOf, SIGHT } from './ground.ts';
import type { Spell } from './spell.ts';

const SILK = '#ffffff';
const DEW = '#d5e6f2';

export const FLIGHT = 0.3;
export const STEP = 0.06;

const SHOT = 0.12;
const LIPS = 1.5;
const SPOKES = 7;
const TURNS = [0.45, 0.85];
const WRAPS = [[0.1, 0.98], [0.5, 0.84], [0.9, 0.64]] as const;

function web(effects: Effects, heart: THREE.Vector3, size: number, span: number): void {
  const turn = between(0, FULL_TURN);
  const up = new THREE.Vector3(0, 0.48, -0.88);
  const knot = (spoke: number, reach: number): THREE.Vector3 => {
    const angle = turn + (spoke / SPOKES) * FULL_TURN;
    return heart.clone().add(new THREE.Vector3(Math.cos(angle) * reach * size, 0, 0)).addScaledVector(up, Math.sin(angle) * reach * size);
  };
  for (let spoke = 0; spoke < SPOKES; spoke++) {
    effects.ribbons.beam('cobweb', heart, knot(spoke, 1), 0.05, span);
    for (const reach of TURNS.slice(spoke % 2)) effects.ribbons.beam('cobweb', knot(spoke, reach), knot(spoke + 1, reach), 0.045, span);
  }
}

function dew(effects: Effects, at: THREE.Vector3, count: number, pace: number): void {
  effects.several(count, (share) => effects.sparks.emit({ look: 'drop', at, velocity: around(share * FULL_TURN + spread(0.5), pace * between(0.6, 1.2), between(0.6, 1.6)), color: share < 0.5 ? SILK : DEW, size: between(0.06, 0.1), span: between(0.3, 0.5), gravity: 5 }));
}

export function closeWeb(effects: Effects, at: THREE.Vector3): void {
  const foot = footOf(at);
  const crown = above(foot, 1.55);
  for (let i = 0; i < SPOKES; i++) {
    const edge = foot.clone().add(around((i / SPOKES) * FULL_TURN, 1.25, 0.05));
    effects.ribbons.cut('cobweb', edge, crown, 0.07, 0.25, 1.2);
    effects.ribbons.beam('cobweb', edge, crown, 0.05, 1.3);
  }
  for (const [height, radius] of WRAPS) for (const turn of [0, Math.PI]) effects.ribbons.orbit('cobweb', above(foot, height), { radius, height: 0, spin: 1.6 }, 0.07, turn, Math.PI * 1.1, 1.25);
  effects.rings.burst('dust', foot, 1.2, 0.45);
  dew(effects, above(foot, 0.7), 10, 1.8);
}

export function spin(effects: Effects, lips: THREE.Vector3, cell: THREE.Vector3, turn = 0): void {
  const side = sideOf(lips, cell);
  effects.ribbons.trail('cobweb', lips, cell, 0.085, turn, FLIGHT * 1.8);
  for (const hand of [1, -1]) effects.ribbons.cut('cobweb', lips, cell.clone().addScaledVector(side, hand * 0.55), 0.05, hand * 0.5, FLIGHT * 2.6);
  effects.later(FLIGHT, () => dew(effects, above(cell, 0.15), 6, 1.6));
}

export const kumo: Spell = {
  attack: (effects, { from, points: [target], walks: [walk] }) => {
    effects.ribbons.cut('cobweb', from, target, 0.055, 0.12, 0.4);
    effects.ribbons.beam('cobweb', from, target, 0.09, 0.3);
    effects.later(SHOT, () => {
      const at = above(walk?.(SHOT) ?? target, 0.35).addScaledVector(SIGHT, 0.6);
      web(effects, at, 0.95, 0.75);
      dew(effects, at, 9, 1.8);
    });
  },
  power: (effects, { center, points }) => {
    const lips = above(center, LIPS);
    effects.several(8, (share) => effects.sparks.emit({ look: 'smoke', at: lips, velocity: around(share * FULL_TURN, 1.4, 0.8), color: SILK, size: 0.4, span: 0.4 }));
    points.forEach((point, i) => effects.later(i * STEP, () => {
      const cell = footOf(point).setY(0.1);
      spin(effects, lips, cell, i * 1.3);
      effects.later(FLIGHT, () => effects.rings.burst('dust', cell, 1.1, 0.4));
    }));
  },
};
