import * as THREE from 'three';
import { chartsOf, crossOf } from './charts.ts';
import type { Chart, Mesh } from './charts.ts';
import { Surface } from './surface.ts';
import type { Picture, Skin } from './surface.ts';

const PAD = 1.6;
const FULL = 0.86;
const SHRINK = 0.975;

export type Zoom = (x: number, y: number, z: number) => number;

interface Stamp {
  width: number;
  height: number;
  words: number;
  bits: Uint32Array;
}

interface Tile {
  chart: Chart;
  points: Float64Array;
  width: number;
  height: number;
}

function boundsOf(points: Float64Array): { left: number; top: number; width: number; height: number } {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < points.length; i += 2) {
    left = Math.min(left, points[i]!);
    right = Math.max(right, points[i]!);
    top = Math.min(top, points[i + 1]!);
    bottom = Math.max(bottom, points[i + 1]!);
  }
  return { left, top, width: right - left, height: bottom - top };
}

function tileOf(mesh: Mesh, chart: Chart, zoom: Zoom): Tile {
  const middle = [0, 1, 2].map((axis) => chart.vertices.reduce((sum, vertex) => sum + mesh.position[vertex * 3 + axis]!, 0) / chart.vertices.length);
  const gain = zoom(middle[0]!, middle[1]!, middle[2]!);
  const turned = Array.from({ length: 36 }, (_, i): Tile => {
    const [cos, sin] = [Math.cos((i * Math.PI) / 36) * gain, Math.sin((i * Math.PI) / 36) * gain];
    const points = chart.points.map((_, n) => (n % 2 === 0 ? chart.points[n]! * cos - chart.points[n + 1]! * sin : chart.points[n - 1]! * sin + chart.points[n]! * cos));
    const { left, top, width, height } = boundsOf(points);
    return { chart, points: points.map((v, n) => v - (n % 2 === 0 ? left : top)), width, height };
  });
  return turned.reduce((best, tile) => (tile.width * tile.height < best.width * best.height ? tile : best));
}

const quarter = ({ chart, points, width, height }: Tile): Tile => ({
  chart,
  points: points.map((_, n) => (n % 2 === 0 ? height - points[n + 1]! : points[n - 1]!)),
  width: height,
  height: width,
});

function awayFrom(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const [dx, dy] = [bx - ax, by - ay];
  const along = Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - dx * along, py - ay - dy * along);
}

function stampOf({ chart, points, width, height }: Tile, scale: number): Stamp {
  const [wide, high] = [Math.ceil(width * scale + PAD * 2), Math.ceil(height * scale + PAD * 2)];
  const words = Math.ceil(wide / 32);
  const bits = new Uint32Array(words * high);
  for (let t = 0; t < chart.corners.length; t += 3) {
    const [ax, ay, bx, by, cx, cy] = [0, 1, 2].flatMap((n) => [points[chart.corners[t + n]! * 2]! * scale + PAD, points[chart.corners[t + n]! * 2 + 1]! * scale + PAD]) as [number, number, number, number, number, number];
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy) - PAD)); y < Math.min(high, Math.max(ay, by, cy) + PAD); y++) {
      for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx) - PAD)); x < Math.min(wide, Math.max(ax, bx, cx) + PAD); x++) {
        const [px, py] = [x + 0.5, y + 0.5];
        const inside = (bx - ax) * (py - ay) >= (by - ay) * (px - ax) && (cx - bx) * (py - by) >= (cy - by) * (px - bx) && (ax - cx) * (py - cy) >= (ay - cy) * (px - cx);
        if (inside || Math.min(awayFrom(px, py, ax, ay, bx, by), awayFrom(px, py, bx, by, cx, cy), awayFrom(px, py, cx, cy, ax, ay)) <= PAD) bits[y * words + (x >> 5)]! |= 1 << (x & 31);
      }
    }
  }
  return { width: wide, height: high, words, bits };
}

class Sheet {
  private readonly side: number;
  private readonly stride: number;
  private readonly taken: Uint32Array;

  constructor(side: number) {
    this.side = side;
    this.stride = side / 32 + 1;
    this.taken = new Uint32Array(this.stride * side);
  }

  private meets({ height, words, bits }: Stamp, x: number, y: number): boolean {
    const { taken, stride } = this;
    const [word, shift] = [x >> 5, x & 31];
    for (let row = 0; row < height; row++) {
      const at = (y + row) * stride + word;
      for (let n = 0; n < words; n++) {
        const piece = bits[row * words + n]!;
        if (taken[at + n]! & (piece << shift)) return true;
        if (shift && taken[at + n + 1]! & (piece >>> (32 - shift))) return true;
      }
    }
    return false;
  }

  find(stamp: Stamp, limit: number): [number, number] | null {
    for (let y = 0; y <= Math.min(limit, this.side - stamp.height); y++) for (let x = 0; x <= this.side - stamp.width; x++) if (!this.meets(stamp, x, y)) return [x, y];
    return null;
  }

  take({ height, words, bits }: Stamp, x: number, y: number): void {
    const [word, shift] = [x >> 5, x & 31];
    for (let row = 0; row < height; row++) {
      const at = (y + row) * this.stride + word;
      for (let n = 0; n < words; n++) {
        const piece = bits[row * words + n]!;
        this.taken[at + n]! |= piece << shift;
        if (shift) this.taken[at + n + 1]! |= piece >>> (32 - shift);
      }
    }
  }
}

interface Place {
  tile: Tile;
  x: number;
  y: number;
}

function arrange(tiles: Tile[][], scale: number, side: number): Place[] | null {
  const sheet = new Sheet(side);
  const places: Place[] = [];
  for (const ways of tiles) {
    let best: (Place & { stamp: Stamp }) | null = null;
    for (const tile of ways) {
      const stamp = stampOf(tile, scale);
      const found = sheet.find(stamp, best ? best.y + best.stamp.height - stamp.height : side);
      if (found) best = { tile, stamp, x: found[0], y: found[1] };
    }
    if (!best) return null;
    sheet.take(best.stamp, best.x, best.y);
    places.push(best);
  }
  return places;
}

export function unwrapCharts(mesh: Mesh, side: number, zoom: Zoom): THREE.BufferGeometry {
  const tiles = chartsOf(mesh).map((chart) => tileOf(mesh, chart, zoom)).sort((a, b) => Math.max(b.width, b.height) - Math.max(a.width, a.height)).map((tile) => [tile, quarter(tile)]);
  let ink = 0;
  for (const [tile] of tiles) {
    const { chart: { corners }, points } = tile!;
    for (let t = 0; t < corners.length; t += 3) {
      const [a, b, c] = [corners[t]! * 2, corners[t + 1]! * 2, corners[t + 2]! * 2];
      ink += ((points[b]! - points[a]!) * (points[c + 1]! - points[a + 1]!) - (points[b + 1]! - points[a + 1]!) * (points[c]! - points[a]!)) / 2;
    }
  }
  let scale = Math.sqrt((FULL * side * side) / ink);
  let places = arrange(tiles, scale, side);
  while (!places) {
    scale *= SHRINK;
    places = arrange(tiles, scale, side);
  }
  const [position, uv, index]: [number[], number[], number[]] = [[], [], []];
  for (const { tile, x, y } of places) {
    const first = uv.length / 2;
    tile.chart.vertices.forEach((vertex, i) => {
      position.push(...mesh.position.subarray(vertex * 3, vertex * 3 + 3));
      uv.push((tile.points[i * 2]! * scale + PAD + x) / side, (tile.points[i * 2 + 1]! * scale + PAD + y) / side);
    });
    for (const corner of tile.chart.corners) index.push(first + corner);
  }
  console.log(`${places.length} charts, ${Math.round((100 * ink * scale * scale) / (side * side))} % of the atlas painted`);
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    .setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    .setIndex(new THREE.BufferAttribute(Uint32Array.from(index), 1));
}

export function soften(geometry: THREE.BufferGeometry): void {
  const [position, index] = [geometry.getAttribute('position').array as Float32Array, geometry.getIndex()!.array as Uint32Array];
  geometry.computeVertexNormals();
  const own = geometry.getAttribute('normal').array;
  const mesh = { position, index };
  const faces = new Map<string, [number, number, number][]>();
  const spot = (vertex: number): string => position.subarray(vertex * 3, vertex * 3 + 3).join();
  index.forEach((vertex, i) => {
    const known = faces.get(spot(vertex));
    const face = crossOf(mesh, Math.floor(i / 3));
    if (known) known.push(face);
    else faces.set(spot(vertex), [face]);
  });
  const normal = new THREE.Vector3();
  const soft = new Float32Array(position.length);
  for (let vertex = 0; vertex < position.length / 3; vertex++) {
    const [x, y, z] = [own[vertex * 3]!, own[vertex * 3 + 1]!, own[vertex * 3 + 2]!];
    normal.set(x * 1e-9, y * 1e-9, z * 1e-9);
    for (const [fx, fy, fz] of faces.get(spot(vertex)) ?? []) if (fx * x + fy * y + fz * z > 0) normal.add({ x: fx, y: fy, z: fz });
    normal.normalize().toArray(soft, vertex * 3);
  }
  geometry.setAttribute('normal', new THREE.BufferAttribute(soft, 3));
}

function spread(pixels: Uint8Array, side: number): void {
  const queue = new Uint32Array(side * side);
  let end = 0;
  for (let i = 0; i < side * side; i++) if (pixels[i * 4 + 3]) queue[end++] = i;
  for (let at = 0; at < end; at++) {
    const i = queue[at]!;
    const x = i % side;
    for (const next of [x > 0 ? i - 1 : -1, x < side - 1 ? i + 1 : -1, i - side, i + side]) {
      if (next < 0 || next >= side * side || pixels[next * 4 + 3]) continue;
      pixels.copyWithin(next * 4, i * 4, i * 4 + 4);
      queue[end++] = next;
    }
  }
}

export function bakeColors(geometry: THREE.BufferGeometry, skin: Skin, picture: Picture, side: number): Uint8Array {
  const surface = new Surface(skin, picture);
  const pixels = new Uint8Array(side * side * 4);
  const [position, normal, uv, index] = [geometry.getAttribute('position').array, geometry.getAttribute('normal').array, geometry.getAttribute('uv').array, geometry.getIndex()!.array];
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t]!, index[t + 1]!, index[t + 2]!];
    const [ax, ay, bx, by, cx, cy] = [a, b, c].flatMap((i) => [uv[i * 2]! * side, uv[i * 2 + 1]! * side]) as [number, number, number, number, number, number];
    const double = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    for (let y = Math.floor(Math.min(ay, by, cy)); y <= Math.max(ay, by, cy); y++) {
      for (let x = Math.floor(Math.min(ax, bx, cx)); x <= Math.max(ax, bx, cx); x++) {
        const v = ((x + 0.5 - ax) * (cy - ay) - (y + 0.5 - ay) * (cx - ax)) / double;
        const w = ((bx - ax) * (y + 0.5 - ay) - (by - ay) * (x + 0.5 - ax)) / double;
        if (!(v >= -1e-6 && w >= -1e-6 && v + w <= 1 + 1e-6)) continue;
        const mix = (values: ArrayLike<number>, axis: number): number => values[a * 3 + axis]! * (1 - v - w) + values[b * 3 + axis]! * v + values[c * 3 + axis]! * w;
        surface.paint(mix(position, 0), mix(position, 1), mix(position, 2), mix(normal, 0), mix(normal, 1), mix(normal, 2), pixels, (y * side + x) * 4);
      }
    }
  }
  spread(pixels, side);
  return pixels;
}
