import * as THREE from 'three';
import { V, curvedCone } from '../models/parts.ts';
import { part } from './huntsman.ts';

const SKIN = '#b9684a';
const TROUSERS = '#3e466e';
const APRON = '#c68f4e';
const STITCH = '#f0cf8c';
const LEATHER = '#5b3827';
const BOOT = '#2c2029';
const IRON = '#4a4652';
const STEEL = '#8b8794';
const BRASS = '#e2aa3f';
const WOOD = '#8a5a34';
const CLOTH = '#fbf1e0';
const SUN = '#d8322a';
const BEARD = '#ece4da';
const EYE = '#fff6e0';
const GLOW = 1.8;
const BIG_HEAD = 1.2;

type Spot = [number, number, number];

const bright = (color: string): THREE.Color => new THREE.Color(color).multiplyScalar(GLOW);
const EMBER = bright('#ff6a1c');
const MOLTEN = bright('#ffc24a');

export const HAMMER = [-0.9, 1.2, 1.36] as const;

function hammer(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    part(new THREE.CylinderGeometry(0.055, 0.065, 1.9, 6), WOOD, [0, 0, -0.62], [Math.PI / 2, 0, 0]),
    part(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 6), BRASS, [0, 0, -1.54], [Math.PI / 2, 0, 0]),
    part(new THREE.CylinderGeometry(0.36, 0.36, 0.34, 8), IRON, [0, 0, 0]),
    part(new THREE.CylinderGeometry(0.1, 0.1, 0.8, 6), BRASS, [0, 0, 0], [Math.PI / 2, 0, 0]),
  );
  for (const side of [-1, 1]) {
    g.add(
      part(new THREE.CylinderGeometry(0.395, 0.395, 0.1, 8), BRASS, [0, side * 0.19, 0]),
      part(new THREE.CylinderGeometry(side > 0 ? 0.43 : 0.38, side > 0 ? 0.38 : 0.43, 0.24, 8), EMBER, [0, side * 0.35, 0]),
      part(new THREE.CylinderGeometry(0.33, 0.33, 0.04, 8), MOLTEN, [0, side * 0.475, 0]),
    );
  }
  g.position.set(...HAMMER);
  g.rotation.x = -0.12;
  return g;
}

function furnace(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    part(new THREE.CylinderGeometry(0.46, 0.52, 0.95, 10), IRON, [0, 0, 0]),
    part(new THREE.CylinderGeometry(0.3, 0.47, 0.24, 10, 1, true), STEEL, [0, 0.58, 0]),
    part(new THREE.CircleGeometry(0.3, 10), MOLTEN, [0, 0.66, 0], [-Math.PI / 2, 0, 0]),
    part(new THREE.CylinderGeometry(0.14, 0.17, 0.86, 8, 1, true), IRON, [0.34, 0.86, -0.08], [0, 0, -0.12]),
    part(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 8), BRASS, [0.39, 1.27, -0.08], [0, 0, -0.12]),
    part(new THREE.CircleGeometry(0.15, 8), EMBER, [0.396, 1.325, -0.08], [-Math.PI / 2, 0.12, 0]),
  );
  for (const y of [-0.34, 0.36]) g.add(part(new THREE.CylinderGeometry(0.5 - y * 0.04, 0.52 - y * 0.04, 0.09, 10), BRASS, [0, y, 0]));
  for (const turn of [-1.75, 1.75, Math.PI]) {
    const door = new THREE.Group();
    door.add(part(new THREE.BoxGeometry(0.42, 0.34, 0.06), STEEL, [0, 0, 0.47]), part(new THREE.BoxGeometry(0.32, 0.24, 0.05), EMBER, [0, 0, 0.495]));
    for (const x of [-0.08, 0.08]) door.add(part(new THREE.BoxGeometry(0.035, 0.26, 0.05), IRON, [x, 0, 0.51]));
    door.rotation.y = turn;
    g.add(door);
  }
  g.position.set(0, 1.62, -0.62);
  return g;
}

function head(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    part(new THREE.IcosahedronGeometry(0.29, 1), SKIN, [0, 2.06, 0.26]),
    part(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 9), CLOTH, [0, 2.16, 0.25], [0.12, 0, 0]),
    part(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 8), SUN, [0, 2.14, 0.555], [Math.PI / 2 + 0.12, 0, 0]),
    part(new THREE.IcosahedronGeometry(0.12, 0), BOOT, [0, 2.42, 0.18]),
    curvedCone(V(0, 1.94, 0.44), V(0, -1, 0.42), V(0, 0, -0.1), 0.92, 0.29, BEARD, { rings: 5, segs: 7 }),
    part(new THREE.IcosahedronGeometry(0.07, 0), '#95482f', [0, 2.02, 0.55]),
  );
  for (const side of [-1, 1]) {
    g.add(
      curvedCone(V(side * 0.03, 1.95, 0.52), V(side, -0.25, 0.15), V(0, 0.5, 0), 0.42, 0.085, BEARD, { rings: 3, segs: 5 }),
      part(new THREE.BoxGeometry(0.17, 0.06, 0.09), BEARD, [side * 0.12, 2.1, 0.53], [0.3, 0, side * 0.35]),
      part(new THREE.BoxGeometry(0.09, 0.05, 0.05), EYE, [side * 0.11, 2.04, 0.52]),
      part(new THREE.BoxGeometry(0.035, 0.055, 0.05), BOOT, [side * 0.1, 2.04, 0.53]),
      curvedCone(V(side * 0.05, 2.18, -0.04), V(side, 0.5, -0.6), V(0, -0.6, 0), 0.4, 0.05, CLOTH, { rings: 3, segs: 4 }),
    );
  }
  g.scale.setScalar(BIG_HEAD);
  g.position.set(0, 1.95 * (1 - BIG_HEAD), 0.2 * (1 - BIG_HEAD));
  return g;
}

function apron(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    part(new THREE.CylinderGeometry(0.62, 0.78, 0.92, 9, 1, true, -0.85, 1.7), APRON, [0, 0.62, 0.02]),
    part(new THREE.CylinderGeometry(0.785, 0.79, 0.07, 9, 1, true, -0.85, 1.7), STITCH, [0, 0.2, 0.02]),
    part(new THREE.CylinderGeometry(0.44, 0.63, 0.62, 7, 1, true, -0.75, 1.5), APRON, [0, 1.42, 0.06]),
    part(new THREE.CylinderGeometry(0.445, 0.455, 0.06, 7, 1, true, -0.75, 1.5), STITCH, [0, 1.72, 0.06]),
    part(new THREE.CylinderGeometry(0.645, 0.655, 0.17, 10), LEATHER, [0, 1.1, 0]),
    part(new THREE.BoxGeometry(0.26, 0.24, 0.08), BRASS, [0, 1.1, 0.64]),
  );
  for (const side of [-1, 1]) {
    g.add(
      part(new THREE.BoxGeometry(0.1, 0.52, 0.06), LEATHER, [side * 0.3, 1.8, 0.24], [-0.75, 0, side * 0.12]),
      part(new THREE.BoxGeometry(0.28, 0.26, 0.05), LEATHER, [side * 0.27, 0.72, 0.67], [-0.17, side * 0.4, 0]),
      part(new THREE.BoxGeometry(0.3, 0.05, 0.06), STITCH, [side * 0.27, 0.85, 0.66], [-0.17, side * 0.4, 0]),
    );
  }
  for (const [x, y, size] of [[0.08, 0.42, 0.09], [-0.34, 0.36, 0.06], [0.42, 0.4, 0.07]] as const) g.add(part(new THREE.CircleGeometry(size, 6), BOOT, [x, y, Math.sqrt((0.79 - 0.17 * y) ** 2 - x * x) + 0.02], [-0.17, x * 1.3, 0]));
  return g;
}

function tongs(): THREE.Group {
  const g = new THREE.Group();
  for (const side of [-1, 1]) g.add(part(new THREE.BoxGeometry(0.035, 0.05, 0.72), IRON, [side * 0.045, 0, 0.18], [0, side * -0.09, 0]));
  g.add(part(new THREE.CylinderGeometry(0.21, 0.15, 0.07, 6), MOLTEN, [0, 0.02, 0.66], [0.35, 0, 0]));
  g.position.set(0.92, 1.03, 0.4);
  g.rotation.x = -0.35;
  return g;
}

export function smith(): THREE.Group {
  const g = new THREE.Group();
  g.add(
    part(new THREE.CylinderGeometry(0.58, 0.72, 0.62, 10, 1, true), TROUSERS, [0, 0.72, -0.02]),
    part(new THREE.IcosahedronGeometry(0.6, 1), SKIN, [0, 1.42, 0]),
    part(new THREE.CylinderGeometry(0.36, 0.6, 0.36, 9), SKIN, [0, 1.78, 0.04]),
    apron(),
    head(),
    furnace(),
    hammer(),
    tongs(),
  );
  for (const side of [-1, 1]) {
    const shoulder: Spot = [side * 0.72, 1.68, 0.04];
    g.add(
      part(new THREE.BoxGeometry(0.32, 0.46, 0.42), BOOT, [side * 0.29, 0.23, 0.08]),
      part(new THREE.BoxGeometry(0.34, 0.14, 0.17), STEEL, [side * 0.29, 0.08, 0.24]),
      part(new THREE.IcosahedronGeometry(0.31, 1), SKIN, shoulder),
      part(new THREE.CylinderGeometry(0.2, 0.17, 0.44, 7), SKIN, [side * 0.84, 1.4, 0.1], [-0.2, 0, side * 0.22]),
      part(new THREE.CylinderGeometry(0.17, 0.215, 0.36, 7), LEATHER, [side * 0.89, 1.14, 0.22], [-0.65, 0, 0]),
      part(new THREE.CylinderGeometry(0.21, 0.225, 0.07, 7), BRASS, [side * 0.89, 1.04, 0.3], [-0.65, 0, 0]),
      part(new THREE.IcosahedronGeometry(0.2, 0), SKIN, [side * 0.9, 1.02, 0.4]),
    );
  }
  return g;
}
