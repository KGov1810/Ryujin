import * as THREE from 'three';
import { V } from '../models/parts.ts';
import { around, between, FULL_TURN, pick } from './casts/chance.ts';
import type { Effects } from './effects.ts';
import { part } from './huntsman.ts';

const CLOTH = '#5c7a6d';
const CAPE = '#3f574d';
const LEATHER = '#6a4528';
const STRAW = '#e6cf8c';
const WEAVE = '#b8924a';
const SKIN = '#cf9a72';
const BEARD = '#8f4a26';
const WOOD = '#7d4f2b';
const BAR = '#d9b274';
const COAT = '#8d8088';
const MUZZLE = '#a99ca3';
const EAR = '#4a4046';
const COLLAR = '#e23a3f';
const EYE = '#ffd76a';
const BRASS = '#d9a93f';
const BOOT = '#3a2c20';
const STICK = '#5a3d2b';
const DUST = '#cdb68e';
const BAR_WIDTH = 0.024;

export const CAGE = { center: [0, 1.17, -0.42], half: [0.4, 0.46, 0.3] } as const;

type Spot = [number, number, number];

function beam(from: Spot, to: Spot, width: number, color: string, sides = 4): THREE.Mesh {
  const [start, reach] = [V(...from), V(...to).sub(V(...from))];
  const piece = part(new THREE.CylinderGeometry(width, width, reach.length(), sides, 1, true), color, [0, 0, 0]);
  piece.quaternion.setFromUnitVectors(V(0, 1, 0), reach.clone().normalize());
  piece.position.copy(start.addScaledVector(reach, 0.5));
  return piece;
}

function captive([x, y, z]: Spot, turn: number): THREE.Group {
  const hound = new THREE.Group();
  hound.add(
    part(new THREE.BoxGeometry(0.17, 0.3, 0.17), COAT, [0, -0.2, -0.07], [0.2, 0, 0]),
    part(new THREE.BoxGeometry(0.19, 0.06, 0.19), COLLAR, [0, -0.07, -0.04], [0.2, 0, 0]),
    part(new THREE.BoxGeometry(0.18, 0.16, 0.18), MUZZLE, [0, 0.05, 0]),
    part(new THREE.BoxGeometry(0.1, 0.09, 0.13), EAR, [0, 0.01, 0.14]),
  );
  for (const side of [-1, 1]) {
    hound.add(
      part(new THREE.ConeGeometry(0.05, 0.15, 4, 1, true), EAR, [side * 0.065, 0.19, -0.03], [0, 0, side * -0.25]),
      part(new THREE.PlaneGeometry(0.04, 0.04), EYE, [side * 0.05, 0.08, 0.095]),
    );
  }
  hound.position.set(x, y, z);
  hound.rotation.y = turn;
  return hound;
}

function cage(): THREE.Group {
  const g = new THREE.Group();
  const [[, y, z], [w, h, d]] = [CAGE.center, CAGE.half];
  const [low, high, back, front] = [y - h, y + h, z - d, z + d];
  g.add(part(new THREE.BoxGeometry(2 * w, 0.07, 2 * d), WOOD, [0, low, z]));
  for (const x of [-w, w]) {
    for (const at of [back, front]) g.add(part(new THREE.BoxGeometry(0.08, 2 * h + 0.1, 0.08), WOOD, [x, y, at]));
    g.add(part(new THREE.BoxGeometry(0.07, 0.07, 2 * d), WOOD, [x, high, z]));
    for (const share of [-0.33, 0.33]) g.add(beam([x, low, z + share * d], [x, high, z + share * d], BAR_WIDTH, BAR));
  }
  for (const at of [back, front]) {
    g.add(part(new THREE.BoxGeometry(2 * w, 0.07, 0.07), WOOD, [0, high, at]));
    for (const share of [-0.5, 0, 0.5]) g.add(beam([share * w, low, at], [share * w, high, at], BAR_WIDTH, BAR));
  }
  for (const share of [-0.33, 0.33]) g.add(beam([share * w, high, back], [share * w, high, front], BAR_WIDTH, BAR));
  g.add(part(new THREE.BoxGeometry(0.13, 0.14, 0.06), BRASS, [w * 0.5, y - 0.12, front + 0.05]));
  g.add(captive([-0.2, high - 0.19, front - 0.13], -0.15), captive([0.2, high - 0.27, front - 0.13], 0.3), captive([-0.23, y, back + 0.19], -1.75), captive([0.23, y + 0.08, back + 0.19], 1.75));
  return g;
}

export function cager(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    part(new THREE.CylinderGeometry(0.27, 0.34, 0.42, 9), CLOTH, [0, 0.4, 0.02], [0.16, 0, 0]),
    part(new THREE.CylinderGeometry(0.335, 0.345, 0.08, 9), LEATHER, [0, 0.33, 0.02], [0.16, 0, 0]),
    part(new THREE.IcosahedronGeometry(0.28, 1), CAPE, [0, 0.62, 0.13]),
    part(new THREE.IcosahedronGeometry(0.15, 1), SKIN, [0, 0.84, 0.36]),
    part(new THREE.ConeGeometry(0.14, 0.3, 6), BEARD, [0, 0.7, 0.45], [Math.PI - 0.25, 0, 0]),
    part(new THREE.ConeGeometry(0.4, 0.16, 11), STRAW, [0, 0.95, 0.36], [0.12, 0, 0]),
    part(new THREE.ConeGeometry(0.17, 0.17, 8), WEAVE, [0, 1.04, 0.37], [0.12, 0, 0]),
    cage(),
  );
  for (const side of [-1, 1]) {
    g.add(
      part(new THREE.BoxGeometry(0.17, 0.24, 0.22), BOOT, [side * 0.15, 0.12, 0.02]),
      part(new THREE.BoxGeometry(0.07, 0.34, 0.05), LEATHER, [side * 0.17, 0.62, 0.39], [-0.3, 0, side * 0.1]),
      part(new THREE.CylinderGeometry(0.09, 0.075, 0.28, 6), CLOTH, [side * 0.34, 0.6, 0.2], [-0.5, 0, side * 0.3]),
      part(new THREE.CylinderGeometry(0.07, 0.06, 0.22, 6), SKIN, [side * 0.37, 0.52, 0.36], [1.35, 0, 0]),
      part(new THREE.IcosahedronGeometry(0.08, 0), LEATHER, [side * 0.37, 0.54, 0.48]),
    );
  }
  g.add(beam([0.38, 0, 0.5], [0.37, 1.12, 0.48], 0.032, STICK, 5), part(new THREE.IcosahedronGeometry(0.065, 0), STICK, [0.37, 1.13, 0.48]));
  return g;
}

export function breakCage(effects: Effects, at: THREE.Vector3, land: (x: number, z: number) => number): void {
  const size = V(0.55, 0.09, 0.1);
  effects.several(9, (share) => {
    const landing = at.clone().add(around(share * FULL_TURN + between(-0.3, 0.3), between(0.7, 1.35), 0));
    effects.pieces.show('block', landing.setY(land(landing.x, landing.z)), { from: at, size, tint: pick([WOOD, WOOD, BAR]), turn: between(0, FULL_TURN), span: between(1, 1.4), rise: 0.35, fall: 0.25 });
  });
  effects.dust(at.clone().setY(at.y - 0.5), 1, 5, DUST);
}
