import type { ThreatId } from '@ryujin/sim';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const folder = new URL('../public/towers/', import.meta.url);
const KB = 1024;
const threats: ThreatId[] = ['horde', 'stampede', 'raid', 'siege'];
const heaviest = { 'towers.glb': 280, 'towers.webp': 400, 'towers-light.webp': 120 };
const WHOLE = 800;
const pictures = { 'towers.webp': 2048, 'towers-light.webp': 1024 };
const most = { foot: 700, storey: 450, crown: 700 };
const extras = ['den', 'fire', 'torch', 'banner'];
const partNames = threats.flatMap((id) => Object.keys(most).map((part) => `${id}-${part}`));

interface Gltf {
  accessors: { count: number }[];
  images?: unknown[];
  extensionsUsed?: string[];
  extensionsRequired?: string[];
  nodes: { name: string; mesh: number; extras?: { rise: number } }[];
  meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[];
}

function read(): Gltf {
  const bytes = readFileSync(new URL('towers.glb', folder));
  return JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString()) as Gltf;
}

const weightOf = (file: string): number => statSync(new URL(file, folder)).size / KB;

describe('the files of the towers', () => {
  it.each(Object.entries(heaviest))('%s weighs at most %i KB', (file, limit) => {
    expect(weightOf(file)).toBeLessThanOrEqual(limit);
  });

  it('weigh 800 KB together, with nothing else in the folder', () => {
    const files = readdirSync(folder);
    expect(files.sort()).toEqual(Object.keys(heaviest).sort());
    expect(files.reduce((sum, file) => sum + weightOf(file), 0)).toBeLessThanOrEqual(WHOLE);
  });

  it.each(Object.entries(pictures))('%s is %i pixels wide', (file, side) => {
    const bytes = readFileSync(new URL(file, folder));
    expect([bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff]).toEqual([side, side]);
  });

  it('stay in the cache of the browser as long as the other models', () => {
    const rules = readFileSync(new URL('../_headers', folder), 'utf8').replaceAll('\r', '');
    const cacheOf = (path: string): string | undefined => rules.split(`${path}\n`)[1]?.split('\n')[0];
    expect(cacheOf('/towers/*')).toContain('Cache-Control');
    expect(cacheOf('/towers/*')).toBe(cacheOf('/models/*'));
  });
});

describe('the parts of the towers', () => {
  it('are all there, light enough for sixty towers', () => {
    const { accessors, meshes, nodes } = read();
    expect(nodes.map(({ name }) => name).sort()).toEqual([...partNames, ...extras].sort());
    for (const { name, mesh } of nodes) {
      const triangles = meshes[mesh]!.primitives.reduce((sum, p) => sum + accessors[p.indices]!.count / 3, 0);
      expect(triangles, name).toBeLessThanOrEqual(name === 'den' ? 4000 : (most[name.split('-')[1] as keyof typeof most] ?? 160));
    }
  });

  it('say how high the next part stands', () => {
    const rises = read().nodes.filter(({ extras: own }) => own).map(({ name, extras: own }) => [name, own!.rise] as const);
    expect(rises.map(([name]) => name).sort()).toEqual([...partNames, 'den'].sort());
    for (const [name, rise] of rises) expect(rise, name).toBeGreaterThan(0.05);
  });

  it('carry their light in their pictures, so they need no normals', () => {
    for (const { primitives } of read().meshes) expect(primitives.map(({ attributes }) => Object.keys(attributes))).toEqual([['POSITION', 'TEXCOORD_0']]);
  });

  it('load under the security policy, which blocks blob downloads and WebAssembly', () => {
    expect(read().images ?? []).toEqual([]);
    expect(read().extensionsUsed).toEqual(['KHR_mesh_quantization']);
    expect(read().extensionsRequired).toEqual(['KHR_mesh_quantization']);
  });
});
