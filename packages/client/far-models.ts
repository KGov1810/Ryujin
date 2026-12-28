import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { MeshoptSimplifier } from 'meshoptimizer';
import type { Plugin } from 'vite';

export const FAR_TRIANGLES = 5000;

const FOLDER = 'models';
const FAR = 'far';
const HEADER = 12;
const CHUNK = 8;
const JSON_CHUNK = 0x4e4f534a;
const BINARY_CHUNK = 0x004e4942;
const BYTE = 5120;
const FLOAT = 5126;
const UNSIGNED_SHORT = 5123;
const WIDTHS = { [BYTE]: 1, [UNSIGNED_SHORT]: 2, [FLOAT]: 4 };
const LOYALTY = { paint: [1, 1], shade: [0.3, 0.3, 0.3] };

interface Accessor {
  bufferView: number;
  byteOffset?: number;
  componentType: typeof BYTE | typeof UNSIGNED_SHORT | typeof FLOAT;
  count: number;
  type: string;
}

interface Primitive {
  attributes: { POSITION: number; NORMAL: number; TEXCOORD_0: number };
  indices: number;
}

interface Gltf {
  accessors: Accessor[];
  bufferViews: { buffer: number; byteOffset?: number; byteLength: number; byteStride?: number }[];
  buffers: { byteLength: number }[];
  meshes: { name?: string; primitives: [Primitive] }[];
  nodes: { name?: string; mesh?: number }[];
  scenes: [{ nodes: number[] }];
}

function padded(bytes: Buffer, filler: number): Buffer {
  return Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4, filler)]);
}

function chunk(kind: number, bytes: Buffer): Buffer {
  const head = Buffer.alloc(CHUNK);
  head.writeUInt32LE(bytes.length, 0);
  head.writeUInt32LE(kind, 4);
  return Buffer.concat([head, bytes]);
}

function valuesOf({ accessors, bufferViews }: Gltf, binary: Buffer, which: number, size: number): Float32Array {
  const { bufferView, byteOffset = 0, componentType, count } = accessors[which]!;
  const { byteOffset: start = 0, byteStride } = bufferViews[bufferView]!;
  const width = WIDTHS[componentType];
  const stride = byteStride ?? width * size;
  const values = new Float32Array(count * size);
  for (let i = 0; i < count; i++) {
    for (let n = 0; n < size; n++) {
      const at = start + byteOffset + i * stride + n * width;
      values[i * size + n] = componentType === FLOAT ? binary.readFloatLE(at) : componentType === BYTE ? binary.readInt8(at) / 0x7f : binary.readUInt16LE(at) / 0xffff;
    }
  }
  return values;
}

function trianglesOf(gltf: Gltf, binary: Buffer, which: number): Uint32Array {
  const { bufferView, byteOffset = 0, componentType, count } = gltf.accessors[which]!;
  const start = (gltf.bufferViews[bufferView]!.byteOffset ?? 0) + byteOffset;
  return Uint32Array.from({ length: count }, (_, i) => (componentType === UNSIGNED_SHORT ? binary.readUInt16LE(start + i * 2) : binary.readUInt32LE(start + i * 4)));
}

export async function addFarModel(bytes: Buffer): Promise<Buffer> {
  const length = bytes.readUInt32LE(HEADER);
  const gltf = JSON.parse(bytes.subarray(HEADER + CHUNK, HEADER + CHUNK + length).toString()) as Gltf;
  const binary = bytes.subarray(HEADER + 2 * CHUNK + length);
  const [near] = gltf.meshes[0]!.primitives;
  const triangles = trianglesOf(gltf, binary, near.indices);
  if (gltf.meshes.length > 1 || triangles.length <= FAR_TRIANGLES * 3) return bytes;
  await MeshoptSimplifier.ready;
  const place = valuesOf(gltf, binary, near.attributes.POSITION, 3);
  const paint = valuesOf(gltf, binary, near.attributes.TEXCOORD_0, 2);
  const shade = valuesOf(gltf, binary, near.attributes.NORMAL, 3);
  const looks = Float32Array.from({ length: (place.length / 3) * 5 }, (_, i) => (i % 5 < 2 ? paint[Math.floor(i / 5) * 2 + (i % 5)]! : shade[Math.floor(i / 5) * 3 + (i % 5) - 2]!));
  const [kept] = MeshoptSimplifier.simplifyWithAttributes(triangles, place, 3, looks, 5, [...LOYALTY.paint, ...LOYALTY.shade], null, FAR_TRIANGLES * 3, 1, ['Permissive', 'Prune']);
  const added = Buffer.from(Uint16Array.from(kept).buffer);
  const before = padded(binary, 0);
  const whole = Buffer.concat([before, padded(added, 0)]);
  gltf.bufferViews.push({ buffer: 0, byteOffset: before.length, byteLength: added.length });
  gltf.accessors.push({ bufferView: gltf.bufferViews.length - 1, componentType: UNSIGNED_SHORT, count: kept.length, type: 'SCALAR' });
  gltf.meshes.push({ name: FAR, primitives: [{ ...near, indices: gltf.accessors.length - 1 }] });
  gltf.nodes.push({ name: FAR, mesh: gltf.meshes.length - 1 });
  gltf.scenes[0].nodes.push(gltf.nodes.length - 1);
  gltf.buffers[0]!.byteLength = whole.length;
  const parts = [chunk(JSON_CHUNK, padded(Buffer.from(JSON.stringify(gltf)), 0x20)), chunk(BINARY_CHUNK, whole)];
  const header = Buffer.from(bytes.subarray(0, HEADER));
  header.writeUInt32LE(HEADER + parts.reduce((sum, part) => sum + part.length, 0), 8);
  return Buffer.concat([header, ...parts]);
}

export function farModels(): Plugin {
  let folder = '';
  return {
    name: 'far-models',
    apply: 'build',
    configResolved({ root, build }) {
      folder = join(resolve(root, build.outDir), FOLDER);
    },
    async writeBundle() {
      for (const name of readdirSync(folder).filter((file) => file.endsWith('.glb'))) {
        const path = join(folder, name);
        writeFileSync(path, await addFarModel(readFileSync(path)));
      }
    },
  };
}
