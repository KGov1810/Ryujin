export interface Hex {
  q: number;
  r: number;
}

export interface Point {
  x: number;
  z: number;
}

export const SANCTUARY: Hex = { q: 0, r: 0 };
export const HALF_WIDTH = 866;
export const CELL_WIDTH = HALF_WIDTH * 2;
export const ROW_HEIGHT = 1500;

const DIRECTIONS: readonly Hex[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

export function fromOffset(column: number, row: number): Hex {
  return { q: column - (row - (row & 1)) / 2, r: row };
}

export function hexKey(hex: Hex): string {
  return `${hex.q},${hex.r}`;
}

export function sameHex(a: Hex, b: Hex): boolean {
  return a.q === b.q && a.r === b.r;
}

export function neighbors(hex: Hex): Hex[] {
  return DIRECTIONS.map((d) => ({ q: hex.q + d.q, r: hex.r + d.r }));
}

export function hexDistance(a: Hex, b: Hex): number {
  const q = a.q - b.q;
  const r = a.r - b.r;
  return (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
}

export function toPlane(hex: Hex): Point {
  return { x: CELL_WIDTH * hex.q + HALF_WIDTH * hex.r, z: ROW_HEIGHT * hex.r };
}

export function squaredDistance(a: Point, b: Point): number {
  const x = a.x - b.x;
  const z = a.z - b.z;
  return x * x + z * z;
}

export function squaredReach(cells: number): number {
  const reach = CELL_WIDTH * cells + HALF_WIDTH;
  return reach * reach;
}
