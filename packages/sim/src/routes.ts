import { hexDistance, hexKey, toPlane } from './hex.ts';
import type { Hex, Point } from './hex.ts';
import type { Level } from './levels.ts';

export const CELL_LENGTH = 1000;

export type Route = 'path' | 'detour' | 'air';

interface RouteGeometry {
  points: Point[];
  stride: number;
  length: number;
}

const geometries = new WeakMap<Level, Record<Route, RouteGeometry>>();

function measure(cells: readonly Hex[]): RouteGeometry {
  return { points: cells.map(toPlane), stride: CELL_LENGTH, length: CELL_LENGTH * (cells.length - 1) };
}

function geometryOf(level: Level): Record<Route, RouteGeometry> {
  const known = geometries.get(level);
  if (known) return known;
  const ends = [level.path[0]!, level.path[level.path.length - 1]!] as const;
  const flight = CELL_LENGTH * hexDistance(...ends);
  const geometry = { path: measure(level.path), detour: measure(level.detour ?? level.path), air: { points: ends.map(toPlane), stride: flight, length: flight } };
  geometries.set(level, geometry);
  return geometry;
}

export function routeLengths(level: Level): Readonly<Record<Route, { length: number }>> {
  return geometryOf(level);
}

export function routeLength(level: Level, route: Route): number {
  return geometryOf(level)[route].length;
}

export function enemyPosition(level: Level, progress: number, route: Route = 'path'): Point {
  const { points, stride } = geometryOf(level)[route];
  const last = points.length - 1;
  const index = Math.min(Math.trunc(progress / stride), last);
  const from = points[index]!;
  const to = points[Math.min(index + 1, last)]!;
  const part = progress - index * stride;
  return { x: from.x + Math.trunc(((to.x - from.x) * part) / stride), z: from.z + Math.trunc(((to.z - from.z) * part) / stride) };
}

export function roadCells(level: Level): Hex[] {
  const ends = new Set([level.path[0]!, level.path[level.path.length - 1]!, ...(level.detour?.slice(0, 1) ?? [])].map(hexKey));
  const road = new Map([...level.path, ...(level.detour ?? [])].map((hex) => [hexKey(hex), hex]));
  return [...road.values()].filter((hex) => !ends.has(hexKey(hex)));
}

export function progressAt(level: Level, route: Route, hex: Hex): number | null {
  const cells = route === 'path' ? level.path : route === 'detour' ? (level.detour ?? []) : [];
  const index = cells.findIndex((cell) => cell.q === hex.q && cell.r === hex.r);
  return index < 0 ? null : index * CELL_LENGTH;
}
