import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import type { Page } from '@playwright/test';
import { MeshoptSimplifier } from 'meshoptimizer';
import * as THREE from 'three';

const BYTE = 5120;
const FLOAT = 5126;
const UNSIGNED_INT = 5125;
const UNSIGNED_SHORT = 5123;
const MASK_SIZE = 512;
const FOLD = 1.1;
const GUTTER = 2;
const BLEED = 24;
const GRID = 200;
const SOURCE_SIZE = 2048;

interface Detail {
  triangles: number;
  color: number;
  quality: number;
  repaint: boolean;
}

const dragon: Detail = { triangles: 12_000, color: 1024, quality: 0.76, repaint: false };
const hunter: Detail = { triangles: 1500, color: 384, quality: 0.72, repaint: true };
const hound: Detail = { ...hunter, triangles: 600 };
const giant: Detail = { ...hunter, triangles: 3000, color: 512 };

interface Shape {
  height: number;
  turn: number;
  depth: number;
  base?: number;
  detail: Detail;
}

const shapes: Record<string, Shape> = {
  okibi: { height: 2.7, turn: 0, depth: 1, detail: dragon },
  shizuku: { height: 2.6, turn: Math.PI / 2, depth: 1.8, detail: dragon },
  hibana: { height: 2.8, turn: 0, depth: 1, detail: dragon },
  soldier: { height: 1.15, turn: 0, depth: 1, detail: hunter },
  runner: { height: 1.05, turn: 0, depth: 1, detail: hunter },
  swarm: { height: 0.62, turn: 0, depth: 1, detail: hound },
  bearer: { height: 1.2, turn: 0, depth: 1, detail: { ...hunter, triangles: 1350 } },
  healer: { height: 1.3, turn: 0, depth: 1, detail: hunter },
  colossus: { height: 2.3, turn: 0, depth: 1, base: 0.0275, detail: giant },
};

const [source, name] = process.argv.slice(2);
const shape = shapes[name ?? ''];
if (!source || !name || !shape) throw new Error(`Usage: npm run models -- <source.glb> <${Object.keys(shapes).join('|')}>`);

function smooth(geometry: THREE.BufferGeometry): void {
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex()!;
  const sums = new Map<string, THREE.Vector3>();
  const key = (i: number): string => [position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.round(v * 1000)).join();
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < index.count; i += 3) {
    const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)] as const;
    [a, b, c].forEach((v, n) => v.fromBufferAttribute(position, corners[n]!));
    const face = b.clone().sub(a).cross(c.clone().sub(a));
    for (const corner of corners) sums.set(key(corner), (sums.get(key(corner)) ?? new THREE.Vector3()).add(face));
  }
  const normal = new THREE.Float32BufferAttribute(new Float32Array(position.count * 3), 3);
  for (let i = 0; i < position.count; i++) normal.setXYZ(i, ...sums.get(key(i))!.clone().normalize().toArray());
  geometry.setAttribute('normal', normal);
}

interface Source {
  geometry: THREE.BufferGeometry;
  picture: string;
}

function readSource(path: string): Source {
  const bytes = readFileSync(path);
  const jsonLength = bytes.readUInt32LE(12);
  const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString());
  const slice = (view: number): Uint8Array<ArrayBuffer> => {
    const { byteOffset = 0, byteLength } = gltf.bufferViews[view];
    return new Uint8Array(bytes.subarray(28 + jsonLength + byteOffset, 28 + jsonLength + byteOffset + byteLength));
  };
  const accessor = (id: number) => ({ ...gltf.accessors[id], data: slice(gltf.accessors[id].bufferView).buffer });
  if (gltf.meshes.length !== 1 || gltf.meshes[0].primitives.length !== 1) throw new Error('Expected one mesh');
  if (gltf.nodes.length !== 1) throw new Error('Expected one node');
  const { matrix, translation = [0, 0, 0], rotation = [0, 0, 0, 1], scale = [1, 1, 1] } = gltf.nodes[0];
  const placed = matrix ? new THREE.Matrix4().fromArray(matrix) : new THREE.Matrix4().compose(new THREE.Vector3(...translation), new THREE.Quaternion(...rotation), new THREE.Vector3(...scale));
  const { attributes, indices, material } = gltf.meshes[0].primitives[0];
  const index = accessor(indices);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(accessor(attributes.POSITION).data), 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(accessor(attributes.TEXCOORD_0).data), 2));
  geometry.setIndex(new THREE.BufferAttribute(index.componentType === UNSIGNED_INT ? new Uint32Array(index.data) : Uint32Array.from(new Uint16Array(index.data)), 1));
  geometry.applyMatrix4(placed);
  const image = gltf.images[gltf.textures[gltf.materials[material].pbrMetallicRoughness.baseColorTexture.index].source];
  return { geometry, picture: `data:${image.mimeType};base64,${Buffer.from(slice(image.bufferView)).toString('base64')}` };
}

function removeBase(geometry: THREE.BufferGeometry, share: number): void {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const floor = min.y + (max.y - min.y) * share;
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex()!.array as Uint32Array;
  const kept = index.filter((_, i) => {
    const first = i - (i % 3);
    return [0, 1, 2].every((n) => position.getY(index[first + n]!) >= floor);
  });
  geometry.setIndex(new THREE.BufferAttribute(kept, 1));
}

async function reduce(full: THREE.BufferGeometry, { triangles, repaint }: Detail): Promise<THREE.BufferGeometry> {
  await MeshoptSimplifier.ready;
  const position = full.getAttribute('position').array as Float32Array;
  const uv = full.getAttribute('uv').array as Float32Array;
  const [index] = MeshoptSimplifier.simplifyWithAttributes(full.getIndex()!.array as Uint32Array, position, 3, uv, 2, repaint ? [0, 0] : [1, 1], null, triangles * 3, 1, ['Permissive', 'Prune']);
  const [remap, count] = MeshoptSimplifier.compactMesh(index);
  const small = { position: new Float32Array(count * 3), uv: new Float32Array(count * 2) };
  remap.forEach((to, from) => {
    if (to === 0xffffffff) return;
    small.position.set(position.subarray(from * 3, from * 3 + 3), to * 3);
    small.uv.set(uv.subarray(from * 2, from * 2 + 2), to * 2);
  });
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.BufferAttribute(small.position, 3))
    .setAttribute('uv', new THREE.BufferAttribute(small.uv, 2))
    .setIndex(new THREE.BufferAttribute(index, 1));
}

const cornersOf = (geometry: THREE.BufferGeometry, triangle: number): THREE.Vector3[] =>
  [0, 1, 2].map((n) => new THREE.Vector3().fromBufferAttribute(geometry.getAttribute('position'), geometry.getIndex()!.getX(triangle * 3 + n)));

const normalOf = ([a, b, c]: THREE.Vector3[]): THREE.Vector3 => b!.clone().sub(a!).cross(c!.clone().sub(a!));

function groupFaces(corners: THREE.Vector3[][]): number[][] {
  const normals = corners.map(normalOf);
  const byEdge = new Map<string, number[]>();
  const edgesOf = (triangle: number): string[] => corners[triangle]!.map((from, n) => [from, corners[triangle]![(n + 1) % 3]!].map((v) => v.toArray().join()).sort().join('|'));
  corners.forEach((_, triangle) => edgesOf(triangle).forEach((edge) => byEdge.set(edge, [...(byEdge.get(edge) ?? []), triangle])));
  const done = new Set<number>();
  const largestFirst = corners.map((_, triangle) => triangle).sort((a, b) => normals[b]!.lengthSq() - normals[a]!.lengthSq());
  return largestFirst.flatMap((seed) => {
    if (done.has(seed)) return [];
    done.add(seed);
    const group = [seed];
    for (const triangle of group) {
      for (const next of edgesOf(triangle).flatMap((edge) => byEdge.get(edge)!)) {
        if (done.has(next) || normals[next]!.angleTo(normals[seed]!) > FOLD) continue;
        done.add(next);
        group.push(next);
      }
    }
    return [group];
  });
}

interface Patch {
  triangles: number[];
  points: THREE.Vector2[];
  size: THREE.Vector2;
}

function flatten(triangles: number[], corners: THREE.Vector3[][]): Patch {
  const facing = new THREE.Quaternion().setFromUnitVectors(normalOf(corners[triangles[0]!]!).normalize(), new THREE.Vector3(0, 0, 1));
  const flat = triangles.flatMap((triangle) => corners[triangle]!.map((v) => v.clone().applyQuaternion(facing)));
  const layouts = Array.from({ length: 12 }, (_, i) => {
    const points = flat.map((v) => new THREE.Vector2(v.x, v.y).rotateAround(new THREE.Vector2(), (i * Math.PI) / 24));
    const box = new THREE.Box2().setFromPoints(points);
    return { triangles, points: points.map((v) => v.sub(box.min)), size: box.getSize(new THREE.Vector2()) };
  }).map((patch) => (patch.size.x >= patch.size.y ? patch : { ...patch, points: patch.points.map(({ x, y }) => new THREE.Vector2(y, x)), size: new THREE.Vector2(patch.size.y, patch.size.x) }));
  return layouts.reduce((best, patch) => (patch.size.x * patch.size.y < best.size.x * best.size.y ? patch : best));
}

function arrange(patches: Patch[], scale: number, side: number): THREE.Vector2[] | null {
  const at = new THREE.Vector2(GUTTER, GUTTER);
  let row = 0;
  const places = patches.map(({ size }) => {
    if (at.x + size.x * scale + GUTTER > side) at.set(GUTTER, at.y + row + GUTTER * 2);
    if (at.x === GUTTER) row = size.y * scale;
    const place = at.clone();
    at.x += size.x * scale + GUTTER * 2;
    return place;
  });
  const fits = at.y + row + GUTTER <= side && patches.every(({ size }) => size.x * scale + GUTTER * 2 <= side);
  return fits ? places : null;
}

function unwrap(geometry: THREE.BufferGeometry, side: number): THREE.BufferGeometry {
  const corners = Array.from({ length: geometry.getIndex()!.count / 3 }, (_, triangle) => cornersOf(geometry, triangle));
  const patches = groupFaces(corners).map((group) => flatten(group, corners)).sort((a, b) => b.size.y - a.size.y);
  let scale = side * 4;
  while (!arrange(patches, scale, side)) scale *= 0.99;
  const places = arrange(patches, scale, side)!;
  const [position, uv, index]: number[][] = [[], [], []];
  patches.forEach(({ triangles, points }, p) => {
    const known = new Map<string, number>();
    triangles.flatMap((triangle) => corners[triangle]!).forEach((corner, n) => {
      const key = corner.toArray().join();
      if (!known.has(key)) {
        known.set(key, uv!.length / 2);
        position!.push(...corner);
        uv!.push(...points[n]!.clone().multiplyScalar(scale).add(places[p]!).divideScalar(side));
      }
      index!.push(known.get(key)!);
    });
  });
  console.log(`${patches.length} patches`);
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(position!, 3))
    .setAttribute('uv', new THREE.Float32BufferAttribute(uv!, 2))
    .setIndex(new THREE.BufferAttribute(Uint32Array.from(index!), 1));
}

function finder(full: THREE.BufferGeometry): (point: THREE.Vector3, facing: THREE.Vector3) => number {
  full.computeVertexNormals();
  full.computeBoundingBox();
  const [position, normal] = [full.getAttribute('position'), full.getAttribute('normal')];
  const { min, max } = full.boundingBox!;
  const cell = max.distanceTo(min) / GRID;
  const place = (v: number, low: number): number => Math.floor((v - low) / cell);
  const key = (x: number, y: number, z: number): number => (x * 1024 + y) * 1024 + z;
  const cells = new Map<number, number[]>();
  for (let i = 0; i < position.count; i++) {
    const at = key(place(position.getX(i), min.x), place(position.getY(i), min.y), place(position.getZ(i), min.z));
    const known = cells.get(at);
    if (known) known.push(i);
    else cells.set(at, [i]);
  }
  return (point, facing) => {
    const [x, y, z] = [place(point.x, min.x), place(point.y, min.y), place(point.z, min.z)];
    let [best, distance] = [-1, Infinity];
    for (let ring = 1; ring < 12 && best < 0; ring += 2) {
      for (let dx = -ring; dx <= ring; dx++) for (let dy = -ring; dy <= ring; dy++) for (let dz = -ring; dz <= ring; dz++) {
        for (const i of cells.get(key(x + dx, y + dy, z + dz)) ?? []) {
          const away = (position.getX(i) - point.x) ** 2 + (position.getY(i) - point.y) ** 2 + (position.getZ(i) - point.z) ** 2;
          if (away >= distance || normal.getX(i) * facing.x + normal.getY(i) * facing.y + normal.getZ(i) * facing.z < 0.3) continue;
          [best, distance] = [i, away];
        }
      }
    }
    return best;
  };
}

function bleed(pixels: Uint8Array, side: number): void {
  for (let pass = 0; pass < BLEED; pass++) {
    const before = pixels.slice();
    for (let i = 0; i < side * side; i++) {
      if (before[i * 4 + 3]) continue;
      const near = [i - 1, i + 1, i - side, i + side].find((n) => before[n * 4 + 3]);
      if (near !== undefined) pixels.set(before.subarray(near * 4, near * 4 + 4), i * 4);
    }
  }
}

function repaint(small: THREE.BufferGeometry, full: THREE.BufferGeometry, picture: Uint8Array, pictureSide: number, side: number): Uint8Array {
  const pixels = new Uint8Array(side * side * 4);
  const closest = finder(full);
  const [index, uv, fullUv] = [small.getIndex()!, small.getAttribute('uv'), full.getAttribute('uv')];
  const pixel = (v: number): number => Math.min(pictureSide - 1, Math.max(0, Math.floor(v * pictureSide)));
  for (let triangle = 0; triangle < index.count / 3; triangle++) {
    const corners = cornersOf(small, triangle);
    const facing = normalOf(corners).normalize();
    const flat = [0, 1, 2].map((n) => new THREE.Vector3(uv.getX(index.getX(triangle * 3 + n)), uv.getY(index.getX(triangle * 3 + n)), 0).multiplyScalar(side));
    const box = new THREE.Box3().setFromPoints(flat);
    const share = new THREE.Vector3();
    for (let y = Math.floor(box.min.y); y <= box.max.y; y++) for (let x = Math.floor(box.min.x); x <= box.max.x; x++) {
      if (!THREE.Triangle.getBarycoord(new THREE.Vector3(x + 0.5, y + 0.5, 0), flat[0]!, flat[1]!, flat[2]!, share) || Math.min(...share) < -0.001) continue;
      const point = new THREE.Vector3().addScaledVector(corners[0]!, share.x).addScaledVector(corners[1]!, share.y).addScaledVector(corners[2]!, share.z);
      const i = closest(point, facing);
      if (i < 0) continue;
      const from = (pixel(fullUv.getY(i)) * pictureSide + pixel(fullUv.getX(i))) * 4;
      pixels.set(picture.subarray(from, from + 4), (y * side + x) * 4);
    }
  }
  bleed(pixels, side);
  return pixels;
}

function pose(geometry: THREE.BufferGeometry, { height, turn, depth }: Shape): void {
  geometry.scale(1, 1, depth).rotateY(turn);
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const scale = height / (max.y - min.y);
  geometry.translate(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2).scale(scale, scale, scale);
  smooth(geometry);
}

function packNormals(normal: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): Int8Array {
  const packed = new Int8Array(normal.count * 4);
  for (let i = 0; i < normal.count; i++) packed.set([normal.getX(i), normal.getY(i), normal.getZ(i)].map((v) => Math.round(v * 127)), i * 4);
  return packed;
}

function writeGlb(geometry: THREE.BufferGeometry, path: string): void {
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex()!;
  const small = position.count <= 0xffff;
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const parts = [
    new Float32Array(position.array),
    packNormals(geometry.getAttribute('normal')),
    Uint16Array.from(geometry.getAttribute('uv').array, (v) => Math.round(Math.min(1, Math.max(0, v)) * 0xffff)),
    small ? new Uint16Array(index.array) : new Uint32Array(index.array),
  ];
  const chunks: Buffer[] = [];
  let offset = 0;
  const bufferViews = parts.map((part) => {
    const view = { buffer: 0, byteOffset: offset, byteLength: part.byteLength, ...(part instanceof Int8Array ? { byteStride: 4 } : {}) };
    chunks.push(Buffer.from(part.buffer), Buffer.alloc((4 - (part.byteLength % 4)) % 4));
    offset = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
    return view;
  });
  const gltf = {
    asset: { version: '2.0' },
    extensionsUsed: ['KHR_mesh_quantization'],
    extensionsRequired: ['KHR_mesh_quantization'],
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3 }] }],
    accessors: [
      { bufferView: 0, componentType: FLOAT, count: position.count, type: 'VEC3', min: min.toArray(), max: max.toArray() },
      { bufferView: 1, componentType: BYTE, normalized: true, count: position.count, type: 'VEC3' },
      { bufferView: 2, componentType: UNSIGNED_SHORT, normalized: true, count: position.count, type: 'VEC2' },
      { bufferView: 3, componentType: small ? UNSIGNED_SHORT : UNSIGNED_INT, count: index.count, type: 'SCALAR' },
    ],
    bufferViews,
    buffers: [{ byteLength: offset }],
  };
  const text = JSON.stringify(gltf);
  const json = Buffer.from(text.padEnd(text.length + ((4 - (text.length % 4)) % 4)));
  const header = Buffer.alloc(20);
  header.write('glTF', 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + json.length + offset, 8);
  header.writeUInt32LE(json.length, 12);
  header.write('JSON', 16);
  const binary = Buffer.alloc(8);
  binary.writeUInt32LE(offset, 0);
  binary.write('BIN\0', 4);
  writeFileSync(path, Buffer.concat([header, json, binary, ...chunks]));
  console.log(`${path}: ${index.count / 3} triangles, ${position.count} vertices`);
}

async function writeTextures(page: Page, url: string, out: string, name: string, detail: Detail): Promise<void> {
  const [color, mask] = await page.evaluate(async ({ url, colorSize, maskSize, quality, name }) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const draw = (size: number, filter = 'none') => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const context = canvas.getContext('2d')!;
      context.imageSmoothingQuality = 'high';
      context.filter = filter;
      context.drawImage(image, 0, 0, size, size);
      return { canvas, context };
    };
    const paint = draw(colorSize);
    const marks = draw(maskSize, 'blur(1px)');
    const pixels = marks.context.getImageData(0, 0, maskSize, maskSize);
    const { data } = pixels;
    const ramp = (from: number, to: number, value: number) => Math.min(1, Math.max(0, (value - from) / (to - from)));
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = [data[i]! / 255, data[i + 1]! / 255, data[i + 2]! / 255];
      const nebula = ramp(0.24, 0.4, b / (r + 0.01)) * ramp(-0.02, 0.04, b - g * 0.92) * ramp(0.15, 0.25, r);
      const orange = ramp(0.75, 0.9, r) * ramp(0.35, 0.5, g) * ramp(0.4, 0.55, 1 - b / (r + 0.01));
      const sun = ramp(0.86, 0.97, r) * ramp(0.68, 0.85, g);
      const deepBlue = ramp(0.1, 0.3, b - r) * ramp(0.75, 0.45, r + g * 0.5);
      const crystal = ramp(0.7, 0.9, b) * ramp(0.6, 0.8, g) * ramp(0.15, 0.4, b - r);
      const fiery = name === 'okibi';
      data[i] = 255 * (fiery ? Math.max(nebula, orange * 0.35) : deepBlue);
      data[i + 1] = 255 * (fiery ? Math.max(orange * 0.5, sun) : crystal);
      data[i + 2] = 0;
    }
    marks.context.putImageData(pixels, 0, 0);
    return [paint.canvas.toDataURL('image/webp', quality), marks.canvas.toDataURL('image/webp', 0.6)];
  }, { url, colorSize: detail.color, maskSize: MASK_SIZE, quality: detail.quality, name });
  writeFileSync(`${out}.webp`, Buffer.from(color!.split(',')[1]!, 'base64'));
  writeFileSync(`${out}-mask.webp`, Buffer.from(mask!.split(',')[1]!, 'base64'));
}

async function readPicture(page: Page, url: string, side: number): Promise<Uint8Array> {
  const data = await page.evaluate(async ({ url, side }) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const context = new OffscreenCanvas(side, side).getContext('2d')!;
    context.drawImage(image, 0, 0, side, side);
    const reader = new FileReader();
    reader.readAsDataURL(new Blob([context.getImageData(0, 0, side, side).data]));
    await new Promise((done) => reader.addEventListener('load', done));
    return reader.result as string;
  }, { url, side });
  return Buffer.from(data.split(',')[1]!, 'base64');
}

async function writePicture(page: Page, pixels: Uint8Array, side: number, path: string, { color, quality }: Detail): Promise<void> {
  const data = await page.evaluate(async ({ pixels, side, color, quality }) => {
    const bytes = Uint8ClampedArray.from(atob(pixels), (c) => c.charCodeAt(0));
    const image = await createImageBitmap(new ImageData(bytes, side, side));
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = color;
    const context = canvas.getContext('2d')!;
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, color, color);
    return canvas.toDataURL('image/webp', quality);
  }, { pixels: Buffer.from(pixels).toString('base64'), side, color, quality });
  writeFileSync(path, Buffer.from(data.split(',')[1]!, 'base64'));
}

const folder = 'packages/client/public/models';
mkdirSync(folder, { recursive: true });
const { geometry, picture } = readSource(source);
const { detail, base } = shape;
if (base) removeBase(geometry, base);
const reduced = await reduce(geometry, detail);
const small = detail.repaint ? unwrap(reduced, detail.color) : reduced;
const channel = process.env['BROWSER_CHANNEL'];
const browser = await chromium.launch(channel ? { channel } : {});
try {
  const page = await browser.newPage();
  if (detail.repaint) {
    const side = detail.color * 2;
    const pixels = repaint(small, geometry, await readPicture(page, picture, SOURCE_SIZE), SOURCE_SIZE, side);
    await writePicture(page, pixels, side, `${folder}/${name}.webp`, detail);
  } else await writeTextures(page, picture, `${folder}/${name}`, name, detail);
} finally {
  await browser.close();
}
pose(small, shape);
writeGlb(small, `${folder}/${name}.glb`);
