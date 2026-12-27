import * as THREE from 'three';
import { V, curvedCone, loft } from '../models/parts.ts';
import type { Key } from '../models/parts.ts';
import { part } from './huntsman.ts';

const SKIN = '#c65a38';
const PAINT = '#9c0d14';
const MANE = '#e3201b';
const TIP = '#ff8a2a';
const BONE = '#f3e4c4';
const SOCKET = '#3a0d10';
const FUR = '#3a231c';
const TUFT = '#5b3a2a';
const LEATHER = '#2a1a18';
const SASH = '#c4161c';
const IRON = '#59606c';
const LINK = '#aeb7c2';
const STEEL = '#cfd8e2';
const EDGE = '#ffffff';
const WOOD = '#4a2a1c';
const EYE = '#ffd23c';
const EMBER = '#ff5a14';
const SPARK = '#ffb52e';
const GLOW = 1.8;
const FULL_TURN = Math.PI * 2;
const SHOULDER = [0.26, 0.86, 0.12] as const;
const ELBOW = [0.4, 0.65, 0.12] as const;
const HAND = [0.4, 0.5, 0.33] as const;

type Spot = [number, number, number];

const bright = (color: string): THREE.Color => new THREE.Color(color).multiplyScalar(GLOW);
const flaming = (from: string, to: string) => (u: number): THREE.Color => new THREE.Color(from).lerp(new THREE.Color(to), u * u);

function torso(): THREE.Mesh {
  const keys: Key[] = [
    [0, 0.42, -0.02, 0.21, 0.18],
    [0, 0.56, 0.02, 0.23, 0.19],
    [0, 0.72, 0.09, 0.32, 0.23],
    [0, 0.86, 0.14, 0.3, 0.2],
    [0, 0.96, 0.2, 0.12, 0.11],
  ];
  return loft(keys, { rings: 6, segs: 10, color: (_, __, ring) => (ring === 5 ? PAINT : SKIN) });
}

function warPaint(): THREE.Mesh[] {
  return [0, 1, 2].flatMap((i) => [
    part(new THREE.PlaneGeometry(0.34 - i * 0.04, 0.045), PAINT, [0.02 * i, 0.78 - i * 0.085, 0.345 - i * 0.03], [0.25, 0, 0.42]),
    part(new THREE.PlaneGeometry(0.36 - i * 0.04, 0.05), PAINT, [-0.02 * i, 0.75 - i * 0.09, -0.135 - i * 0.02], [0.1, 0, -0.42]),
  ]);
}

function limbOf(points: readonly Spot[], widths: readonly number[], color: (ring: number) => string): THREE.Mesh {
  return loft(points.map(([x, y, z], i) => [x, y, z, widths[i]!, widths[i]!]), { rings: points.length - 1, segs: 6, color: (_, __, ring) => color(ring) });
}

function mane(): THREE.Mesh[] {
  const locks: [Spot, Spot, number, number][] = [
    [[0, 1.12, 0.16], [0, 0.9, -0.25], 0.34, 0.09],
    [[0, 1.1, 0.04], [0, 0.75, -0.8], 0.4, 0.1],
    [[0, 0.98, -0.02], [0, 0.2, -1], 0.42, 0.1],
    [[0.1, 1.08, 0.1], [0.65, 0.75, -0.45], 0.34, 0.09],
    [[-0.1, 1.08, 0.1], [-0.65, 0.75, -0.45], 0.34, 0.09],
    [[0.12, 0.98, 0.04], [0.85, 0.15, -0.6], 0.36, 0.09],
    [[-0.12, 0.98, 0.04], [-0.85, 0.15, -0.6], 0.36, 0.09],
  ];
  return locks.map(([at, toward, length, width]) => curvedCone(V(...at), V(...toward), V(0, -0.25, -0.2), length, width, flaming(MANE, TIP), { rings: 2, segs: 4 }));
}

function mask(): THREE.Mesh[] {
  const pieces = [
    part(new THREE.IcosahedronGeometry(0.15, 1), MANE, [0, 1.02, 0.18]),
    part(new THREE.CylinderGeometry(0.15, 0.13, 0.15, 6, 1, true, -1.15, 2.3), BONE, [0, 1.05, 0.215], [0.1, 0, 0]),
    part(new THREE.ConeGeometry(0.1, 0.2, 5), MANE, [0, 0.88, 0.3], [Math.PI - 0.3, 0, 0]),
  ];
  for (const side of [-1, 1]) {
    pieces.push(
      curvedCone(V(side * 0.1, 1.13, 0.26), V(side * 0.75, 0.6, 0.25), V(side * -0.35, 0.75, 0), 0.32, 0.045, BONE, { rings: 3, segs: 4 }),
      part(new THREE.PlaneGeometry(0.095, 0.05), SOCKET, [side * 0.06, 1.05, 0.365], [0, side * 0.35, side * 0.35]),
      part(new THREE.PlaneGeometry(0.06, 0.024), bright(EYE), [side * 0.058, 1.048, 0.375], [0, side * 0.35, side * 0.35]),
      part(new THREE.ConeGeometry(0.02, 0.09, 3, 1, true), EDGE, [side * 0.055, 0.965, 0.36], [-0.1, 0, 0]),
    );
  }
  return pieces;
}

function axe(side: number): THREE.Group {
  const g = new THREE.Group();
  const blade = new THREE.Shape([[0, 0.05], [0.09, 0.07], [0.17, 0.19], [0.235, 0.07], [0.235, -0.07], [0.17, -0.19], [0.09, -0.07], [0, -0.05]].map(([x, y]) => new THREE.Vector2(x, y)));
  g.add(part(new THREE.CylinderGeometry(0.026, 0.032, 0.86, 5), WOOD, [0, 0.2, 0]), part(new THREE.CylinderGeometry(0.045, 0.045, 0.12, 5, 1, true), IRON, [0, 0.48, 0]));
  for (const face of [0, Math.PI]) {
    const steel = part(new THREE.ExtrudeGeometry(blade, { depth: 0.03, bevelEnabled: false }), face === 0 ? STEEL : IRON, [0, 0.48, face === 0 ? -0.015 : 0.015], [0, face, 0]);
    if (face !== 0) steel.scale.setScalar(0.62);
    g.add(steel);
  }
  g.scale.x = side;
  g.position.set(side * HAND[0], HAND[1], HAND[2]);
  g.rotation.set(0.12, side * -0.5, side * -0.2);
  return g;
}

function shackle(side: number): THREE.Mesh[] {
  const links = [0, 1, 2].map((i) => part(new THREE.TorusGeometry(0.052, 0.02, 3, 5), LINK, [side * (0.45 + i * 0.03), 0.45 - i * 0.08, 0.25 - i * 0.012], [0, i % 2 === 0 ? 0.3 : 1.7, 0]));
  return [part(new THREE.CylinderGeometry(0.078, 0.078, 0.08, 6, 1, true), IRON, [side * 0.41, 0.54, 0.26], [0.95, 0, 0]), ...links];
}

function leg(side: number): THREE.Mesh[] {
  const x = side * 0.15;
  const flames = Array.from({ length: 6 }, (_, i) => {
    const turn = (i / 6) * FULL_TURN + 0.3;
    return part(new THREE.ConeGeometry(0.055, 0.15 + (i % 2) * 0.07, 3, 1, true), bright(i % 2 ? SPARK : EMBER), [x + Math.sin(turn) * 0.14, 0.08, 0.05 + Math.cos(turn) * 0.19], [Math.cos(turn) * 0.45, 0, Math.sin(turn) * -0.45]);
  });
  return [
    part(new THREE.CylinderGeometry(0.1, 0.1, 0.32, 6, 1, true), LEATHER, [x, 0.18, 0]),
    part(new THREE.BoxGeometry(0.17, 0.09, 0.27), LEATHER, [x, 0.05, 0.045]),
    part(new THREE.CylinderGeometry(0.11, 0.145, 0.07, 6, 1, true), TUFT, [x, 0.18, 0]),
    ...flames,
  ];
}

function pelt(): THREE.Mesh[] {
  const hem = Array.from({ length: 8 }, (_, i) => {
    const turn = ((i + 0.5) / 8) * FULL_TURN;
    return part(new THREE.ConeGeometry(0.11, 0.15, 3, 1, true), i % 2 ? FUR : TUFT, [Math.sin(turn) * 0.24, 0.345, Math.cos(turn) * 0.21 - 0.02], [Math.PI, turn, 0]);
  });
  return [
    part(new THREE.CylinderGeometry(0.22, 0.28, 0.13, 8, 1, true), FUR, [0, 0.375, -0.02]),
    part(new THREE.CylinderGeometry(0.235, 0.235, 0.075, 8, 1, true), SASH, [0, 0.45, -0.01]),
    part(new THREE.BoxGeometry(0.13, 0.19, 0.03), SASH, [0, 0.37, 0.24], [-0.15, 0, 0]),
    ...hem,
  ];
}

export function berserker(): THREE.Group {
  const g = new THREE.Group();
  g.add(torso(), ...warPaint(), ...mane(), ...mask(), ...pelt());
  for (const side of [-1, 1]) {
    const at = ([x, y, z]: readonly [number, number, number]): Spot => [side * x, y, z];
    g.add(
      limbOf([at(SHOULDER), [side * 0.35, 0.78, 0.11], at(ELBOW)], [0.1, 0.115, 0.075], (ring) => (ring === 0 ? SKIN : PAINT)),
      limbOf([at(ELBOW), [side * 0.42, 0.57, 0.21], at(HAND)], [0.075, 0.085, 0.055], () => SKIN),
      part(new THREE.IcosahedronGeometry(0.075, 0), SKIN, at(HAND)),
      axe(side),
      ...shackle(side),
      ...leg(side),
    );
  }
  return g;
}
