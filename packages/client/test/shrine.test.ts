import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const folder = new URL('../public/summon/', import.meta.url);
const KB = 1024;
const heaviest = { 'shrine.glb': 240, 'shrine.webp': 320, 'shrine-light.webp': 90, 'sky.webp': 90, 'clouds.webp': 60 };
const MOST_TRIANGLES = 14_000;
const WHOLE = 800;

interface Gltf {
  accessors: { count: number }[];
  images?: unknown[];
  extensionsRequired?: string[];
  meshes: { name?: string; primitives: { attributes: Record<string, number>; indices: number }[] }[];
}

function read(): Gltf {
  const bytes = readFileSync(new URL('shrine.glb', folder));
  return JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString()) as Gltf;
}

const weightOf = (file: string): number => statSync(new URL(file, folder)).size / KB;

describe('the files of the sanctuary', () => {
  it.each(Object.entries(heaviest))('%s weighs at most %i KB', (file, most) => {
    expect(weightOf(file)).toBeLessThanOrEqual(most);
  });

  it('weigh 800 KB together, with nothing else in the folder', () => {
    const files = readdirSync(folder);
    expect(files.sort()).toEqual(Object.keys(heaviest).sort());
    expect(files.reduce((sum, file) => sum + weightOf(file), 0)).toBeLessThanOrEqual(WHOLE);
  });

  it('stay in the cache of the browser as long as the other models', () => {
    const rules = readFileSync(new URL('../_headers', folder), 'utf8').replaceAll('\r', '');
    const cacheOf = (path: string): string | undefined => rules.split(`${path}\n`)[1]?.split('\n')[0];
    expect(cacheOf('/summon/*')).toContain('Cache-Control');
    expect(cacheOf('/summon/*')).toBe(cacheOf('/models/*'));
  });
});

describe('the sanctuary model', () => {
  it('is light enough for a phone', () => {
    const { accessors, meshes } = read();
    const triangles = meshes.flatMap((m) => m.primitives).reduce((sum, p) => sum + accessors[p.indices]!.count / 3, 0);
    expect(triangles).toBeGreaterThan(MOST_TRIANGLES / 4);
    expect(triangles).toBeLessThanOrEqual(MOST_TRIANGLES);
  });

  it('is one mesh that carries its light in its pictures, so it needs no normals', () => {
    const { meshes } = read();
    expect(meshes.map((m) => m.name)).toEqual(['shrine']);
    expect(meshes[0]!.primitives.map((p) => Object.keys(p.attributes))).toEqual([['POSITION', 'TEXCOORD_0']]);
  });

  it('loads under the security policy, which blocks blob downloads and WebAssembly', () => {
    expect(read().images ?? []).toEqual([]);
    expect(read().extensionsRequired ?? []).toEqual(['KHR_mesh_quantization']);
  });
});
