import * as THREE from 'three';
import { V, curvedCone } from '../models/parts.ts';
import { part } from './huntsman.ts';

const COAT = '#4b2f5c';
const VEST = '#6b4a7d';
const CAPE = '#2c1f3a';
const APRON = '#a5814f';
const LEATHER = '#5a3d2b';
const BRASS = '#d9a93f';
const BONE = '#efe3c2';
const BEARD = '#dcdde6';
const FELT = '#241a30';
const WOOD = '#6b4a34';
const IRON = '#34393f';
const PATCHES = ['#c98a35', '#3c8a80', '#a8452f', '#7f9a45'] as const;
const BOOT = '#1d1720';
const GLASS = '#e8f4f2';
const GLOW = 1.7;

export const BREW = '#d63cff';
export const RAISED_HAND = [-0.74, 2.45, 0.15] as const;

const BREWS = [BREW, '#39e0ff', '#ffd23c', '#7dff5a', '#ff6a3a'] as const;

type Spot = [number, number, number];

const bright = (color: string): THREE.Color => new THREE.Color(color).multiplyScalar(GLOW);

function flask([x, y, z]: Spot, size: number, color: string): THREE.Group {
  const g = new THREE.Group();
  g.add(
    part(new THREE.SphereGeometry(1, 6, 4), bright(color), [0, 0, 0]),
    part(new THREE.CylinderGeometry(0.3, 0.42, 0.9, 5, 1, true), GLASS, [0, 1.15, 0]),
    part(new THREE.ConeGeometry(0.45, 0.4, 5, 1, true), WOOD, [0, 1.7, 0]),
  );
  g.position.set(x, y, z);
  g.scale.setScalar(size);
  return g;
}

export const vial = (): THREE.Group => flask([0, 0, 0], 0.3, BREW);

function rack(): THREE.Group {
  const g = new THREE.Group();
  for (const side of [-1, 1]) g.add(part(new THREE.BoxGeometry(0.09, 1.65, 0.09), WOOD, [side * 0.68, 1.9, -0.56]));
  [1.32, 1.92, 2.5].forEach((y, row) => {
    g.add(part(new THREE.BoxGeometry(1.5, 0.07, 0.34), WOOD, [0, y, -0.54]));
    [-0.48, -0.16, 0.16, 0.48].forEach((x, i) => {
      if (row === 0 && i % 3 !== 0) return;
      g.add(flask([x, y + 0.17, -0.52], 0.135 + ((i + row) % 2) * 0.02, BREWS[(i * 2 + row * 3) % BREWS.length]!));
    });
  });
  return g;
}

function mask(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    part(new THREE.IcosahedronGeometry(0.27, 0), CAPE, [0, 1.95, 0.3]),
    curvedCone(V(0, 1.8, 0.4), V(0, -1, 0.45), V(0, 0, 0.12), 0.85, 0.17, BEARD, { rings: 3, segs: 6 }),
    curvedCone(V(0, 1.94, 0.42), V(0, -0.2, 1), V(0, -0.42, 0), 0.72, 0.17, BONE, { rings: 5, segs: 6 }),
  );
  for (const side of [-1, 1]) {
    g.add(
      part(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 8), BRASS, [side * 0.12, 2.03, 0.5], [Math.PI / 2 - 0.2, 0, side * -0.25]),
      part(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 6), bright('#7dffb0'), [side * 0.122, 2.035, 0.51], [Math.PI / 2 - 0.2, 0, side * -0.25]),
    );
  }
  return g;
}

function hat(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    part(new THREE.CylinderGeometry(0.5, 0.56, 0.05, 12), FELT, [0, 0, 0]),
    part(new THREE.CylinderGeometry(0.31, 0.35, 0.11, 8), BRASS, [0, 0.075, 0]),
    curvedCone(V(0, 0.08, 0), V(0, 1, 0), V(0.18, 0, -0.42), 0.95, 0.31, (u) => new THREE.Color(FELT).lerp(new THREE.Color(VEST), u), { rings: 5, segs: 8 }),
  );
  g.position.set(0, 2.17, 0.24);
  g.rotation.x = -0.22;
  return g;
}

function coat(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    part(new THREE.CylinderGeometry(0.42, 0.76, 1.12, 10, 1, true), COAT, [0, 0.68, -0.04]),
    part(new THREE.CylinderGeometry(0.735, 0.77, 0.1, 10, 1, true), PATCHES[0], [0, 0.17, -0.04]),
    part(new THREE.CylinderGeometry(0.46, 0.42, 0.62, 9), VEST, [0, 1.4, 0.08], [0.2, 0, 0]),
    part(new THREE.CylinderGeometry(0.47, 0.5, 0.12, 10), LEATHER, [0, 1.12, 0.03]),
    part(new THREE.BoxGeometry(0.18, 0.17, 0.08), BRASS, [0, 1.12, 0.52]),
    part(new THREE.CylinderGeometry(0.2, 0.3, 0.72, 4, 1, true, -0.8, 1.6), APRON, [0, 0.74, 0.36]),
    part(new THREE.ConeGeometry(0.68, 0.5, 10, 1, true), CAPE, [0, 1.72, 0.12], [0.18, 0, 0]),
  );
  const seams: [number, number, number][] = [[0.75, 0.5, 0], [-0.8, 0.62, 1], [2.1, 0.42, 2], [-1.75, 0.8, 3], [1.5, 0.88, 1], [-2.6, 0.45, 0], [3, 0.8, 2]];
  for (const [turn, y, tone] of seams) {
    const patch = new THREE.Group();
    patch.add(part(new THREE.PlaneGeometry(0.22, 0.24), PATCHES[tone]!, [0, y, 0.81 - 0.3 * y], [-0.3, 0, 0.15]));
    patch.position.z = -0.04;
    patch.rotation.y = turn;
    g.add(patch);
  }
  [-0.32, -0.2, 0.2, 0.32].forEach((x, i) => g.add(part(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 5), bright(BREWS[(i + 1) % BREWS.length]!), [x, 1.02, 0.45 - Math.abs(x) * 0.3])));
  return g;
}

function staff(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    part(new THREE.CylinderGeometry(0.04, 0.05, 2.68, 6), WOOD, [0.82, 1.3, 0.42]),
    part(new THREE.TorusGeometry(0.2, 0.035, 4, 7, Math.PI), WOOD, [1.02, 2.62, 0.42]),
    part(new THREE.CylinderGeometry(0.014, 0.014, 0.28, 4, 1, true), BRASS, [1.22, 2.5, 0.42]),
    part(new THREE.CylinderGeometry(0.21, 0.13, 0.3, 8), IRON, [1.22, 2.13, 0.42]),
    part(new THREE.TorusGeometry(0.19, 0.035, 4, 8), BRASS, [1.22, 2.28, 0.42], [Math.PI / 2, 0, 0]),
    part(new THREE.CircleGeometry(0.18, 9), bright('#a6ff4a'), [1.22, 2.31, 0.42], [-Math.PI / 2, 0, 0]),
  );
  return g;
}

export function apothecary(): THREE.Group {
  const g = new THREE.Group();
  g.add(coat(), rack(), mask(), hat(), staff(), flask([-0.76, 1.3, 0.5], 0.17, BREW));
  for (const side of [-1, 1]) {
    g.add(
      part(new THREE.BoxGeometry(0.24, 0.42, 0.36), BOOT, [side * 0.22, 0.21, 0.1]),
      part(new THREE.CylinderGeometry(0.13, 0.19, 0.66, 7), COAT, [side * 0.66, 1.36, 0.22], [-0.5, 0, side * 0.2]),
      part(new THREE.IcosahedronGeometry(0.12, 0), LEATHER, [side * 0.78, 1.12, 0.42]),
    );
  }
  return g;
}
