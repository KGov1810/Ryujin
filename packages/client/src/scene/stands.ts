import { SANCTUARY } from '@ryujin/sim';
import type { Hex, ThreatId } from '@ryujin/sim';
import * as THREE from 'three';
import { pagodaBoxes } from './pagoda.ts';
import type { PagodaPart } from './pagoda.ts';
import { hexToWorld } from './units.ts';

export type TowerId = ThreatId | 'den';
export type PartName = `${ThreatId}-${'foot' | 'storey' | 'crown'}` | 'den' | 'fire' | 'torch' | 'banner' | PagodaPart;
export type Rises = ReadonlyMap<PartName, number>;

export interface Stand {
  hex: Hex;
  tower: TowerId;
  floors: number;
  glow: string | null;
  isWon: boolean;
  hasRule: boolean;
}

export interface Touched {
  hex: Hex;
  distance: number;
}

export interface Piece {
  part: PartName;
  matrix: THREE.Matrix4;
  glow: string | null;
}

export const SIZE = { tower: 0.68, sanctuary: 0.8 };
const LAST_OF_FLOOR = [4, 11, 24, 44];
const NARROWING = 0.86;
const SQUEEZE = [1, 1, 0.87, 0.76, 0.7];
const LEAN = 0.16;
const SET_BACK = 0.05;
const BANNER = { x: -0.45, z: 0.29 };
const TORCH = { x: 0.22, z: 0.45 };
const HALF = { tower: 0.5, den: 0.55 };
const GATE = new THREE.Box3(new THREE.Vector3(-0.66, 0, -0.37), new THREE.Vector3(0.66, 1.17, -0.15));
const DRAGONS = new THREE.Box3(new THREE.Vector3(-0.93, 0, -0.1), new THREE.Vector3(0.93, 0.95, 0.76));
const SANCTUARY_BOXES = [GATE, DRAGONS].map(({ min, max }) => new THREE.Box3(min.multiplyScalar(SIZE.sanctuary), max.multiplyScalar(SIZE.sanctuary)));

export function floorsOf(difficulty: number): number {
  return 1 + LAST_OF_FLOOR.filter((last) => difficulty > last).length;
}

const riseOf = (rises: Rises, part: PartName): number => rises.get(part) ?? 0;

interface Level {
  part: PartName;
  at: number;
  width: number;
  height: number;
}

function levelsOf({ tower, floors }: Stand, rises: Rises): { levels: Level[]; top: number } {
  if (tower === 'den') return { levels: [{ part: 'den', at: 0, width: 1, height: 1 }], top: riseOf(rises, 'den') };
  const levels: Level[] = [{ part: `${tower}-foot`, at: 0, width: 1, height: 1 }];
  let at = riseOf(rises, `${tower}-foot`);
  const height = SQUEEZE[floors - 1]!;
  for (let floor = 0; floor < floors - 1; floor++) {
    levels.push({ part: `${tower}-storey`, at, width: NARROWING ** floor, height });
    at += riseOf(rises, `${tower}-storey`) * height;
  }
  const width = NARROWING ** (floors - 1);
  levels.push({ part: `${tower}-crown`, at, width, height: width });
  return { levels, top: at + riseOf(rises, `${tower}-crown`) * width };
}

export const heightOf = (stand: Stand, rises: Rises): number => levelsOf(stand, rises).top * SIZE.tower;

const footOf = (hex: Hex): THREE.Vector3 => hexToWorld(hex).add(new THREE.Vector3(0, 0, -SET_BACK));

export function topOf(stand: Stand, rises: Rises): THREE.Vector3 {
  const height = heightOf(stand, rises);
  return footOf(stand.hex).add(new THREE.Vector3(0, height, -LEAN * height));
}

export function piecesOf(stand: Stand, rises: Rises): Piece[] {
  const { levels, top } = levelsOf(stand, rises);
  const { glow } = stand;
  const leaning = new THREE.Matrix4().makeTranslation(footOf(stand.hex)).multiply(new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, 0, 0, 0, -LEAN, 1, 0, 0, 0, 0, 1)).scale(new THREE.Vector3(SIZE.tower, SIZE.tower, SIZE.tower));
  const place = (part: PartName, x: number, y: number, z: number, width = 1, height = 1): Piece => ({
    part,
    glow,
    matrix: leaning.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)).scale(new THREE.Vector3(width, height, width)),
  });
  const pieces = levels.map(({ part, at, width, height }) => place(part, 0, at, 0, width, height));
  if (stand.isWon) pieces.push(place('fire', 0, top, 0), place('banner', BANNER.x, 0, BANNER.z));
  else if (stand.hasRule) pieces.push(place('torch', -TORCH.x, 0, TORCH.z), place('torch', TORCH.x, 0, TORCH.z));
  return pieces;
}

function nearest(ray: THREE.Ray, boxes: readonly THREE.Box3[]): number | null {
  const met = new THREE.Vector3();
  const distances = boxes.flatMap((box) => (ray.intersectBox(box, met) ? [met.distanceTo(ray.origin) / ray.direction.length()] : []));
  return distances.length > 0 ? Math.min(...distances) : null;
}

export function towerAt(ray: THREE.Ray, stands: readonly Stand[], rises: Rises): Touched | null {
  const upright = (point: THREE.Vector3): THREE.Vector3 => point.setZ(point.z + LEAN * point.y);
  const straight = new THREE.Ray(upright(ray.origin.clone()), upright(ray.direction.clone()));
  let touched: Touched | null = null;
  for (const stand of stands) {
    const foot = footOf(stand.hex);
    const { levels, top } = levelsOf(stand, rises);
    const boxes = levels.map(({ at, width }, i) => {
      const half = (stand.tower === 'den' ? HALF.den : HALF.tower) * width;
      const box = new THREE.Box3(new THREE.Vector3(-half, at, -half), new THREE.Vector3(half, levels[i + 1]?.at ?? top, half));
      return new THREE.Box3(box.min.multiplyScalar(SIZE.tower).add(foot), box.max.multiplyScalar(SIZE.tower).add(foot));
    });
    const distance = nearest(straight, boxes);
    if (distance !== null && (!touched || distance < touched.distance)) touched = { hex: stand.hex, distance };
  }
  return touched;
}

export function sanctuaryAt(ray: THREE.Ray): Touched | null {
  const distance = nearest(ray, [...SANCTUARY_BOXES, ...pagodaBoxes]);
  return distance === null ? null : { hex: SANCTUARY, distance };
}
