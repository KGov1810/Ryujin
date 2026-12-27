import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V } from '../models/parts.ts';
import { plain, sheet } from './balloon.ts';
import { painted, shaded, strut } from './glider.ts';

type Spot = readonly [number, number, number];
type Ring = readonly [y: number, z: number, radius: number];
type Outline = readonly (readonly [y: number, z: number])[];

export const PROPELLERS: readonly Spot[] = [[-1.026, 0.648, 0], [1.026, 0.648, 0]];
export const BLADE = 0.414;

const SCALE = 0.9;
const INDIGO = '#2a3796';
const NIGHT = '#232a5e';
const JADE = '#1f8e7d';
const CINNABAR = '#c93a26';
const CRIMSON = '#c93430';
const GOLD = '#f0b84a';
const BRASS = '#c98f34';
const OCHRE = '#c8964a';
const OAK = '#a8744a';
const IVORY = '#f6e6bd';
const SILK = '#e8e2d2';
const bright = (tone: string): THREE.Color => new THREE.Color(tone).multiplyScalar(1.7);

const { smoothstep, lerp } = THREE.MathUtils;

const STERN = -1.75;
const LENGTH = 3.3;
const beam = (u: number): number => (u < 0.5 ? lerp(0.52, 0.64, u / 0.5) : 0.64 * Math.sqrt(Math.max(0, 1 - ((u - 0.5) / 0.5) ** 2.6)) + 0.03);
const rail = (u: number): number => 0.78 + 0.26 * smoothstep(u, 0.7, 1) + 0.46 * smoothstep(1 - u, 0.66, 1);
const keel = (u: number): number => 0.1 + 0.66 * smoothstep(u, 0.6, 1.05) + 0.3 * smoothstep(1 - u, 0.75, 1);

function hull(): THREE.BufferGeometry[] {
  const shell = (u: number, v: number): THREE.Vector3 => {
    const angle = (v - 0.5) * Math.PI;
    return V(Math.sin(angle) * beam(u), rail(u) - (rail(u) - keel(u)) * Math.max(0, Math.cos(angle)) ** 0.7, STERN + u * LENGTH);
  };
  const strakes = (_: number, v: number): string => {
    const up = Math.abs(v - 0.5) * 2;
    return up > 0.875 || (up > 0.375 && up < 0.5) ? GOLD : up > 0.5 ? INDIGO : JADE;
  };
  const handrail = [-1.7, -1.1, -0.4, 0.4, 0.95, 1.3];
  const above = (side: number, z: number): THREE.Vector3 => V(side * beam((z - STERN) / LENGTH), rail((z - STERN) / LENGTH) + 0.17, z);
  return [
    sheet(9, 16, shell, strakes),
    sheet(8, 1, (u, v) => V(0, rail(0), STERN).lerp(shell(0, u), v), () => INDIGO),
    sheet(7, 2, (u, v) => V((v * 2 - 1) * beam(u) * 0.97, rail(u) - 0.05, STERN + u * LENGTH), () => OAK),
    ...[-1, 1].flatMap((side) => handrail.slice(1).map((z, i) => strut(above(side, handrail[i]!), above(side, z), 0.03, CINNABAR))),
  ];
}

function limb(rings: readonly Ring[], sides: number, steps: number, tone: string, belly: string): THREE.BufferGeometry {
  const spine = new THREE.CatmullRomCurve3(rings.map(([y, z]) => V(0, y, z)));
  const radiusAt = (u: number): number => {
    const i = Math.min(Math.floor(u * (rings.length - 1)), rings.length - 2);
    return lerp(rings[i]![2], rings[i + 1]![2], u * (rings.length - 1) - i);
  };
  const place = (u: number, v: number): THREE.Vector3 => {
    const out = spine.getTangent(u).cross(V(1, 0, 0));
    const angle = v * Math.PI * 2;
    return spine.getPoint(u).add(V(Math.sin(angle) * radiusAt(u), 0, 0)).addScaledVector(out, Math.cos(angle) * radiusAt(u) * 1.2);
  };
  return sheet(steps, sides, place, (_, v) => (Math.abs(v - 0.5) < 0.13 ? belly : tone));
}

function panel(outline: Outline, tone: string): THREE.BufferGeometry {
  const shape = new THREE.Shape(outline.map(([y, z]) => new THREE.Vector2(z, y)));
  return plain(new THREE.ExtrudeGeometry(shape, { depth: 0.09, bevelEnabled: false }).translate(0, 0, -0.045).rotateY(-Math.PI / 2), tone);
}

function dragon(): THREE.BufferGeometry[] {
  const ball = (x: number, y: number, z: number, [wide, tall, deep]: Spot, tone: string | THREE.Color): THREE.BufferGeometry => plain(new THREE.SphereGeometry(1, 6, 4).scale(wide, tall, deep).translate(x, y, z), tone);
  const horn = (points: readonly THREE.Vector3[]): THREE.BufferGeometry[] => points.slice(1).map((to, i) => strut(points[i]!, to, 0.055 - i * 0.012, GOLD));
  return [
    limb([[0.56, 0.8, 0.16], [0.8, 1.32, 0.2], [1.03, 1.64, 0.215], [1.24, 1.77, 0.195], [1.4, 1.76, 0.185], [1.55, 1.9, 0.17]], 8, 8, JADE, OCHRE),
    limb([[0.5, -1.35, 0.2], [0.85, -1.74, 0.19], [1.3, -1.92, 0.15], [1.75, -1.96, 0.115], [2.1, -1.84, 0.08]], 6, 5, JADE, OCHRE),
    painted(new THREE.SphereGeometry(1, 9, 7).scale(0.23, 0.24, 0.29).translate(0, 1.58, 1.98), shaded(JADE, 1.35, 1.65)),
    painted(new THREE.CylinderGeometry(0.13, 0.19, 0.56, 7).rotateX(Math.PI / 2).translate(0, 1.55, 2.34), shaded(JADE, 1.4, 1.6)),
    ball(0, 1.63, 2.6, [0.13, 0.09, 0.12], JADE),
    ball(0, 1.47, 2.42, [0.16, 0.035, 0.25], GOLD),
    ...[-1, 1].map((side) => ball(side * 0.07, 1.69, 2.66, [0.045, 0.04, 0.045], GOLD)),
    ball(0, 1.26, 2.24, [0.11, 0.08, 0.27], OCHRE),
    ball(0, 1.4, 2.48, [0.1, 0.1, 0.1], bright('#7fd0ff')),
    panel([[1.86, 1.78], [2.06, 1.18], [1.65, 1.38], [1.78, 1.04], [1.44, 1.35], [1.46, 1.04], [1.18, 1.36], [1.18, 1.08], [0.98, 1.42], [1.3, 1.7]], CINNABAR),
    panel([[1.2, 2.38], [1.08, 2.48], [0.96, 2.36], [1.02, 2.18], [0.88, 2.1], [1.08, 2.02], [1.26, 2.04]], CINNABAR),
    panel([[2.02, -1.74], [2.4, -1.62], [2.86, -1.78], [2.42, -1.93], [2.64, -2.22], [2.2, -2.04], [2.3, -2.4], [1.98, -1.98]], CINNABAR),
    ...[-1, 1].flatMap((side) => [
      ball(side * 0.16, 1.66, 2.2, [0.07, 0.06, 0.07], bright('#8fdcff')),
      ...[2.58, 2.36].map((z) => plain(new THREE.ConeGeometry(0.036, 0.17, 4).rotateX(Math.PI).translate(side * 0.1, 1.38, z), IVORY)),
      ...horn([V(side * 0.09, 1.74, 2), V(side * 0.22, 1.9, 1.84), V(side * 0.41, 1.97, 1.63), V(side * 0.5, 2.15, 1.49), V(side * 0.45, 2.29, 1.51)]),
      strut(V(side * 0.22, 1.9, 1.84), V(side * 0.26, 2.13, 1.89), 0.03, GOLD),
      sheet(2, 1, (u, v) => V(side * (0.18 + 0.2 * u), lerp(1.78, 1.36, v) + 0.12 * u, 1.96 - 0.56 * u), () => CINNABAR),
    ]),
  ];
}

function rigging(): THREE.BufferGeometry[] {
  const drum = (i: number): THREE.BufferGeometry[] => {
    const turn = (i - 3) * 0.66;
    const hung = (shape: THREE.BufferGeometry, z: number): THREE.BufferGeometry => shape.translate(Math.sin(turn) * 0.98, 1.74 + Math.cos(turn) * 0.98, z - 0.3);
    return [
      plain(hung(new THREE.CylinderGeometry(0.21, 0.185, 0.21, 8, 1, true).rotateX(Math.PI / 2), -0.015), CRIMSON),
      plain(hung(new THREE.CylinderGeometry(0.18, 0.215, 0.03, 8, 1, true).rotateX(Math.PI / 2), 0.1), GOLD),
      plain(hung(new THREE.CircleGeometry(0.185, 8), 0.112), IVORY),
      plain(hung(new THREE.CircleGeometry(0.185, 8).rotateY(Math.PI), -0.118), CRIMSON),
    ];
  };
  const sail = (u: number, v: number): THREE.Vector3 => {
    const up = 1 - v;
    const span = 0.74 * (0.74 + 0.4 * Math.sin(Math.min(1, up * 1.15) * Math.PI * 0.62));
    return V((u * 2 - 1) * span, 1.36 + 1.35 * up + 0.12 * (1 - (2 * u - 1) ** 2) * up, -1.07 + 0.15 * Math.sin(u * Math.PI));
  };
  return [
    ...[0, 1, 2, 3, 4, 5, 6].flatMap(drum),
    plain(new THREE.TorusGeometry(0.98, 0.035, 3, 14).translate(0, 1.74, -0.3), GOLD),
    strut(V(0, 0.75, -1.16), V(0, 2.92, -1.2), 0.045, OAK),
    plain(new THREE.SphereGeometry(0.08, 6, 4).translate(0, 2.91, -1.2), GOLD),
    sheet(4, 3, sail, () => INDIGO),
    ...[0, 0.2, 0.4, 0.6, 0.8, 1].flatMap((v) => [0, 0.25, 0.5, 0.75].map((u) => strut(sail(u, v).add(V(0, 0, 0.02)), sail(u + 0.25, v).add(V(0, 0, 0.02)), 0.024, v % 1 ? GOLD : CINNABAR))),
    ...[-1, 1].flatMap((side) => [
      strut(V(side * 0.52, 1.1, -1.5), V(side * 0.65, 2.3, -1.5), 0.03, BRASS),
      plain(new THREE.SphereGeometry(0.11, 6, 4).translate(side * 0.65, 2.38, -1.5), bright('#7fd0ff')),
    ]),
  ];
}

function general(): THREE.BufferGeometry[] {
  const at = (shape: THREE.BufferGeometry, x: number, y: number, z = 0): THREE.BufferGeometry => shape.translate(x, y, z);
  return [
    painted(at(new THREE.CylinderGeometry(0.2, 0.42, 0.44, 10, 1, true), 0, 0.22), shaded(SILK, 0, 0.3)),
    ...[-1.2, -0.4, 0.4, 1.2].map((turn) => plain(at(new THREE.BoxGeometry(0.2, 0.36, 0.04).rotateX(-0.42), 0, 0.29, 0.33).rotateY(turn), NIGHT)),
    painted(at(new THREE.CylinderGeometry(0.25, 0.21, 0.42, 9), 0, 0.63), shaded(NIGHT, 0.4, 0.75)),
    plain(at(new THREE.CylinderGeometry(0.25, 0.24, 0.1, 9, 1, true), 0, 0.46), CRIMSON),
    ...[-1, 1].flatMap((side) => [
      sheet(2, 1, (u, v) => V(side * lerp(0.2, 0.52, u), 0.89 - 0.39 * u ** 1.6, lerp(-0.18, 0.18, v)), () => NIGHT),
      strut(V(side * 0.14, 1.21, 0.2), V(side * 0.21, 1.4, 0.21), 0.05, GOLD),
      plain(at(new THREE.ConeGeometry(0.055, 0.4, 4).rotateZ(side * -0.62), side * 0.29, 1.55, 0.21), GOLD),
      plain(at(new THREE.BoxGeometry(0.08, 0.03, 0.02).rotateZ(side * 0.4), side * 0.075, 1.035, 0.2), bright('#ffe05a')),
      strut(V(side * 0.01, 0.95, 0.23), V(side * 0.2, 0.95, 0.19), 0.03, '#ffffff'),
    ]),
    strut(V(0.26, 0.76, 0.02), V(0.45, 0.72, 0.17), 0.085, SILK),
    strut(V(0.45, 0.72, 0.17), V(0.48, 0.93, 0.3), 0.08, GOLD),
    strut(V(-0.26, 0.76, 0.02), V(-0.46, 0.58, 0.12), 0.085, SILK),
    strut(V(-0.46, 0.58, 0.12), V(-0.34, 0.5, 0.32), 0.08, GOLD),
    strut(V(0.47, 0.84, 0.27), V(0.5, 1.1, 0.36), 0.03, CRIMSON),
    plain(at(new THREE.BoxGeometry(0.06, 0.86, 0.03).rotateX(-0.04), 0.51, 1.53, 0.36), bright('#7cc4ff')),
    painted(at(new THREE.SphereGeometry(0.18, 9, 7), 0, 0.98, 0.04), shaded(CRIMSON, 0.8, 1)),
    plain(at(new THREE.ConeGeometry(0.055, 0.3, 4).rotateX(Math.PI), 0, 0.72, 0.26), '#ffffff'),
    painted(at(new THREE.CylinderGeometry(0.03, 0.225, 0.26, 10), 0, 1.2, -0.01), shaded(NIGHT, 1, 1.25)),
    plain(at(new THREE.CylinderGeometry(0.21, 0.4, 0.27, 7, 1, true, 1.05, Math.PI * 2 - 2.1), 0, 0.965, -0.03), NIGHT),
    plain(at(new THREE.CylinderGeometry(0.21, 0.33, 0.02, 5, 1, true, -1.05, 2.1), 0, 1.13), GOLD),
    sheet(5, 2, (u, v) => V((u - 0.5) * (0.42 + 0.5 * v), 0.84 - 0.8 * v, -0.2 - 0.26 * v - 0.06 * Math.sin(u * Math.PI * 3) * v), () => CRIMSON),
  ].map((shape) => shape.scale(1.14, 1.14, 1.14).translate(0, 0.75, 0.36));
}

function propeller([x, y, z]: Spot): THREE.BufferGeometry[] {
  const side = Math.sign(x);
  const blade = (i: number): THREE.BufferGeometry => {
    const shape = new THREE.BoxGeometry(0.11, BLADE - 0.07, 0.02).rotateY(0.5).translate(0, BLADE / 2, 0).rotateZ((i / 4) * Math.PI * 2 + 0.4);
    return painted(shape, ({ x: px, y: py }) => new THREE.Color(Math.hypot(px, py) > 0.27 ? CINNABAR : '#e4ecfa')).translate(x, y, z);
  };
  return [
    ...[0, 1, 2, 3].map(blade),
    plain(new THREE.SphereGeometry(0.05, 7, 5).translate(x, y, z), GOLD),
    painted(new THREE.CylinderGeometry(0.11, 0.07, 0.34, 9).rotateX(Math.PI / 2).translate(x, y, z - 0.24), shaded(INDIGO, y - 0.12, y + 0.05)),
    plain(new THREE.TorusGeometry(BLADE + 0.05, 0.028, 3, 16).translate(x, y, z), GOLD),
    strut(V(side * 0.45, 0.56, -0.3), V(x, y, z - 0.24), 0.05, BRASS),
    strut(V(side * 0.52, 0.81, -0.18), V(x, y + BLADE + 0.05, z - 0.02), 0.022, BRASS),
  ];
}

export function commodore(): THREE.BufferGeometry {
  const ship = [...hull(), ...dragon(), ...rigging(), ...general()].map((shape) => shape.scale(SCALE, SCALE, SCALE));
  return mergeGeometries([...ship, ...PROPELLERS.flatMap(propeller)]);
}
