import { rarities } from '@ryujin/sim';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Shrine, frameOf, tones } from '../src/scene/shrine.ts';
import type { Target } from '../src/scene/shrine.ts';
import { shotAt } from '../src/ui/summon-shots.ts';

const folder = new URL('../public/summon/', import.meta.url);
const KB = 1024;
const heaviest = { 'shrine.glb': 240, 'shrine.webp': 320, 'shrine-light.webp': 90, 'sky.webp': 90, 'clouds.webp': 60 };
const MOST_TRIANGLES = 14_000;
const WHOLE = 800;
const pictures = {
  'shrine.webp': { width: 2048, height: 2048, hasAlpha: false },
  'shrine-light.webp': { width: 1024, height: 1024, hasAlpha: false },
  'sky.webp': { width: 3072, height: 1180, hasAlpha: false },
  'clouds.webp': { width: 1536, height: 389, hasAlpha: true },
};

interface Gltf {
  accessors: { count: number }[];
  images?: unknown[];
  extensionsUsed?: string[];
  extensionsRequired?: string[];
  meshes: { name?: string; primitives: { attributes: Record<string, number>; indices: number }[] }[];
}

function read(): Gltf {
  const bytes = readFileSync(new URL('shrine.glb', folder));
  return JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString()) as Gltf;
}

const weightOf = (file: string): number => statSync(new URL(file, folder)).size / KB;

function sizeOf(file: string): { width: number; height: number; hasAlpha: boolean } {
  const bytes = readFileSync(new URL(file, folder));
  const isExtended = bytes.toString('latin1', 12, 16) === 'VP8X';
  if (isExtended) return { width: bytes.readUIntLE(24, 3) + 1, height: bytes.readUIntLE(27, 3) + 1, hasAlpha: (bytes[20]! & 0x10) !== 0 };
  return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff, hasAlpha: false };
}

describe('the files of the sanctuary', () => {
  it.each(Object.entries(heaviest))('%s weighs at most %i KB', (file, most) => {
    expect(weightOf(file)).toBeLessThanOrEqual(most);
  });

  it('weigh 800 KB together, with nothing else in the folder', () => {
    const files = readdirSync(folder);
    expect(files.sort()).toEqual(Object.keys(heaviest).sort());
    expect(files.reduce((sum, file) => sum + weightOf(file), 0)).toBeLessThanOrEqual(WHOLE);
  });

  it.each(Object.entries(pictures))('%s keeps the size its shader counts on', (file, size) => {
    expect(sizeOf(file)).toEqual(size);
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
    expect(read().extensionsUsed ?? []).toEqual(['KHR_mesh_quantization']);
  });
});

const screens = [
  { width: 390, height: 844, target: { x: 140, y: 296, width: 92 } },
  { width: 320, height: 568, target: { x: 190, y: 210, width: 108 } },
  { width: 852, height: 393, target: { x: 610, y: 150, width: 71 } },
];

function pixelOf(point: THREE.Vector3, camera: THREE.PerspectiveCamera, { width, height }: { width: number; height: number }): { x: number; y: number } {
  const { x, y } = point.project(camera);
  return { x: ((x + 1) / 2) * width, y: ((1 - y) / 2) * height };
}

function expectOpening(camera: THREE.PerspectiveCamera, screen: { width: number; height: number }, target: Target): void {
  camera.updateMatrixWorld();
  const [centre, left, right] = [0, -1, 1].map((x) => pixelOf(new THREE.Vector3(x, 0, 0), camera, screen)) as [Target, Target, Target];
  expect(Math.abs(centre.x - target.x)).toBeLessThan(0.5);
  expect(Math.abs(centre.y - target.y)).toBeLessThan(0.5);
  expect(Math.abs(right.x - left.x - target.width)).toBeLessThan(0.5);
}

describe('the frame of the camera', () => {
  it.each(screens)('puts the opening on its target in $width x $height', ({ target, ...screen }) => {
    for (const height of [1, 1.3]) {
      const { distance, shiftX, shiftY } = frameOf(target, screen, height);
      const camera = new THREE.PerspectiveCamera(35, screen.width / screen.height, 0.1, 200);
      camera.position.set(0, height, distance);
      camera.setViewOffset(screen.width, screen.height, shiftX, shiftY, screen.width, screen.height);
      expectOpening(camera, screen, target);
    }
  });
});

describe('the sanctuary on screen', () => {
  const screen = { width: 390, height: 844 };
  const wide = { x: 195, y: 296, width: 92 };
  const front = { x: 205, y: 380, width: 153 };

  beforeEach(() => {
    const scene = new THREE.Group().add(new THREE.Mesh());
    vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue({ scene } as never);
    vi.spyOn(THREE.ImageBitmapLoader.prototype, 'loadAsync').mockResolvedValue({} as never);
  });
  afterEach(() => void vi.restoreAllMocks());

  async function open(): Promise<Shrine> {
    const shrine = await Shrine.load();
    shrine.resize(screen.width, screen.height);
    return shrine;
  }

  it('asks for its five files, once told to', async () => {
    const [model, picture] = [vi.mocked(GLTFLoader.prototype.loadAsync), vi.mocked(THREE.ImageBitmapLoader.prototype.loadAsync)];
    expect([...model.mock.calls, ...picture.mock.calls]).toEqual([]);
    await Shrine.load();
    const asked = [...model.mock.calls, ...picture.mock.calls].map(([url]) => url.replace('./summon/', ''));
    expect(asked.sort()).toEqual(Object.keys(heaviest).sort());
  });

  it('is refused whole when a picture or the model is missing', async () => {
    vi.mocked(THREE.ImageBitmapLoader.prototype.loadAsync).mockRejectedValueOnce(new Error('broken'));
    await expect(Shrine.load()).rejects.toThrow('broken');
    vi.mocked(GLTFLoader.prototype.loadAsync).mockResolvedValueOnce({ scene: new THREE.Group() } as never);
    await expect(Shrine.load()).rejects.toThrow('No mesh');
  });

  it('keeps the opening on its target from the screen to the gate, then while the camera walks through', async () => {
    const shrine = await open();
    const climb = (time: number) => shotAt({ phase: 'climb', time, rarity: 'epic', isFirst: true }, false);
    shrine.update(climb(0), wide, front, 0);
    expectOpening(shrine.camera, screen, wide);
    shrine.update(climb(800), wide, front, 0);
    expectOpening(shrine.camera, screen, front);
    const reveal = (time: number) => shotAt({ phase: 'reveal', time, rarity: 'epic' }, false);
    shrine.update(reveal(400), wide, front, 0);
    shrine.camera.updateMatrixWorld();
    const { x, y } = pixelOf(new THREE.Vector3(), shrine.camera, screen);
    expect(Math.abs(x - front.x)).toBeLessThan(0.5);
    expect(Math.abs(y - front.y)).toBeLessThan(0.5);
    shrine.update(reveal(620), wide, front, 0);
    expect(shrine.camera.position.z).toBe(-4);
  });

  it('shows no colour before the first light, nor the colour of the dragon before after a skip', async () => {
    const shrine = await open();
    const lights = (): Record<string, number> => {
      const found: Record<string, number> = {};
      shrine.scene.traverse((node) => {
        if (!(node instanceof THREE.Mesh) || !(node.material instanceof THREE.ShaderMaterial)) return;
        const { uGate, uGlow, uTint } = node.material.uniforms;
        if (uGate) found['gate'] = Math.max(...(uGate.value as THREE.Color).toArray());
        if (uGlow) found['glow'] = uGlow.value as number;
        if (uTint) found['tint'] = uTint.value as number;
      });
      return found;
    };
    const dark = { gate: 0, glow: 0, tint: 0 };
    const start = shotAt({ phase: 'climb', time: 0, rarity: 'legendary', isFirst: false }, false);
    expect(start).toMatchObject({ from: null, to: null, light: 1 });
    shrine.update(start, wide, front, 0);
    expect(lights()).toEqual(dark);
    shrine.update({ ...start, from: 'rare', to: 'epic', blend: 0.5, tint: 1 }, wide, front, 0);
    for (const light of Object.values(lights())) expect(light).toBeGreaterThan(0);
    shrine.update({ ...start, tint: 1 }, wide, front, 0);
    expect(lights()).toEqual(dark);
  });

  it('survives a gate that is not laid out yet', async () => {
    const shrine = await open();
    const nowhere = { x: 0, y: 0, width: 0 };
    shrine.resize(0, 0);
    shrine.update(shotAt({ phase: 'rest', time: 0 }, false), nowhere, nowhere, 0);
    expect(shrine.camera.projectionMatrix.elements.every(Number.isFinite)).toBe(true);
    expect(shrine.camera.position.toArray().every(Number.isFinite)).toBe(true);
  });
});

it('lights the stone with the colours the page gives to each rarity', () => {
  const style = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  const toneOf = (rarity: string): string | undefined => new RegExp(`\\[data-rarity='${rarity}'\\] \\{ --tone: (#\\w+)`).exec(style)?.[1];
  expect(tones).toEqual(Object.fromEntries(rarities.map((rarity) => [rarity, toneOf(rarity)])));
});
