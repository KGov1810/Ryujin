import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { isCalm } from '../motion.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf, lying } from './ground.ts';
import type { Road, Spell } from './spell.ts';

const GLINTS = ['#fffdf6', '#dfe6ec', '#e8bd58'];
const BACK = 1.6;
const AHEAD = 0.45;
const HIT = 0.07;
const SPLINTERS = [[0.72, 0.36], [0.34, 0.55], [0.46, 0.3], [0.3, 0.6], [0.66, 0.44], [0.4, 0.34], [0.26, 0.5], [0.42, 0.42]] as const;
const RAYS = [[0.3, 1.05, 0.5], [1.15, 0.6, 1], [2.3, 0.85, 0.2], [3.4, 1.15, 0.7], [4.3, 0.55, 1.1], [5.4, 0.9, 0.4]] as const;

const MOSAIC = [
  [8, 0.5, 1.15, 1.2, 0.1, 3],
  [61, 0.42, 0.95, 1.05, -0.22, 9],
  [132, 0.55, 1.25, 1.1, 0.18, 1],
  [184, 0.4, 0.9, 1.15, -0.12, 14],
  [239, 0.56, 1.2, 1.25, 0.24, 6],
  [310, 0.46, 1.1, 1, -0.16, 11],
  [0, 1.14, 0.92, 1.05, 0.14, 7],
  [27, 1.04, 0.75, 0.9, -0.24, 16],
  [58, 1.2, 1.05, 0.95, 0.08, 2],
  [93, 1.06, 0.85, 1.15, 0.26, 12],
  [119, 1.16, 0.72, 0.85, -0.18, 5],
  [147, 1.08, 1.1, 1.05, -0.06, 17],
  [183, 1.2, 0.82, 0.92, 0.22, 0],
  [211, 1.02, 0.9, 1.2, -0.2, 10],
  [244, 1.18, 1.08, 0.86, 0.12, 4],
  [278, 1.05, 0.8, 1.1, -0.26, 15],
  [304, 1.22, 0.78, 0.9, 0.2, 8],
  [334, 1.08, 1.12, 1.08, -0.1, 13],
] as const;
const HEIGHT = 3;
const BEHIND = 1.6;
const RADIUS = 1.6;
const FLIGHT = 0.38;
const BREAK = 1.6;
const FALL = 0.8;
const CROSSFADE = 0.1;
const SWEEPS = [0.56, 1.18];
const BANDS = 6;
const ACROSS = new THREE.Vector3(0.78, 0, 0.62);
const ALONG = new THREE.Vector3(-0.62, 0, 0.78);
const CLEAR = 0.95;
const LYING = 0.05;

function ray(effects: Effects, from: THREE.Vector3, target: THREE.Vector3): void {
  effects.ribbons.beam('glint', from, target, 0.085, 0.28);
  effects.ribbons.cut('glint', from, target, 0.038, 0, 0.32);
  effects.ribbons.cut('sun', from, target, 0.014, 0, 0.3);
  effects.later(HIT, () => {
    effects.several(5, () => effects.sparks.emit({ look: 'shard', at: target, velocity: new THREE.Vector3(spread(3), between(0.4, 2), spread(3)), color: pick(GLINTS), size: between(0.12, 0.2), span: 0.25 }));
    const spin = between(0, FULL_TURN);
    for (const [angle, reach, high] of RAYS) {
      const tip = target.clone().add(around(spin + angle, reach, high));
      effects.ribbons.cut('glint', target.clone().lerp(tip, 0.15), tip, 0.035, 0, 0.2);
    }
    SPLINTERS.forEach(([length, narrow], i) => {
      const land = target.clone().add(around(spin + ((i + between(0.2, 0.8)) / SPLINTERS.length) * FULL_TURN, between(1.1, 1.9), between(-0.1, 0.4)));
      effects.pieces.show('pane', land, { size: new THREE.Vector3(length * narrow, length, length), span: between(0.55, 0.7), from: above(target, 0.3), turn: between(0, FULL_TURN), rise: 0.65, fall: 0.35 });
    });
  });
}

function offRoad(effects: Effects, road: Road, center: THREE.Vector3, at: THREE.Vector3): THREE.Vector3 {
  const home = footOf(center);
  const spot = footOf(at);
  for (let share = 0; share < 1 && road.some((cell) => Math.hypot(cell.at.x - spot.x, cell.at.z - spot.z) < CLEAR); share += 0.2) spot.lerpVectors(footOf(at), home, share + 0.2);
  return lying(effects, spot, LYING);
}

function shard(effects: Effects, road: Road, center: THREE.Vector3, heart: THREE.Vector3, at: THREE.Vector3, size: THREE.Vector3, turn: number, order: number): void {
  const isStill = isCalm();
  const side = order % 2 ? 1 : -1;
  const from = above(center, between(1.3, 2)).add(new THREE.Vector3(side * between(0.7, 1.6), 0, between(-0.4, 0.5)));
  const span = isStill ? 2.4 : BREAK + CROSSFADE;
  effects.pieces.show('pane', at, { size, span, from, turn, rise: (FLIGHT + between(0, 0.1)) / span, fall: (isStill ? 0.2 : CROSSFADE) / span });
  if (isStill) return;
  effects.later(BREAK, () => {
    const out = at.clone().sub(heart).multiplyScalar(between(1.5, 2.1));
    const land = offRoad(effects, road, center, at.clone().add(out).add(new THREE.Vector3(spread(0.3), 0, spread(0.3))));
    effects.pieces.show('pane', land, { size: size.clone().multiplyScalar(0.85), span: between(0.65, FALL), from: at, turn: turn + spread(2), rise: 0.6, fall: 0.35 });
  });
}

function sweep(effects: Effects, heart: THREE.Vector3): void {
  for (let i = 0; i < BANDS; i++) {
    effects.later(i * 0.045, () => {
      const offset = ((i + 0.5) / BANDS - 0.5) * 2 * RADIUS * 0.7;
      const middle = above(heart, 0.15).addScaledVector(ACROSS, offset);
      const half = Math.sqrt(RADIUS ** 2 - offset ** 2) * 0.7;
      effects.ribbons.beam('wind', middle.clone().addScaledVector(ALONG, -half), middle.clone().addScaledVector(ALONG, half), 0.18, 0.14);
    });
  }
}

export const kagami: Spell = {
  attack: (effects, { from, center, points }) => {
    const isAside = Math.hypot(from.x - center.x, from.z - center.z) > 0;
    points.forEach((target) => ray(effects, isAside ? above(center, BACK).addScaledVector(footOf(target).sub(footOf(center)).normalize(), AHEAD) : from, target));
  },
  power: (effects, { center, road }) => {
    const heart = above(center, HEIGHT).add(new THREE.Vector3(0, 0, -BEHIND));
    effects.several(10, (share) => effects.sparks.emit({ look: 'shard', at: above(center, BACK), velocity: around(share * FULL_TURN, between(1, 2.2), between(1.5, 3)), color: pick(GLINTS), size: between(0.1, 0.16), span: 0.4, gravity: 4 }));
    MOSAIC.forEach(([degrees, radius, width, length, skew, layer], order) => {
      const angle = THREE.MathUtils.degToRad(degrees);
      const at = heart.clone().add(around(angle, radius, layer * 0.007));
      shard(effects, road, center, heart, at, new THREE.Vector3(width, 1, length), Math.atan2(-Math.cos(angle), -Math.sin(angle)) + skew, order);
    });
    for (const start of SWEEPS) effects.later(start, () => sweep(effects, heart));
    effects.later(BREAK, () => effects.several(18, (share) => effects.sparks.emit({ look: 'shard', at: heart.clone().add(around(share * FULL_TURN + spread(0.4), between(0.3, 1.4), 0)), velocity: around(share * FULL_TURN + spread(0.7), between(1.2, 3), between(-0.2, 1.6)), color: pick(GLINTS), size: between(0.07, 0.14), span: between(0.35, 0.6), gravity: 5 })));
  },
};
