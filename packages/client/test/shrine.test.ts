import { rarities } from '@ryujin/sim';
import type { Rarity } from '@ryujin/sim';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ShrineDoors } from '../src/scene/shrine-doors.ts';
import { ShrineGlow } from '../src/scene/shrine-glow.ts';
import { ShrineSpirit } from '../src/scene/shrine-spirit.ts';
import { Shrine, frameOf, tones } from '../src/scene/shrine.ts';
import type { Target } from '../src/scene/shrine.ts';
import { flights } from '../src/ui/hatch-shots.ts';
import { shotAt } from '../src/ui/summon-shots.ts';
import type { Moment } from '../src/ui/summon-shots.ts';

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

  it('asks for its five files, and the wood, the seal and the dragon the game already has, once told to', async () => {
    const [model, picture] = [vi.mocked(GLTFLoader.prototype.loadAsync), vi.mocked(THREE.ImageBitmapLoader.prototype.loadAsync)];
    expect([...model.mock.calls, ...picture.mock.calls]).toEqual([]);
    await Shrine.load();
    const asked = [...model.mock.calls, ...picture.mock.calls].map(([url]) => url.replace(/^.*\/(summon|icons|souls)\//, ''));
    expect(asked.sort()).toEqual([...Object.keys(heaviest), 'cedar.webp', 'hatch/seal.webp', 'hatch/dragon.webp'].sort());
  });

  it('is refused whole when a picture or the model is missing', async () => {
    vi.mocked(THREE.ImageBitmapLoader.prototype.loadAsync).mockRejectedValueOnce(new Error('broken'));
    await expect(Shrine.load()).rejects.toThrow('broken');
    vi.mocked(GLTFLoader.prototype.loadAsync).mockResolvedValueOnce({ scene: new THREE.Group() } as never);
    await expect(Shrine.load()).rejects.toThrow('No mesh');
  });

  it('keeps the opening on its target from the screen to the gate, then leaves the gate behind for the summary', async () => {
    const shrine = await open();
    const climb = (time: number) => shotAt({ phase: 'climb', time, rarity: 'epic', isFirst: true }, false);
    shrine.update(climb(0), wide, front, 0);
    expectOpening(shrine.camera, screen, wide);
    shrine.update(climb(800), wide, front, 0);
    expectOpening(shrine.camera, screen, front);
    shrine.update(shotAt({ phase: 'haul', time: 0 }, false), wide, front, 0);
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
    const start = { ...shotAt({ phase: 'climb', time: 0, rarity: 'legendary', isFirst: false }, false), light: 1 };
    expect(start).toMatchObject({ from: null, to: null });
    shrine.update(start, wide, front, 0);
    expect(lights()).toEqual(dark);
    shrine.update({ ...start, from: 'rare', to: 'epic', blend: 0.5, tint: 1 }, wide, front, 0);
    for (const light of Object.values(lights())) expect(light).toBeGreaterThan(0);
    shrine.update({ ...start, tint: 1 }, wide, front, 0);
    expect(lights()).toEqual(dark);
  });

  it('moves closer to the gate once the seal is broken', async () => {
    const shrine = await open();
    shrine.update(shotAt({ phase: 'reveal', time: 0, rarity: 'rare' }, false), wide, front, 0);
    expectOpening(shrine.camera, screen, { ...front, width: front.width * 1.08 });
  });

  it('gives every picture back', async () => {
    const given = vi.spyOn(THREE.Texture.prototype, 'dispose');
    (await open()).release();
    expect(given).toHaveBeenCalledTimes(7);
  });

  it('survives a gate that is not laid out yet', async () => {
    const shrine = await open();
    const nowhere = { x: 0, y: 0, width: 0 };
    shrine.resize(0, 0);
    shrine.update(shotAt({ phase: 'rest', time: 0 }, false), nowhere, nowhere, 0);
    expect(shrine.camera.projectionMatrix.elements.every(Number.isFinite)).toBe(true);
    expect(shrine.camera.position.toArray().every(Number.isFinite)).toBe(true);
    shrine.update(shotAt({ phase: 'flight', time: 700, rarity: 'legendary', isFirst: true }, false), nowhere, nowhere, 0);
    shrine.scene.traverse((node) => {
      if (node instanceof THREE.Mesh || node instanceof THREE.Points) for (const { array } of Object.values((node.geometry as THREE.BufferGeometry).attributes)) expect((array as Float32Array).every(Number.isFinite)).toBe(true);
    });
  });
});

describe('the doors of the sanctuary', () => {
  const doors = new ShrineDoors(new THREE.Texture(), new THREE.Texture());
  const at = (moment: Moment) => {
    doors.update(shotAt(moment, false), new THREE.Color(), 0);
    doors.group.updateMatrixWorld(true);
  };
  const boxOf = (name: string) => new THREE.Box3().setFromObject(doors.group.getObjectByName(name)!, true);
  const seals = () => ['seal-left', 'seal-right'].map((name) => doors.group.getObjectByName(name)!.visible);
  const reveal = { phase: 'reveal', time: 2000, rarity: 'legendary' } as const;
  const rest = { phase: 'rest', time: 1000 } as const;

  it('are shut edge to edge on the summon screen', () => {
    at(rest);
    expect(Math.abs(boxOf('leaf-left').max.x)).toBeLessThan(0.01);
    expect(Math.abs(boxOf('leaf-right').min.x)).toBeLessThan(0.01);
    expect(boxOf('leaf-left').min.x).toBeLessThan(-1.03);
    expect(boxOf('leaf-right').max.x).toBeGreaterThan(1.03);
  });

  it('let a thread of light through at a knock', () => {
    at({ phase: 'climb', time: 2500, rarity: 'common', isFirst: true });
    expect(boxOf('leaf-right').min.x - boxOf('leaf-left').max.x).toBeGreaterThan(0.02);
    expect(boxOf('leaf-right').min.x - boxOf('leaf-left').max.x).toBeLessThan(0.3);
  });

  it('are wide open towards the player behind the dragon', () => {
    at(reveal);
    expect(boxOf('leaf-left').max.x).toBeLessThan(-0.75);
    expect(boxOf('leaf-right').min.x).toBeGreaterThan(0.75);
    expect(boxOf('leaf-left').max.z).toBeGreaterThan(0.95);
  });

  it('hang their seal again for the next summon', () => {
    at(rest);
    expect(seals()).toEqual([true, true]);
    at(reveal);
    expect(seals()).toEqual([false, false]);
    at({ phase: 'climb', time: 0, rarity: 'common', isFirst: false });
    expect(seals()).toEqual([true, true]);
  });

  it('keep their seal in the dark while the view comes back', () => {
    const seal = doors.group.getObjectByName('seal-left') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    const seen = (time: number) => {
      at({ phase: 'climb', time, rarity: 'common', isFirst: false });
      return seal.material.uniforms['uAlpha']!.value as number;
    };
    expect(seen(0)).toBe(0);
    expect(seen(200)).toBeCloseTo(0.5);
    expect(seen(400)).toBe(1);
  });

  it('cost a phone few drawings', () => {
    let drawings = 0;
    doors.group.traverse((node) => (drawings += Number(node instanceof THREE.Mesh)));
    expect(drawings).toBeLessThanOrEqual(10);
  });
});

describe('the dragon of light', () => {
  const spirit = new ShrineSpirit(new THREE.Texture());
  const eye = new THREE.Vector3(0, 1, 17.5);
  const fly = (time: number, rarity: Rarity = 'epic', phase: 'climb' | 'flight' | 'reveal' = 'flight') => spirit.update(shotAt({ phase, time, rarity, isFirst: true }, false).opening, new THREE.Color(), eye);
  const body = () => [...(spirit.group.children[0] as THREE.Mesh<THREE.BufferGeometry>).geometry.getAttribute('position').array];

  it('waits behind the doors, then leaves its place to the portrait', () => {
    fly(7499, 'epic', 'climb');
    expect(spirit.group.visible).toBe(false);
    fly(100);
    expect(spirit.group.visible).toBe(true);
    fly(300, 'epic', 'reveal');
    expect(spirit.group.visible).toBe(false);
  });

  it('comes out of the gate and ends in front of it', () => {
    for (const rarity of rarities) {
      fly(1, rarity);
      expect(body().at(-1)).toBeLessThan(0);
      fly(flights[rarity], rarity);
      expect(body().at(-1)).toBeGreaterThan(1);
    }
  });

  it('passes close to the player without filling the screen, whatever the distance of the view', () => {
    for (const distance of [10.1, 13, 16.2]) {
      const near = new THREE.Vector3(0, 1, distance);
      const closest = Math.max(...Array.from({ length: flights.legendary / 50 }, (_, i) => {
        spirit.update(shotAt({ phase: 'flight', time: i * 50, rarity: 'legendary', isFirst: true }, false).opening, new THREE.Color(), near);
        return Math.max(...body().filter((_, at) => at % 3 === 2));
      }));
      expect((distance - closest) / distance).toBeGreaterThan(0.42);
      expect((distance - closest) / distance).toBeLessThan(0.52);
    }
  });

  it('keeps no memory of the picture before', () => {
    fly(900);
    const before = body();
    fly(200, 'legendary');
    fly(900);
    expect(body()).toEqual(before);
    expect(before.every(Number.isFinite)).toBe(true);
  });
});

describe('the light of the sanctuary', () => {
  const glow = new ShrineGlow();
  const lit = (moment: Moment) => {
    glow.update(shotAt(moment, false), new THREE.Color(), 0);
    return glow.group.children.filter((node) => node.visible).map(({ name }) => name);
  };
  const reveal = (rarity: Rarity) => ({ phase: 'reveal', time: 0, rarity }) as const;

  it('raises a column for a legendary only', () => {
    for (const rarity of rarities) expect(lit(reveal(rarity)).includes('column')).toBe(rarity === 'legendary');
  });

  it('leaves only the pale thread between the doors at rest, even after a dragon', () => {
    lit(reveal('legendary'));
    expect(lit({ phase: 'rest', time: 0 })).toEqual(['thread']);
    expect(lit({ phase: 'climb', time: 0, rarity: 'epic', isFirst: false })).toEqual(['thread']);
  });

  it('goes out on the summary', () => {
    expect(lit({ phase: 'haul', time: 0 })).toEqual([]);
  });
});

it('lights the stone with the colours the page gives to each rarity', () => {
  const style = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  const toneOf = (rarity: string): string | undefined => new RegExp(`\\[data-rarity='${rarity}'\\] \\{ --tone: (#\\w+)`).exec(style)?.[1];
  expect(tones).toEqual(Object.fromEntries(rarities.map((rarity) => [rarity, toneOf(rarity)])));
});
