export interface Mesh {
  position: Float32Array;
  index: Uint32Array;
}

export interface Chart {
  triangles: number[];
  vertices: number[];
  corners: Uint32Array;
  points: Float64Array;
}

interface Cluster {
  triangles: number[];
  normal: [number, number, number];
  area: number;
  border: number;
  near: Map<number, number>;
}

interface Pair {
  cost: number;
  a: number;
  b: number;
}

const SPREAD = 0.45;
const ROUGHNESS = 0.012;
const RAGGED = 14;
const FLAT = 0.02;
const RELAX = 60;
const POLISH = 400;
const SQUASHED = 0.35;
const SAMPLES = 24;
const EDGE = 0.01;

const roundness = (border: number, area: number): number => (border * border) / (4 * Math.PI * area);

export function crossOf({ position, index }: Mesh, triangle: number): [number, number, number] {
  const [a, b, c] = [index[triangle * 3]! * 3, index[triangle * 3 + 1]! * 3, index[triangle * 3 + 2]! * 3];
  const [ux, uy, uz] = [position[b]! - position[a]!, position[b + 1]! - position[a + 1]!, position[b + 2]! - position[a + 2]!];
  const [vx, vy, vz] = [position[c]! - position[a]!, position[c + 1]! - position[a + 1]!, position[c + 2]! - position[a + 2]!];
  return [(uy * vz - uz * vy) / 2, (uz * vx - ux * vz) / 2, (ux * vy - uy * vx) / 2];
}

const lengthBetween = (position: Float32Array, a: number, b: number): number =>
  Math.hypot(position[a * 3]! - position[b * 3]!, position[a * 3 + 1]! - position[b * 3 + 1]!, position[a * 3 + 2]! - position[b * 3 + 2]!);

function clustersOf(mesh: Mesh): Cluster[] {
  const { position, index } = mesh;
  const clusters = Array.from({ length: index.length / 3 }, (_, triangle): Cluster => {
    const normal = crossOf(mesh, triangle);
    return { triangles: [triangle], normal, area: Math.max(1e-12, Math.hypot(...normal)), border: 0, near: new Map() };
  });
  const edges = new Map<number, number[]>();
  index.forEach((from, i) => {
    const to = index[i % 3 === 2 ? i - 2 : i + 1]!;
    const key = Math.min(from, to) * 0x200000 + Math.max(from, to);
    const known = edges.get(key);
    if (known) known.push(i);
    else edges.set(key, [i]);
  });
  for (const [key, sides] of edges) {
    const length = lengthBetween(position, Math.floor(key / 0x200000), key % 0x200000);
    const owners = sides.map((side) => Math.floor(side / 3));
    for (const owner of owners) clusters[owner]!.border += length;
    const [a, b] = owners;
    if (owners.length !== 2 || a === b || index[sides[0]!] === index[sides[1]!]) continue;
    clusters[a!]!.near.set(b!, (clusters[a!]!.near.get(b!) ?? 0) + length);
    clusters[b!]!.near.set(a!, (clusters[b!]!.near.get(a!) ?? 0) + length);
  }
  return clusters;
}

function push(heap: Pair[], pair: Pair): void {
  let at = heap.push(pair) - 1;
  while (at > 0) {
    const parent = (at - 1) >> 1;
    if (heap[parent]!.cost <= pair.cost) break;
    heap[at] = heap[parent]!;
    at = parent;
  }
  heap[at] = pair;
}

function pop(heap: Pair[]): Pair | undefined {
  const first = heap[0];
  const last = heap.pop();
  if (!last || heap.length === 0) return first;
  let at = 0;
  for (;;) {
    let child = at * 2 + 1;
    if (child >= heap.length) break;
    if (child + 1 < heap.length && heap[child + 1]!.cost < heap[child]!.cost) child++;
    if (heap[child]!.cost >= last.cost) break;
    heap[at] = heap[child]!;
    at = child;
  }
  heap[at] = last;
  return first;
}

function flatten(mesh: Mesh, triangles: number[], rounds: number): Chart {
  const { position, index } = mesh;
  const places = new Map<number, number>();
  const corners = new Uint32Array(triangles.length * 3);
  triangles.forEach((triangle, t) => {
    for (let n = 0; n < 3; n++) {
      const vertex = index[triangle * 3 + n]!;
      if (!places.has(vertex)) places.set(vertex, places.size);
      corners[t * 3 + n] = places.get(vertex)!;
    }
  });
  const vertices = [...places.keys()];
  let normal: [number, number, number] = [0, 0, 0];
  for (const triangle of triangles) {
    const [x, y, z] = crossOf(mesh, triangle);
    normal = [normal[0] + x, normal[1] + y, normal[2] + z];
  }
  const size = Math.hypot(...normal) || 1;
  const [nx, ny, nz] = [normal[0] / size, normal[1] / size, normal[2] / size];
  const side = Math.abs(nx) < 0.7 ? [0, nz, -ny] : [-nz, 0, nx];
  const long = Math.hypot(...side);
  const [sx, sy, sz] = [side[0]! / long, side[1]! / long, side[2]! / long];
  const [tx, ty, tz] = [ny * sz - nz * sy, nz * sx - nx * sz, nx * sy - ny * sx];
  const points = new Float64Array(vertices.length * 2);
  vertices.forEach((vertex, i) => {
    const [x, y, z] = [position[vertex * 3]!, position[vertex * 3 + 1]!, position[vertex * 3 + 2]!];
    points[i * 2] = x * sx + y * sy + z * sz;
    points[i * 2 + 1] = x * tx + y * ty + z * tz;
  });
  relax(mesh, triangles, corners, points, rounds);
  return { triangles, vertices, corners, points };
}

function relax({ position, index }: Mesh, triangles: number[], corners: Uint32Array, points: Float64Array, rounds: number): void {
  const flat = new Float64Array(triangles.length * 9);
  triangles.forEach((triangle, t) => {
    const [a, b, c] = [index[triangle * 3]!, index[triangle * 3 + 1]!, index[triangle * 3 + 2]!];
    const [ab, bc, ca] = [lengthBetween(position, a, b), lengthBetween(position, b, c), lengthBetween(position, c, a)];
    const x = ab > 0 ? (ab * ab + ca * ca - bc * bc) / (2 * ab) : 0;
    const y = Math.sqrt(Math.max(1e-18, ca * ca - x * x));
    const double = Math.max(1e-12, ab * y);
    const weight = (cosine: number): number => Math.min(8, Math.max(0.05, cosine / double));
    flat.set([ab, 0, x, y, weight((ca * ca + bc * bc - ab * ab) / 2), weight((ab * ab + ca * ca - bc * bc) / 2), weight((ab * ab + bc * bc - ca * ca) / 2)], t * 9);
  });
  const sums = new Float64Array(points.length);
  const weights = new Float64Array(points.length / 2);
  for (let round = 0; round < rounds; round++) {
    sums.fill(0);
    weights.fill(0);
    for (let t = 0; t < triangles.length; t++) {
      const at = t * 9;
      let [cos, sin] = [0, 0];
      for (let n = 0; n < 3; n++) {
        const m = (n + 1) % 3;
        const [i, j] = [corners[t * 3 + n]! * 2, corners[t * 3 + m]! * 2];
        const dx = m === 0 ? -flat[at + 2]! : n === 0 ? flat[at]! : flat[at + 2]! - flat[at]!;
        const dy = m === 0 ? -flat[at + 3]! : n === 0 ? 0 : flat[at + 3]!;
        const [ux, uy, w] = [points[j]! - points[i]!, points[j + 1]! - points[i + 1]!, flat[at + 4 + n]!];
        cos += w * (ux * dx + uy * dy);
        sin += w * (uy * dx - ux * dy);
      }
      const long = Math.hypot(cos, sin) || 1;
      cos /= long;
      sin /= long;
      for (let n = 0; n < 3; n++) {
        const m = (n + 1) % 3;
        const [a, b] = [corners[t * 3 + n]!, corners[t * 3 + m]!];
        const dx = m === 0 ? -flat[at + 2]! : n === 0 ? flat[at]! : flat[at + 2]! - flat[at]!;
        const dy = m === 0 ? -flat[at + 3]! : n === 0 ? 0 : flat[at + 3]!;
        const [rx, ry, w] = [cos * dx - sin * dy, sin * dx + cos * dy, flat[at + 4 + n]!];
        sums[a * 2]! += w * (points[b * 2]! - rx);
        sums[a * 2 + 1]! += w * (points[b * 2 + 1]! - ry);
        sums[b * 2]! += w * (points[a * 2]! + rx);
        sums[b * 2 + 1]! += w * (points[a * 2 + 1]! + ry);
        weights[a]! += w;
        weights[b]! += w;
      }
    }
    for (let i = 0; i < weights.length; i++) {
      points[i * 2] = points[i * 2]! * 0.1 + (sums[i * 2]! / weights[i]!) * 0.9;
      points[i * 2 + 1] = points[i * 2 + 1]! * 0.1 + (sums[i * 2 + 1]! / weights[i]!) * 0.9;
    }
  }
}

function isFlat(mesh: Mesh, { triangles, corners, points }: Chart): boolean {
  let [left, top, right, bottom, area] = [Infinity, Infinity, -Infinity, -Infinity, 0];
  for (let t = 0; t < triangles.length; t++) {
    const [a, b, c] = [corners[t * 3]! * 2, corners[t * 3 + 1]! * 2, corners[t * 3 + 2]! * 2];
    const drawn = ((points[b]! - points[a]!) * (points[c + 1]! - points[a + 1]!) - (points[b + 1]! - points[a + 1]!) * (points[c]! - points[a]!)) / 2;
    const real = Math.hypot(...crossOf(mesh, triangles[t]!));
    if (drawn < real * SQUASHED) return false;
    area += drawn;
    for (const i of [a, b, c]) {
      left = Math.min(left, points[i]!);
      right = Math.max(right, points[i]!);
      top = Math.min(top, points[i + 1]!);
      bottom = Math.max(bottom, points[i + 1]!);
    }
  }
  const cell = Math.sqrt(area / (triangles.length * SAMPLES));
  const [columns, rows] = [Math.ceil((right - left) / cell) + 1, Math.ceil((bottom - top) / cell) + 1];
  if (columns * rows > 4e6) return false;
  const seen = new Uint8Array(columns * rows);
  for (let t = 0; t < triangles.length; t++) {
    const [ax, ay, bx, by, cx, cy] = [0, 1, 2].flatMap((n) => [(points[corners[t * 3 + n]! * 2]! - left) / cell, (points[corners[t * 3 + n]! * 2 + 1]! - top) / cell]) as [number, number, number, number, number, number];
    const double = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    for (let y = Math.floor(Math.min(ay, by, cy)); y <= Math.max(ay, by, cy); y++) {
      for (let x = Math.floor(Math.min(ax, bx, cx)); x <= Math.max(ax, bx, cx); x++) {
        const v = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / double;
        const w = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / double;
        if (v < EDGE || w < EDGE || v + w > 1 - EDGE) continue;
        if (seen[y * columns + x]) return false;
        seen[y * columns + x] = 1;
      }
    }
  }
  return true;
}

export function chartsOf(mesh: Mesh): Chart[] {
  const clusters: (Cluster | null)[] = clustersOf(mesh);
  const heap: Pair[] = [];
  const joined = (a: Cluster, b: Cluster) => {
    const normal: [number, number, number] = [a.normal[0] + b.normal[0], a.normal[1] + b.normal[1], a.normal[2] + b.normal[2]];
    const area = a.area + b.area;
    return { normal, area, spread: 1 - Math.hypot(...normal) / area };
  };
  const consider = (a: number, b: number): void => {
    const [one, two] = [clusters[a]!, clusters[b]!];
    const { area, spread } = joined(one, two);
    const ragged = roundness(one.border + two.border - 2 * one.near.get(b)!, area);
    if (spread < SPREAD && ragged < RAGGED) push(heap, { cost: spread + ragged * ROUGHNESS, a, b });
  };
  clusters.forEach((cluster, a) => cluster!.near.forEach((_, b) => a < b && consider(a, b)));
  for (let pair = pop(heap); pair; pair = pop(heap)) {
    const [one, two] = [clusters[pair.a], clusters[pair.b]];
    if (!one || !two) continue;
    const { normal, area, spread } = joined(one, two);
    const triangles = [...one.triangles, ...two.triangles];
    if (spread > FLAT && !isFlat(mesh, flatten(mesh, triangles, RELAX))) continue;
    const near = new Map(one.near);
    two.near.forEach((length, other) => near.set(other, (near.get(other) ?? 0) + length));
    near.delete(pair.a);
    near.delete(pair.b);
    const id = clusters.push({ triangles, normal, area, border: one.border + two.border - 2 * one.near.get(pair.b)!, near }) - 1;
    clusters[pair.a] = clusters[pair.b] = null;
    near.forEach((length, other) => {
      const neighbour = clusters[other]!;
      neighbour.near.delete(pair.a);
      neighbour.near.delete(pair.b);
      neighbour.near.set(id, length);
      consider(id, other);
    });
  }
  return clusters.filter((cluster) => cluster !== null).map(({ triangles }) => {
    const polished = flatten(mesh, triangles, POLISH);
    return isFlat(mesh, polished) ? polished : flatten(mesh, triangles, RELAX);
  });
}
