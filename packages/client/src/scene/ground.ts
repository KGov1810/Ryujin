import { fromOffset, hexKey, isHighland } from '@ryujin/sim';
import type { Hex, Level } from '@ryujin/sim';
import * as THREE from 'three';
import { hexToWorld, worldToHex } from './units.ts';

export const PATH_LEVEL = -0.12;
export const HIGHLAND_RISE = 0.34;
const PATH_FLAT = 0.52;
const PATH_BANK = 0.74;
const PLAZA_RADIUS = 0.5;
const MESA = { top: 0.72, foot: 0.94 };
const HILLS = { from: 1.2, to: 6, height: 0.55 };
export const FAR = 2;

export interface Land {
  height(x: number, z: number): number;
  floor(x: number, z: number): number;
  highlands: readonly THREE.Vector3[];
  pathDistance(x: number, z: number): number;
  isInside(x: number, z: number): boolean;
  edge(x: number, z: number): number;
}

type Point = [number, number];

export const smooth = (from: number, to: number, value: number): number => THREE.MathUtils.smoothstep(value, from, to);
export const approach = (value: number, target: number, step: number): number => (value < target ? Math.min(target, value + step) : Math.max(target, value - step));

function grain(i: number, j: number): number {
  const h = Math.imul(Math.imul(i, 374761393) ^ Math.imul(j, 668265263), 1274126177);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

export function noise(x: number, z: number): number {
  const i = Math.floor(x);
  const j = Math.floor(z);
  const u = smooth(0, 1, x - i);
  const v = smooth(0, 1, z - j);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(grain(i, j), grain(i + 1, j), u), THREE.MathUtils.lerp(grain(i, j + 1), grain(i + 1, j + 1), u), v);
}

export function distanceToLine(x: number, z: number, line: readonly Point[]): number {
  let nearest = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1]!;
    const dx = line[i]![0] - ax;
    const dz = line[i]![1] - az;
    const along = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const rx = x - ax - dx * along;
    const rz = z - az - dz * along;
    nearest = Math.min(nearest, rx * rx + rz * rz);
  }
  return Math.sqrt(nearest);
}

export const plazaOf = (level: Level): THREE.Vector3 => hexToWorld(level.path[level.path.length - 1]!).add(new THREE.Vector3(0, 0, 0.5));

function linesOf(level: Level): Point[][] {
  return [level.path, ...(level.detour ? [level.detour] : [])].map((route) => {
    const { x, z } = hexToWorld(route[0]!);
    const bend = x > 5 ? -1 : 1;
    const outside: Point[] = [[x + bend * 1.6, z - 15], [x + bend * 1.1, z - 9], [x + bend * 0.35, z - 5], [x, z - 2]];
    return [...outside, ...route.map((hex): Point => [hexToWorld(hex).x, hexToWorld(hex).z])];
  });
}

export function createGround(level: Level, relief = HILLS.height): Land {
  const lines = linesOf(level);
  const plaza = plazaOf(level);
  const highlands = (level.highlands ?? []).map((hex) => hexToWorld(hex));
  const cells = new Set<string>();
  for (let row = 0; row < level.rows; row++) for (let column = 0; column < level.columns; column++) cells.add(hexKey(fromOffset(column, row)));
  const corner = hexToWorld(fromOffset(level.columns - 1, 1));
  const center = { x: corner.x / 2, z: ((level.rows - 1) * 1.5) / 2 };
  const half = { x: center.x + 0.866, z: center.z + 1 };

  const pathDistance = (x: number, z: number): number => Math.min(...lines.map((line) => distanceToLine(x, z, line)), Math.max(0, Math.hypot(x - plaza.x, z - plaza.z) - PLAZA_RADIUS));
  const edge = (x: number, z: number): number => {
    const dx = Math.abs(x - center.x) - half.x;
    const dz = Math.abs(z - center.z) - half.z;
    return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0);
  };
  const sink = (x: number, z: number, rise: number): number => THREE.MathUtils.lerp(PATH_LEVEL, rise, smooth(PATH_FLAT, PATH_BANK, pathDistance(x, z)));
  const hills = (x: number, z: number): number => smooth(HILLS.from, HILLS.to, edge(x, z)) * (0.2 + noise(x * 0.35, z * 0.35)) * relief;
  const height = (x: number, z: number): number => {
    let rise = hills(x, z);
    for (const mesa of highlands) {
      const away = Math.hypot(x - mesa.x, z - mesa.z);
      if (away < MESA.foot) rise = Math.max(rise, HIGHLAND_RISE * (1 - smooth(MESA.top, MESA.foot, away)));
    }
    return sink(x, z, rise);
  };
  return { height, floor: (x, z) => sink(x, z, hills(x, z)), highlands, pathDistance, edge, isInside: (x, z) => cells.has(hexKey(worldToHex(x, z))) };
}

export function heightAt(level: Level, hex: Hex): number {
  return isHighland(level, hex) ? HIGHLAND_RISE : 0;
}

export interface Area {
  x: number;
  z: number;
  width: number;
  depth: number;
}

export interface Mark {
  path: number;
  shade: number;
  wild: number;
  mist: number;
}

const byte = (value: number): number => Math.round(Math.min(1, Math.max(0, value)) * 255);

export class Marks {
  readonly area: Area;
  readonly texture: THREE.DataTexture;
  private readonly density: number;
  private readonly columns: number;
  private readonly rows: number;
  private readonly data: Uint8Array<ArrayBuffer>;

  constructor(area: Area, density: number, read: (x: number, z: number) => Mark) {
    this.density = density;
    this.area = area;
    this.columns = Math.round(area.width * this.density);
    this.rows = Math.round(area.depth * this.density);
    this.data = new Uint8Array(this.columns * this.rows * 4);
    for (let row = 0, i = 0; row < this.rows; row++) {
      for (let column = 0; column < this.columns; column++, i += 4) {
        const { path, shade, wild, mist } = read(area.x + (column + 0.5) / this.density, area.z + (row + 0.5) / this.density);
        this.data[i] = byte(path / FAR);
        this.data[i + 1] = byte(shade);
        this.data[i + 2] = byte(wild);
        this.data[i + 3] = byte(mist);
      }
    }
    this.texture = new THREE.DataTexture(this.data, this.columns, this.rows);
    this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
  }

  shadow(x: number, z: number, radius: number, strength: number): void {
    const column = (x - this.area.x) * this.density;
    const row = (z - this.area.z) * this.density;
    const reach = radius * this.density;
    for (let j = Math.max(0, Math.ceil(row - reach)); j < Math.min(this.rows, row + reach); j++) {
      for (let i = Math.max(0, Math.ceil(column - reach)); i < Math.min(this.columns, column + reach); i++) {
        const dark = strength * (1 - smooth(0.2, 1, Math.hypot(i + 0.5 - column, j + 0.5 - row) / reach));
        const at = (j * this.columns + i) * 4 + 1;
        this.data[at] = 255 - (255 - this.data[at]!) * (1 - dark);
      }
    }
  }

  mistAt(x: number, z: number): number {
    const column = THREE.MathUtils.clamp(Math.floor((x - this.area.x) * this.density), 0, this.columns - 1);
    const row = THREE.MathUtils.clamp(Math.floor((z - this.area.z) * this.density), 0, this.rows - 1);
    return this.data[(row * this.columns + column) * 4 + 3]! / 255;
  }
}

export function shapeGround(land: Land, area: Area, fine = 0.3, coarse = 1.4): THREE.BufferGeometry {
  const steps = (from: number, size: number, distance: (at: number) => number): number[] => {
    const lines = [from];
    while (lines.at(-1)! < from + size) lines.push(lines.at(-1)! + (distance(lines.at(-1)!) < 1.2 ? fine : coarse));
    return lines;
  };
  const middle = { x: 5.6, z: 7.5 };
  const xs = steps(area.x, area.width, (x) => land.edge(x, middle.z));
  const zs = steps(area.z, area.depth, (z) => land.edge(middle.x, z));
  const positions: number[] = [];
  const normals: number[] = [];
  const index: number[] = [];
  const normal = new THREE.Vector3();
  const add = (x: number, z: number, height: Land['height'], lift = 0): void => {
    positions.push(x, height(x, z) + lift, z);
    normal.set(height(x - 0.06, z) - height(x + 0.06, z), 0.12, height(x, z - 0.06) - height(x, z + 0.06)).normalize();
    normals.push(normal.x, normal.y, normal.z);
  };
  zs.forEach((z, row) =>
    xs.forEach((x, column) => {
      add(x, z, land.floor);
      if (row === 0 || column === 0) return;
      const here = row * xs.length + column;
      index.push(here - xs.length - 1, here - 1, here, here - xs.length - 1, here, here - xs.length);
    })
  );
  const sides = 28;
  const rings = [0, 0.45, 0.72, 0.76, 0.8, 0.84, 0.88, 0.92, 0.98];
  for (const { x, z } of land.highlands) {
    const first = positions.length / 3;
    rings.forEach((radius, ring) => {
      for (let side = 0; side < sides; side++) {
        const angle = (side / sides) * Math.PI * 2;
        add(x + Math.sin(angle) * radius, z + Math.cos(angle) * radius, land.height, ring === rings.length - 1 ? -0.02 : 0.004);
        if (ring === 0) continue;
        const [a, b] = [first + ring * sides + side, first + ring * sides + ((side + 1) % sides)];
        index.push(a - sides, a, b, a - sides, b, b - sides);
      }
    });
  }
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    .setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
    .setIndex(index);
}
