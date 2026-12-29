import type { ThreatId } from '@ryujin/sim';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { discard } from '../src/scene/decor.ts';
import { floorsOf, heightOf, piecesOf, towerAt } from '../src/scene/stands.ts';
import type { PartName, Stand, TowerId } from '../src/scene/stands.ts';
import { TowerKit } from '../src/scene/towers.ts';
import { hexToWorld } from '../src/scene/units.ts';

const folder = new URL('../public/towers/', import.meta.url);
const KB = 1024;
const threats: ThreatId[] = ['horde', 'stampede', 'raid', 'siege'];
const heaviest = { 'towers.glb': 280, 'towers.webp': 400, 'towers-light.webp': 120, 'pagoda.glb': 25, 'pagoda.webp': 135, 'pagoda-light.webp': 20 };
const WHOLE = 800;
const pictures = { 'towers.webp': 2048, 'towers-light.webp': 1024, 'pagoda.webp': 1024, 'pagoda-light.webp': 512 };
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

const CAMERA_TILT = 0.84;
const towerIds: TowerId[] = [...threats, 'den'];
const rises = new Map(read().nodes.flatMap(({ name, extras: own }) => (own ? [[name as PartName, own.rise] as const] : [])));
const standOf = (own: Partial<Stand> = {}): Stand => ({ hex: { q: 0, r: 0 }, tower: 'siege', floors: 2, glow: '#ffd84a', isWon: false, hasRule: false, ...own });
const partsOf = (own: Partial<Stand>): PartName[] => piecesOf(standOf(own), rises).map(({ part }) => part);
const towards = new THREE.Vector3(0, -Math.sin(CAMERA_TILT), -Math.cos(CAMERA_TILT));
const rayTo = (point: THREE.Vector3): THREE.Ray => new THREE.Ray(point.clone().addScaledVector(towards, -19), towards.clone());

describe('a tower', () => {
  it.each([[1, 1], [4, 1], [5, 2], [11, 2], [12, 3], [24, 3], [25, 4], [44, 4], [45, 5], [300, 5]])('of difficulty %i has %i floors', (difficulty, floors) => {
    expect(floorsOf(difficulty)).toBe(floors);
  });

  it('is one foot, the floors between, and one crown', () => {
    expect(partsOf({ floors: 1 })).toEqual(['siege-foot', 'siege-crown']);
    expect(partsOf({ floors: 4 })).toEqual(['siege-foot', 'siege-storey', 'siege-storey', 'siege-storey', 'siege-crown']);
  });

  it('carries a fire and a banner once won, two torches under a rule', () => {
    expect(partsOf({ isWon: true })).toEqual(expect.arrayContaining(['fire', 'banner']));
    expect(partsOf({ hasRule: true }).filter((part) => part === 'torch')).toHaveLength(2);
    expect(partsOf({ isWon: true, hasRule: true })).not.toContain('torch');
  });

  it('grows with its floors, except a den', () => {
    for (const tower of threats) for (const floors of [2, 3, 4, 5]) expect(heightOf(standOf({ tower, floors }), rises), `${tower} ${floors}`).toBeGreaterThan(heightOf(standOf({ tower, floors: floors - 1 }), rises));
    expect(heightOf(standOf({ tower: 'den', floors: 1 }), rises)).toBe(heightOf(standOf({ tower: 'den', floors: 5 }), rises));
  });

  it('never hides the middle of a place behind it', () => {
    for (const tower of towerIds) for (const floors of [1, 2, 3, 4, 5]) expect(heightOf(standOf({ tower, floors }), rises)).toBeLessThan(1.6);
  });
});

it('leaves more room between two towers than the width of one', () => {
  const [left, right] = [standOf({ hex: { q: 0, r: 0 } }), standOf({ hex: { q: 1, r: 0 } })];
  const apart = hexToWorld(right.hex).x - hexToWorld(left.hex).x;
  const touched = Array.from({ length: 200 }, (_, i) => towerAt(rayTo(new THREE.Vector3((i / 200) * apart, 0.1, -0.05)), [left, right], rises));
  expect(touched.filter((stand) => stand === null).length).toBeGreaterThan(touched.filter((stand) => stand !== null).length);
});

describe('a finger on the map', () => {
  const raid = standOf({ tower: 'raid', floors: 3 });
  const roof = new THREE.Vector3(0, heightOf(raid, rises) * 0.8, -0.16 * heightOf(raid, rises) * 0.8);

  it('finds the roof under it', () => {
    expect(towerAt(rayTo(roof), [raid], rises)?.hex).toEqual(raid.hex);
    expect(towerAt(rayTo(roof), [], rises)).toBeNull();
    expect(towerAt(rayTo(hexToWorld({ q: 1, r: 0 })), [raid], rises)).toBeNull();
  });

  it('passes beside the narrow top of a tall tower', () => {
    const tall = standOf({ floors: 5 });
    const top = heightOf(tall, rises) * 0.92;
    const beside = (x: number): THREE.Vector3 => new THREE.Vector3(x, top, -0.05 - 0.16 * top);
    expect(towerAt(rayTo(beside(0)), [tall], rises)?.hex).toEqual(tall.hex);
    expect(towerAt(rayTo(beside(0.45)), [tall], rises)).toBeNull();
  });

  it('finds the nearest of two towers', () => {
    const behind = standOf({ hex: { q: 1, r: -2 }, tower: 'siege' });
    expect(towerAt(rayTo(hexToWorld(behind.hex, 0.2)), [behind, raid], rises)?.hex).toEqual(behind.hex);
    expect(towerAt(rayTo(roof), [behind, raid], rises)?.hex).toEqual(raid.hex);
  });
});

describe('the kit', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('asks once for the files, and again after a failure', async () => {
    const ask = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockRejectedValue(new Error('offline'));
    vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockResolvedValue({} as never);
    await expect(Promise.all([TowerKit.load(), TowerKit.load()])).rejects.toThrow('offline');
    await expect(TowerKit.load()).rejects.toThrow('offline');
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('draws each kind of part once, and keeps it for the next map', async () => {
    const bytes = readFileSync(new URL('towers.glb', folder));
    const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, '');
    const kit = new TowerKit(scene, new THREE.Texture(), new THREE.Texture());
    expect([...kit.rises].sort()).toEqual([...rises].map(([name, rise]) => [name, rise]).sort());
    const series = kit.raise([standOf(), standOf({ hex: { q: 1, r: 0 }, floors: 3, glow: null }), standOf({ tower: 'den' })], new THREE.MeshBasicMaterial());
    expect(series.map(({ name, count }) => [name, count]).sort()).toEqual([['den', 1], ['siege-crown', 2], ['siege-foot', 2], ['siege-storey', 3]]);
    const color = new THREE.Color();
    series.find(({ name }) => name === 'siege-foot')!.getColorAt(1, color);
    expect(color.getHexString()).toBe('000000');
    const freed = vi.fn();
    series[0]!.geometry.addEventListener('dispose', freed);
    discard(series[0]!);
    expect(freed).not.toHaveBeenCalled();
    series[0]!.geometry.computeBoundingBox();
    expect(series[0]!.geometry.boundingBox!.getSize(new THREE.Vector3()).x).toBeGreaterThan(0.5);
  });
});
