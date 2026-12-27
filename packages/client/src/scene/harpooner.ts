import * as THREE from 'three';
import { curvedCone, V } from '../models/parts.ts';
import { part } from './huntsman.ts';

const COAT = '#2b4754';
const CAPE = '#3d6470';
const VEST = '#8a3f33';
const LEATHER = '#54372a';
const BOOT = '#251d1f';
const SKIN = '#b9825f';
const BEARD = '#e9ece6';
const STRAW = '#d2a85e';
const WEAVE = '#8a5f31';
const BONE = '#f7ecd0';
const BRASS = '#dba03c';
const IRON = '#3b414c';
const STEEL = '#e3ebf1';
const ROPE = '#ecd29a';
const NET = '#a8c9b8';
const SHELL = '#ff9f9a';
const PEARL = '#fff0e6';
const STAR = '#ff7a3c';
const CROWN = 7;

export const MUZZLE = [-0.84, 2.1, 1.45] as const;
export const LAUNCHER = { back: [-0.84, 1.28, -0.5], front: [-0.84, 1.36, 1.5] } as const;
export const COIL = [0.82, 0.98, 0.4] as const;

type Spot = readonly [number, number, number];

function strand(from: Spot, to: Spot, width: number, color: string): THREE.Mesh {
  const [start, reach] = [V(...from), V(...to).sub(V(...from))];
  const piece = part(new THREE.CylinderGeometry(width, width, reach.length(), 3, 1, true), color, [0, 0, 0]);
  piece.quaternion.setFromUnitVectors(V(0, 1, 0), reach.clone().normalize());
  piece.position.copy(start.addScaledVector(reach, 0.5));
  return piece;
}

export function harpoon(length: number): THREE.Group {
  const g = new THREE.Group();
  g.add(
    part(new THREE.CylinderGeometry(0.05, 0.06, length, 6, 1, true), WEAVE, [0, 0, -0.4 - length / 2], [Math.PI / 2, 0, 0]),
    part(new THREE.CylinderGeometry(0.085, 0.085, 0.16, 6, 1, true), BRASS, [0, 0, -0.44], [Math.PI / 2, 0, 0]),
    part(new THREE.ConeGeometry(0.16, 0.56, 4), STEEL, [0, 0, -0.26], [Math.PI / 2, Math.PI / 4, 0]),
  );
  for (const side of [-1, 1]) g.add(part(new THREE.ConeGeometry(0.07, 0.42, 3), STEEL, [side * 0.2, 0, -0.5], [-Math.PI / 2, 0, side * 0.55]));
  return g;
}

function coil([x, y, z]: Spot, radius: number, turns: number, tilt: Spot): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < turns; i++) g.add(part(new THREE.TorusGeometry(radius - i * 0.02, 0.055, 4, 9), i % 2 ? WEAVE : ROPE, [0, 0, (i - (turns - 1) / 2) * 0.09]));
  g.position.set(x, y, z);
  g.rotation.set(...tilt);
  return g;
}

function launcher(): THREE.Group {
  const g = new THREE.Group();
  const [x, y] = LAUNCHER.back;
  g.add(
    part(new THREE.CylinderGeometry(0.17, 0.2, 1.24, 9, 1, true), IRON, [x, y + 0.03, 0.22], [Math.PI / 2 - 0.04, 0, 0]),
    part(new THREE.CylinderGeometry(0.25, 0.18, 0.2, 9, 1, true), BRASS, [x, y + 0.055, 0.86], [Math.PI / 2 - 0.04, 0, 0]),
    part(new THREE.CylinderGeometry(0.215, 0.215, 0.09, 9, 1, true), BRASS, [x, y + 0.02, 0.1], [Math.PI / 2 - 0.04, 0, 0]),
    part(new THREE.IcosahedronGeometry(0.2, 0), BRASS, [x, y, -0.42]),
    part(new THREE.CylinderGeometry(0.17, 0.17, 0.26, 9), ROPE, [x, y - 0.27, 0.36], [0, 0, Math.PI / 2]),
    part(new THREE.CylinderGeometry(0.21, 0.21, 0.05, 9), IRON, [x - 0.15, y - 0.27, 0.36], [0, 0, Math.PI / 2]),
    part(new THREE.CylinderGeometry(0.21, 0.21, 0.05, 9), IRON, [x + 0.15, y - 0.27, 0.36], [0, 0, Math.PI / 2]),
  );
  const loaded = harpoon(0.5);
  loaded.position.set(x, y + 0.09, 1.56);
  loaded.rotation.x = -0.04;
  g.add(loaded);
  return g;
}

function scallop(side: number): THREE.Group {
  const g = new THREE.Group();
  const ribs = 7;
  for (let i = 0; i < ribs; i++) {
    const turn = (i / (ribs - 1) - 0.5) * 2;
    g.add(part(new THREE.ConeGeometry(0.1, 0.46, 4, 1, true), i % 2 ? PEARL : SHELL, [Math.sin(turn) * 0.2, Math.cos(turn) * 0.2, 0], [0, Math.PI / 4, Math.PI - turn]));
  }
  g.position.set(side * 0.56, 1.62, 0.06);
  g.rotation.set(-0.5, 0, side * -1.05);
  return g;
}

function net(): THREE.Group {
  const g = new THREE.Group();
  const strands = 7;
  for (let i = 0; i < strands; i++) {
    const at = (turn: number, y: number, radius: number): Spot => [Math.sin(turn) * radius, y, Math.cos(turn) * radius - 0.02];
    const turn = 0.75 + (i / (strands - 1)) * 4.8;
    for (const aside of [-0.42, 0.42]) g.add(strand(at(turn, 1.72, 0.5), at(turn + aside, 0.86, 0.68), 0.017, NET));
    if (i % 2 === 0) g.add(part(new THREE.IcosahedronGeometry(0.07, 0), i % 4 ? SHELL : BRASS, [...at(turn + 0.42, 0.82, 0.72)]));
  }
  return g;
}

function star([x, y, z]: Spot, turn: Spot, size: number): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    g.add(part(new THREE.ConeGeometry(size * 0.34, size, 3, 1, true), STAR, [Math.sin(angle) * size * 0.45, Math.cos(angle) * size * 0.45, 0], [0, 0, -angle]));
  }
  g.position.set(x, y, z);
  g.rotation.set(...turn);
  return g;
}

function head(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    part(new THREE.IcosahedronGeometry(0.27, 1), SKIN, [0, 1.98, 0.16]),
    part(new THREE.ConeGeometry(0.06, 0.16, 4), SKIN, [0, 1.98, 0.44], [Math.PI / 2, 0, 0]),
    part(new THREE.BoxGeometry(0.17, 0.12, 0.05), BOOT, [0.12, 2.04, 0.39], [0, 0.25, 0]),
    curvedCone(V(0, 1.83, 0.3), V(0, -1, 0.42), V(0, 0, 0.16), 0.86, 0.23, BEARD, { rings: 4, segs: 7 }),
  );
  for (const side of [-1, 1]) g.add(curvedCone(V(side * 0.12, 1.86, 0.38), V(side * 0.7, -1, 0.5), V(side * 0.3, 0.3, 0), 0.56, 0.08, BEARD, { rings: 3, segs: 4 }));
  return g;
}

function hat(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    part(new THREE.ConeGeometry(0.74, 0.34, 13, 1, true), STRAW, [0, 0.1, 0]),
    part(new THREE.CylinderGeometry(0.735, 0.76, 0.06, 13, 1, true), WEAVE, [0, -0.08, 0]),
    part(new THREE.ConeGeometry(0.34, 0.2, 9, 1, true), VEST, [0, 0.21, 0]),
  );
  for (let i = 0; i < CROWN; i++) {
    const turn = ((i + 0.5) / CROWN) * Math.PI * 2;
    const [x, z] = [Math.sin(turn), Math.cos(turn)];
    g.add(curvedCone(V(x * 0.4, 0.12, z * 0.4), V(x * 0.95, 1, z * 0.95), V(x * -0.62, 0.35, z * -0.62), 0.66, 0.085, BONE, { rings: 4, segs: 4 }));
  }
  g.position.set(0, 2.25, 0.1);
  g.rotation.x = 0.08;
  return g;
}

function coat(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    part(new THREE.CylinderGeometry(0.46, 0.8, 1.14, 11, 1, true), COAT, [0, 0.69, -0.04]),
    part(new THREE.CylinderGeometry(0.775, 0.81, 0.1, 11, 1, true), NET, [0, 0.17, -0.04]),
    part(new THREE.CylinderGeometry(0.52, 0.46, 0.64, 9), VEST, [0, 1.4, 0.04], [0.1, 0, 0]),
    part(new THREE.CylinderGeometry(0.51, 0.54, 0.15, 10), LEATHER, [0, 1.12, 0.02]),
    part(new THREE.CylinderGeometry(0.17, 0.17, 0.09, 8), BRASS, [0, 1.12, 0.53], [Math.PI / 2, 0, 0]),
    part(new THREE.ConeGeometry(0.74, 0.46, 11, 1, true), CAPE, [0, 1.72, 0.04], [0.1, 0, 0]),
    star([0.26, 1.42, 0.55], [-0.25, 0.45, 0.2], 0.17),
    star([-0.3, 0.66, 0.6], [-0.3, -0.5, 0.6], 0.15),
    star([0.44, 0.42, 0.56], [-0.3, 0.65, 0.1], 0.13),
  );
  return g;
}

export function harpooner(): THREE.Group {
  const g = new THREE.Group();
  g.add(coat(), net(), scallop(1), scallop(-1), head(), hat(), launcher(), coil(COIL, 0.27, 3, [0.2, 0.35, 0]), coil([0, 1.36, -0.5], 0.36, 3, [0.15, 0, 0]));
  for (const side of [-1, 1]) {
    g.add(
      part(new THREE.BoxGeometry(0.28, 0.44, 0.4), BOOT, [side * 0.25, 0.22, 0.1]),
      part(new THREE.CylinderGeometry(0.16, 0.13, 0.62, 7), CAPE, [side * 0.72, 1.36, 0.1], [-0.35, 0, side * 0.16]),
      part(new THREE.IcosahedronGeometry(0.15, 0), SKIN, [side * 0.8, 1.05, 0.3]),
    );
  }
  return g;
}
