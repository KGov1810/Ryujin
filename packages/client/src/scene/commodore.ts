import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V } from '../models/parts.ts';
import { plain, sheet } from './balloon.ts';
import { painted, shaded, strut } from './glider.ts';

type Spot = readonly [number, number, number];

export const PROPELLERS: readonly Spot[] = [[-1, 0.6, 0.5], [1, 0.6, 0.5]];
export const BLADE = 0.4;

const NAVY = '#2a479b';
const ROYAL = '#4470cf';
const GOLD = '#ffc545';
const BRASS = '#c98f34';
const IRON = '#2b2f3e';
const CREAM = '#f6ead0';
const CRIMSON = '#c22a35';
const SKIN = '#e6b08a';
const OAK = '#b47e48';
const LIGHT = 1.7;

const { smoothstep, lerp } = THREE.MathUtils;

const STERN = -1.15;
const LENGTH = 2.5;
const beam = (u: number): number => (u < 0.55 ? lerp(0.34, 0.43, u / 0.55) : 0.43 * Math.sqrt(Math.max(0, 1 - ((u - 0.55) / 0.45) ** 2.4)) + 0.01);
const rail = (u: number): number => 0.72 + 0.2 * smoothstep(u, 0.6, 1) + 0.16 * smoothstep(1 - u, 0.75, 1);
const keel = (u: number): number => 0.12 + 0.5 * smoothstep(u, 0.62, 1.05) + 0.12 * smoothstep(1 - u, 0.8, 1);
const hullAt = (side: number, z: number): THREE.Vector3 => {
  const u = (z - STERN) / LENGTH;
  return V(side * beam(u), rail(u), z);
};

function hull(): THREE.BufferGeometry[] {
  const shell = (u: number, v: number): THREE.Vector3 => {
    const angle = (v - 0.5) * Math.PI;
    return V(Math.sin(angle) * beam(u), rail(u) - (rail(u) - keel(u)) * Math.cos(angle) ** 0.7, STERN + u * LENGTH);
  };
  const strakes = (_: number, v: number): string => {
    const up = Math.abs(v - 0.5) * 2;
    return up > 0.86 ? GOLD : up > 0.56 ? NAVY : up > 0.42 ? GOLD : '#7a4a2c';
  };
  const planks = (u: number, v: number): THREE.Vector3 => V((v * 2 - 1) * beam(u) * 0.96, rail(u) - 0.06, STERN + u * LENGTH);
  const bays = [-0.9, -0.45, 0, 0.45, 0.8, 1.08];
  return [
    sheet(12, 14, shell, strakes),
    sheet(9, 6, planks, (_, v) => (Math.floor(v * 6) % 2 ? OAK : '#c99457')),
    ...[-1, 1].flatMap((side) =>
      bays.flatMap((z, i) => {
        const [foot, next] = [hullAt(side, z), bays[i + 1]];
        const head = foot.clone().setY(foot.y + 0.15);
        const post = strut(foot, head, 0.018, GOLD);
        if (next === undefined) return [post];
        const after = hullAt(side, next);
        return [post, strut(head, after.setY(after.y + 0.15), 0.016, GOLD)];
      }),
    ),
    plain(new THREE.ConeGeometry(0.085, 0.52, 7).rotateX(Math.PI / 2 - 0.35).translate(0, 0.98, 1.5), GOLD),
    plain(new THREE.SphereGeometry(0.11, 8, 6).translate(0, 0.88, 1.29), BRASS),
    plain(new THREE.BoxGeometry(0.58, 0.3, 0.4).translate(0, 1, -0.9), ROYAL),
    plain(new THREE.BoxGeometry(0.6, 0.12, 0.26).translate(0, 1.02, -0.9), new THREE.Color('#ffce6a').multiplyScalar(LIGHT)),
  ];
}

const BAG = { x: 0.7, y: 0.6, z: 1.2, high: 1.9, back: -0.74 };

function envelope(): THREE.BufferGeometry[] {
  const place = (u: number, v: number): THREE.Vector3 => {
    const along = Math.cos(u * Math.PI);
    const girth = Math.sin(u * Math.PI) ** 0.8;
    const angle = v * Math.PI * 2;
    return V(Math.sin(angle) * girth * BAG.x, BAG.high + Math.cos(angle) * girth * BAG.y, BAG.back + along * BAG.z);
  };
  const tone = (u: number, v: number): string => {
    if (u < 0.14 || u > 0.92 || (u > 0.28 && u < 0.36) || (u > 0.64 && u < 0.72)) return GOLD;
    return Math.floor(v * 12 + 0.5) % 2 ? NAVY : ROYAL;
  };
  const crest = (radius: number, sides: number, lift: number, color: string): THREE.BufferGeometry =>
    plain(new THREE.CylinderGeometry(radius, radius, 0.05, sides).rotateY(Math.PI / sides).translate(0, lift, 0).rotateX(0.62).translate(0, BAG.high + 0.4, BAG.back + 0.92), color);
  return [
    sheet(14, 24, place, tone),
    crest(0.24, 14, 0.03, GOLD),
    crest(0.19, 14, 0.05, CRIMSON),
    crest(0.13, 3, 0.07, CREAM),
    sheet(3, 2, (u, v) => V(0, lerp(2.3, 2.45 + 0.45 * u, 1 - v), lerp(-0.95, -2.05, u)), (_, v) => (v < 0.5 ? GOLD : ROYAL)),
    ...[-1, 1].map((side) => sheet(3, 2, (u, v) => V(side * lerp(0.4, 0.55 + 0.6 * u, 1 - v), 1.85 + 0.1 * u, lerp(-1.2, -2.05, u)), (_, v) => (v < 0.5 ? GOLD : ROYAL))),
    ...[-1, 1].flatMap((side) => [-0.85, -0.35, 0.2].map((z) => strut(hullAt(side, z), V(side * 0.5, 1.6, z - 0.12), 0.014, '#d8c49a'))),
  ];
}

function sail(side: number): THREE.BufferGeometry[] {
  const place = (u: number, v: number): THREE.Vector3 => {
    const scallop = Math.abs(Math.sin(u * Math.PI * 3));
    const [front, back] = [0.42 - 0.62 * u ** 1.4, -0.66 - 0.1 * u + 0.16 * scallop];
    return V(side * (0.4 + 1.08 * u), 1.22 + 0.34 * u ** 0.8 + 0.12 * scallop * Math.sin(v * Math.PI), lerp(front, back, v));
  };
  const tone = (u: number, v: number): THREE.Color => new THREE.Color(v < 0.2 ? GOLD : u > 0.68 ? ROYAL : u > 0.32 && u < 0.36 ? GOLD : CREAM).multiplyScalar(1.05 - v * 0.25);
  return [sheet(9, 4, place, tone), ...[1 / 3, 2 / 3, 1].map((u) => strut(place(u, 0).add(V(0, 0.02, 0)), place(u, 1).add(V(0, 0.02, 0)), 0.02, BRASS)), strut(V(side * 0.36, 0.86, 0.3), place(0.66, 0), 0.022, BRASS)];
}

function propeller([x, y, z]: Spot): THREE.BufferGeometry[] {
  const side = Math.sign(x);
  const blade = (i: number): THREE.BufferGeometry => {
    const shape = new THREE.BoxGeometry(0.11, BLADE - 0.07, 0.02).rotateY(0.5).translate(0, BLADE / 2, 0).rotateZ((i / 3) * Math.PI * 2);
    return painted(shape, ({ x: px, y: py }) => new THREE.Color(Math.hypot(px, py) > 0.27 ? GOLD : CREAM)).translate(x, y, z);
  };
  return [
    ...[0, 1, 2].map(blade),
    plain(new THREE.SphereGeometry(0.05, 7, 5).translate(x, y, z), GOLD),
    painted(new THREE.CylinderGeometry(0.1, 0.07, 0.34, 9).rotateX(Math.PI / 2).translate(x, y, z - 0.24), shaded(NAVY, y - 0.12, y + 0.05)),
    plain(new THREE.TorusGeometry(BLADE + 0.05, 0.024, 4, 16).translate(x, y, z), BRASS),
    strut(V(side * 0.38, 0.56, 0.18), V(x, y, z - 0.28), 0.045, BRASS),
    strut(V(x, y, z - 0.1), V(x, y + BLADE + 0.05, z), 0.016, BRASS),
    strut(V(x, y, z - 0.1), V(x, y - BLADE - 0.05, z), 0.016, BRASS),
  ];
}

function cannon(from: THREE.Vector3, to: THREE.Vector3): THREE.BufferGeometry[] {
  const at = (share: number): THREE.Vector3 => from.clone().lerp(to, share);
  return [strut(from, to, 0.055, IRON), strut(at(0.88), at(1.06), 0.075, GOLD), strut(at(0.3), at(0.42), 0.068, BRASS)];
}

const HELM = { high: 0.79, ahead: 0.88, size: 1.3 };

function captain(): THREE.BufferGeometry[] {
  const at = (shape: THREE.BufferGeometry, x: number, up: number, ahead = 0): THREE.BufferGeometry => shape.translate(x, up, ahead);
  const coat = '#3a66cc';
  return [
    ...[-0.075, 0.075].flatMap((x) => [plain(at(new THREE.CylinderGeometry(0.055, 0.065, 0.16, 6), x, 0.08, 0.02), '#23253a'), plain(at(new THREE.CylinderGeometry(0.065, 0.055, 0.14, 6, 1, true), x, 0.22), CREAM)]),
    painted(at(new THREE.CylinderGeometry(0.15, 0.21, 0.36, 10, 1, true), 0, 0.43), ({ y }) => new THREE.Color(y < 0.27 ? GOLD : coat)),
    plain(at(new THREE.BoxGeometry(0.11, 0.24, 0.05), 0, 0.48, 0.15), CREAM),
    plain(at(new THREE.TorusGeometry(0.18, 0.032, 4, 11).rotateX(Math.PI / 2), 0, 0.36), CRIMSON),
    ...[-1, 1].map((side) => plain(at(new THREE.SphereGeometry(0.078, 7, 4).scale(1.15, 0.7, 1), side * 0.18, 0.61), GOLD)),
    plain(at(new THREE.SphereGeometry(0.14, 9, 7), 0, 0.76, 0.03), SKIN),
    plain(at(new THREE.SphereGeometry(0.1, 7, 4).scale(1.2, 0.55, 0.8), 0, 0.69, 0.11), '#f4f1ea'),
    ...[-0.055, 0.055].map((x) => plain(at(new THREE.SphereGeometry(0.022, 5, 4), x, 0.785, 0.16), '#23253a')),
    painted(at(new THREE.SphereGeometry(0.26, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.12, 0.62, 0.5), 0, 0.88, -0.05), ({ y }) => new THREE.Color(y < 0.9 ? GOLD : '#27408f')),
    plain(at(new THREE.SphereGeometry(0.045, 6, 4), 0, 0.96, 0.07), CRIMSON),
    plain(at(new THREE.ConeGeometry(0.07, 0.34, 6).rotateX(-0.5), 0.1, 1.11, -0.11), '#ffffff'),
    strut(V(0.17, 0.58, 0), V(0.33, 0.66, 0.16), 0.052, coat),
    plain(at(new THREE.SphereGeometry(0.055, 6, 4), 0.34, 0.67, 0.17), CREAM),
    strut(V(0.34, 0.67, 0.17), V(0.5, 1.02, 0.42), 0.02, '#fff6d8'),
    strut(V(-0.17, 0.58, 0), V(-0.31, 0.44, 0.03), 0.052, coat),
    strut(V(-0.31, 0.44, 0.03), V(-0.18, 0.36, 0.12), 0.046, coat),
    sheet(4, 3, (u, v) => V((u - 0.5) * (0.36 + 0.34 * v), 0.62 - 0.54 * v, -0.12 - 0.24 * v - 0.05 * Math.sin(u * Math.PI * 3) * v), (_, v) => (v > 0.75 ? GOLD : CRIMSON)),
  ].map((shape) => shape.scale(HELM.size, HELM.size, HELM.size).translate(0, HELM.high, HELM.ahead));
}

export function commodore(): THREE.BufferGeometry {
  return mergeGeometries([
    ...hull(),
    ...envelope(),
    ...sail(-1),
    ...sail(1),
    ...PROPELLERS.flatMap(propeller),
    ...[-1, 1].flatMap((side) => [...[-0.6, -0.2].flatMap((z) => cannon(V(side * 0.3, 0.58, z), V(side * 0.68, 0.6, z + 0.12))), ...cannon(V(side * 0.24, 0.84, 0.78), V(side * 0.3, 0.88, 1.26))]),
    ...captain(),
  ]);
}
