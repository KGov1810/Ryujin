import * as THREE from 'three';
import { V, curvedCone } from '../models/parts.ts';
import { part } from './huntsman.ts';

const QUILT = '#b04a2e';
const SEAM = '#e0a052';
const IRON = '#59535f';
const PLATE = '#7d7686';
const DARK = '#2b2631';
const LEATHER = '#4a2f24';
const GOLD = '#f0bd4a';
const EYES = new THREE.Color('#ffb347').multiplyScalar(1.8);

function helmet(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    part(new THREE.SphereGeometry(0.185, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), IRON, [0, 0.93, 0.02]),
    part(new THREE.CylinderGeometry(0.19, 0.29, 0.13, 9, 1, true), PLATE, [0, 0.885, -0.02], [-0.16, 0, 0]),
    part(new THREE.CylinderGeometry(0.15, 0.13, 0.17, 7), DARK, [0, 0.855, 0.04]),
    part(new THREE.BoxGeometry(0.2, 0.035, 0.03), EYES, [0, 0.885, 0.185]),
    part(new THREE.BoxGeometry(0.16, 0.09, 0.05), PLATE, [0, 0.815, 0.17]),
    part(new THREE.IcosahedronGeometry(0.05, 0), GOLD, [0, 0.99, 0.19]),
  );
  for (const side of [-1, 1]) g.add(curvedCone(V(side * 0.04, 1.0, 0.18), V(side, 0.7, 0.1), V(0, 0.9, 0), 0.34, 0.045, GOLD, { rings: 4, segs: 4 }));
  return g;
}

function mace(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    part(new THREE.CylinderGeometry(0.028, 0.028, 0.5, 5), LEATHER, [0, -0.02, 0]),
    part(new THREE.CylinderGeometry(0.1, 0.055, 0.52, 6), IRON, [0, 0.46, 0]),
    part(new THREE.CylinderGeometry(0.06, 0.1, 0.05, 6), PLATE, [0, 0.745, 0]),
  );
  for (const y of [0.34, 0.5, 0.65]) g.add(part(new THREE.CylinderGeometry(0.06 + y * 0.095, 0.055 + y * 0.09, 0.045, 6), GOLD, [0, y, 0]));
  g.position.set(0.34, 0.5, 0.2);
  g.rotation.set(0.3, 0, -0.22);
  return g;
}

export function plated(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    part(new THREE.CylinderGeometry(0.21, 0.29, 0.46, 9), QUILT, [0, 0.45, 0]),
    part(new THREE.CylinderGeometry(0.292, 0.3, 0.05, 9), SEAM, [0, 0.235, 0]),
    part(new THREE.CylinderGeometry(0.252, 0.262, 0.08, 9), LEATHER, [0, 0.41, 0]),
    part(new THREE.BoxGeometry(0.11, 0.1, 0.05), GOLD, [0, 0.41, 0.25]),
    part(new THREE.CylinderGeometry(0.15, 0.24, 0.11, 8), IRON, [0, 0.71, 0]),
    helmet(),
    mace(),
  );
  for (const side of [-1, 1]) {
    g.add(
      part(new THREE.BoxGeometry(0.15, 0.22, 0.2), IRON, [side * 0.12, 0.11, 0.01]),
      part(new THREE.BoxGeometry(0.16, 0.07, 0.09), PLATE, [side * 0.12, 0.05, 0.1]),
      part(new THREE.CylinderGeometry(0.075, 0.07, 0.24, 6), QUILT, [side * 0.27, 0.6, 0.05], [-0.4, 0, side * 0.25]),
      part(new THREE.CylinderGeometry(0.075, 0.09, 0.15, 6), IRON, [side * 0.32, 0.49, 0.14], [-0.9, 0, side * 0.1]),
      part(new THREE.IcosahedronGeometry(0.08, 0), DARK, [side * 0.33, 0.45, 0.21]),
    );
  }
  return g;
}
