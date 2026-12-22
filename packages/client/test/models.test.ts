import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const folder = new URL('../public/models/', import.meta.url);
const files = readdirSync(folder);
const KB = 1024;
const TOTAL_BYTES = 3 * KB * KB;
const dragon = { triangles: 15_000, bytes: 700 * KB, pictures: ['', '-mask'] };
const hunter = { triangles: 1500, bytes: 66 * KB, pictures: [''] };
const hound = { ...hunter, triangles: 600 };
const giant = { ...hunter, triangles: 3000, bytes: 140 * KB };
const models = [
  ...['okibi', 'shizuku', 'hibana'].map((name) => ({ name, ...dragon })),
  ...['soldier', 'runner', 'bearer', 'healer'].map((name) => ({ name, ...hunter })),
  { name: 'swarm', ...hound },
  { name: 'colossus', ...giant },
];

interface Gltf {
  accessors: { count: number }[];
  images?: unknown[];
  extensionsRequired?: string[];
  meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[];
}

function read(name: string): Gltf {
  const bytes = readFileSync(new URL(`${name}.glb`, folder));
  return JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString()) as Gltf;
}

it('fits the download budget', () => {
  expect(files.reduce((sum, file) => sum + statSync(new URL(file, folder)).size, 0)).toBeLessThan(TOTAL_BYTES);
});

describe.each(models)('$name model', ({ name, triangles: most, bytes: heaviest, pictures }) => {
  it('is light enough for a phone', () => {
    const triangles = read(name).meshes.flatMap((m) => m.primitives).reduce((sum, p) => sum + read(name).accessors[p.indices]!.count / 3, 0);
    expect(triangles).toBeGreaterThan(most / 2);
    expect(triangles).toBeLessThanOrEqual(most);
    const bytes = files.filter((file) => file.startsWith(`${name}.`) || file.startsWith(`${name}-`)).reduce((sum, file) => sum + statSync(new URL(file, folder)).size, 0);
    expect(bytes).toBeLessThanOrEqual(heaviest);
  });

  it('can be shaded and textured', () => {
    for (const { attributes } of read(name).meshes.flatMap((m) => m.primitives)) expect(Object.keys(attributes).sort()).toEqual(['NORMAL', 'POSITION', 'TEXCOORD_0']);
    expect(files.filter((file) => file.startsWith(name) && file.endsWith('.webp')).sort()).toEqual(pictures.map((part) => `${name}${part}.webp`).sort());
  });

  it('loads under the security policy, which blocks blob downloads and WebAssembly', () => {
    expect(read(name).images ?? []).toEqual([]);
    expect(read(name).extensionsRequired ?? []).toEqual(['KHR_mesh_quantization']);
  });
});
