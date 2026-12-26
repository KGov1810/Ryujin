import * as THREE from 'three';
import { V, curvedCone, mesh, solid } from '../models/parts.ts';

const COAT = '#1f3b33';
const TRIM = '#d9a93f';
const LEATHER = '#5a3d2b';
const SKIN = '#d8a784';
const HORN = '#e8dfc8';

export function part(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, at: [number, number, number], turn: [number, number, number] = [0, 0, 0]): THREE.Mesh {
  const piece = mesh(geometry, solid(color));
  piece.position.set(...at);
  piece.rotation.set(...turn);
  return piece;
}

function antler(side: number): THREE.Mesh[] {
  const root = V(side * 0.16, 2.3, 0.02);
  return [
    curvedCone(root, V(side * 0.9, 1, -0.1), V(side * -0.2, 1, 0), 0.95, 0.075, HORN, { rings: 4, segs: 5 }),
    curvedCone(V(side * 0.42, 2.56, 0), V(side, 0.5, 0.2), V(0, 0.8, 0), 0.42, 0.05, HORN, { rings: 3, segs: 4 }),
    curvedCone(V(side * 0.56, 2.82, 0), V(side * 0.9, 0.7, -0.2), V(0, 0.6, 0), 0.36, 0.042, HORN, { rings: 3, segs: 4 }),
    curvedCone(V(side * 0.24, 2.44, 0.04), V(side * 0.2, 0.7, 0.9), V(0, 0.5, 0), 0.32, 0.042, HORN, { rings: 3, segs: 4 }),
  ];
}

export function huntsman(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    part(new THREE.ConeGeometry(0.78, 1.5, 9, 1, true), COAT, [0, 0.86, -0.12]),
    part(new THREE.CylinderGeometry(0.42, 0.56, 0.98, 8), '#2f5a4c', [0, 1.02, 0.06]),
    part(new THREE.CylinderGeometry(0.58, 0.6, 0.12, 9), LEATHER, [0, 0.82, 0.06]),
    part(new THREE.BoxGeometry(0.2, 0.18, 0.08), TRIM, [0, 0.82, 0.64]),
    part(new THREE.CylinderGeometry(0.62, 0.46, 0.34, 8), '#3d4a45', [0, 1.58, 0.02]),
    part(new THREE.TorusGeometry(0.5, 0.055, 5, 12), TRIM, [0, 1.74, 0.02], [Math.PI / 2, 0, 0]),
    part(new THREE.IcosahedronGeometry(0.25, 1), SKIN, [0, 2, 0.08]),
    part(new THREE.ConeGeometry(0.17, 0.4, 6), '#8a5a35', [0, 1.8, 0.24], [Math.PI, 0, 0]),
    part(new THREE.CylinderGeometry(0.2, 0.31, 0.26, 8), '#3d4a45', [0, 2.18, 0.04]),
    part(new THREE.CylinderGeometry(0.315, 0.315, 0.07, 8), TRIM, [0, 2.08, 0.04]),
    ...antler(-1),
    ...antler(1),
  );
  for (const side of [-1, 1]) {
    g.add(
      part(new THREE.IcosahedronGeometry(0.25, 0), TRIM, [side * 0.62, 1.62, 0.02]),
      part(new THREE.CylinderGeometry(0.13, 0.11, 0.62, 6), COAT, [side * 0.72, 1.28, 0.14], [-0.35, 0, side * 0.12]),
      part(new THREE.IcosahedronGeometry(0.15, 0), LEATHER, [side * 0.76, 0.96, 0.3]),
      part(new THREE.BoxGeometry(0.27, 0.5, 0.36), '#2b211b', [side * 0.24, 0.25, 0.08]),
    );
  }
  g.add(
    part(new THREE.CylinderGeometry(0.035, 0.045, 2.5, 6), LEATHER, [0.8, 1.2, 0.36], [0.12, 0, 0]),
    curvedCone(V(0.8, 2.42, 0.5), V(0, 1, 0.1), V(0, 0, 0), 0.46, 0.11, '#dfe5ee', { rings: 2, segs: 4 }),
    part(new THREE.IcosahedronGeometry(0.3, 1), '#c9b48a', [-0.8, 0.86, 0.42]),
    part(new THREE.TorusGeometry(0.3, 0.035, 4, 9), '#8f7a52', [-0.8, 0.86, 0.42], [0.4, 0.6, 0]),
    part(new THREE.TorusGeometry(0.3, 0.035, 4, 9), '#8f7a52', [-0.8, 0.86, 0.42], [1.5, 0.3, 0.7]),
  );
  return g;
}
