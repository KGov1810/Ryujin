import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PieceShape } from '../src/scene/pieces.ts';
import { pieceShapes } from '../src/scene/pieces.ts';

vi.hoisted(() => vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) }));

const file = readFileSync(new URL('../public/effects/pieces.glb', import.meta.url));
const geometries = new Map<string, THREE.BufferGeometry>();
const rich: ReadonlySet<PieceShape> = new Set(['reaper', 'volcano', 'hand', 'lotus']);
const here = new THREE.Vector3(1, 0, 2);
let calm = false;

beforeAll(async () => {
  const { scene } = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer, '');
  scene.traverse((node) => {
    if (node instanceof THREE.Mesh) geometries.set(node.name, node.geometry as THREE.BufferGeometry);
  });
});

beforeEach(() => {
  vi.resetModules();
  vi.restoreAllMocks();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

async function openPieces(isFilled = true) {
  const { Pieces, growth } = await import('../src/scene/pieces.ts');
  const pieces = new Pieces();
  if (isFilled) pieces.fill(geometries);
  for (let i = 0; i < 2; i++) pieces.update(0.01);
  const meshOf = (shape: PieceShape) => pieces.object.children.find((child) => child.name === shape) as THREE.InstancedMesh<THREE.BufferGeometry>;
  const valuesOf = (shape: PieceShape, name: string, index = 0): number[] => {
    const { array, itemSize } = meshOf(shape).geometry.getAttribute(name);
    return [...array.slice(index * itemSize, (index + 1) * itemSize)];
  };
  return { pieces, growth, meshOf, valuesOf };
}

const smoothed = (glsl: string): ((...values: number[]) => number) => {
  const [, names, body] = /float \w+\((.*?)\) \{(.*)\}/s.exec(glsl)!;
  const run = new Function('clamp', 'max', ...names!.split(',').map((name) => name.trim().split(' ')[1]!), body!.replaceAll('float ', 'const ')) as (...values: unknown[]) => number;
  return (...values) => run(THREE.MathUtils.clamp, Math.max, ...values);
};

describe('the file', () => {
  it('is light and holds every shape', () => {
    expect(file.length).toBeLessThanOrEqual(650 * 1024);
    expect([...geometries.keys()].sort()).toEqual([...pieceShapes].sort());
  });

  it.each(pieceShapes)('keeps %s small, coloured and standing on the ground', (shape) => {
    const geometry = geometries.get(shape)!;
    expect(geometry.index!.count / 3).toBeLessThanOrEqual(rich.has(shape) ? 2500 : 400);
    expect(Object.keys(geometry.attributes).sort()).toEqual(['_glow', 'color', 'normal', 'position']);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    expect(min.y).toBeCloseTo(0, 3);
    expect(Math.min(...[max.y, max.x - min.x, max.z - min.z].map((side) => Math.abs(side - 1)))).toBeLessThan(0.001);
    const colors = geometry.getAttribute('color');
    expect(new Set(Array.from({ length: colors.count }, (_, i) => [colors.getX(i), colors.getY(i), colors.getZ(i)].map((part) => part.toFixed(2)).join())).size).toBeGreaterThan(4);
  });
});

it('shows nothing before the file is there', async () => {
  const { pieces } = await openPieces(false);
  expect(() => pieces.show('column', here, { size: 1, span: 1 })).not.toThrow();
  pieces.update(0.1);
  expect([pieces.object.children.length, pieces.object.visible]).toEqual([0, false]);
});

it('draws all pieces of one shape together', async () => {
  const { pieces, meshOf } = await openPieces();
  for (let i = 0; i < 3; i++) pieces.show('grave', here, { size: 1, span: 1 });
  pieces.update(0.1);
  expect(pieces.object.children.filter((child) => child.visible)).toEqual([meshOf('grave')]);
  expect(meshOf('grave').count).toBe(3);
});

it('casts one shadow drawing per shape, as many as there are pieces', async () => {
  const { pieces, meshOf } = await openPieces();
  for (let i = 0; i < 3; i++) pieces.show('grave', here, { size: 1, span: 1 });
  const mesh = meshOf('grave');
  const [shadow, ...others] = mesh.children as THREE.InstancedMesh[];
  shadow!.onBeforeRender(...([] as unknown as Parameters<THREE.Object3D['onBeforeRender']>));
  expect([others.length, shadow!.count, shadow!.geometry === mesh.geometry, shadow!.instanceMatrix === mesh.instanceMatrix]).toEqual([0, 3, true, true]);
});

it('spares the drawing of a shadow nobody would see', async () => {
  const { pieces, meshOf } = await openPieces();
  pieces.show('leaf', here, { size: 1, span: 1 });
  expect(meshOf('leaf').children).toHaveLength(0);
});

it('gives the place of a finished piece to the next one', async () => {
  const { pieces, meshOf } = await openPieces();
  pieces.show('star', here, { size: 1, span: 0.2 });
  pieces.show('star', here, { size: 1, span: 5 });
  pieces.update(0.3);
  pieces.show('star', here, { size: 1, span: 1 });
  expect(meshOf('star').count).toBe(2);
});

it('replaces the oldest piece when there is no room left', async () => {
  const { pieces, meshOf } = await openPieces();
  pieces.show('tuft', here, { size: 1, span: 9 });
  const room = meshOf('tuft').instanceMatrix.count;
  for (let i = 1; i < room; i++) {
    pieces.update(0.01);
    pieces.show('tuft', here, { size: 1, span: 9 });
  }
  pieces.show('tuft', new THREE.Vector3(7, 0, 0), { size: 1, span: 9 });
  const place = new THREE.Matrix4();
  meshOf('tuft').getMatrixAt(0, place);
  expect(new THREE.Vector3().setFromMatrixPosition(place).x).toBe(7);
  expect(meshOf('tuft').count).toBe(room);
});

it('leaves nothing to draw once every piece is over', async () => {
  const { pieces } = await openPieces();
  for (const shape of pieceShapes) pieces.show(shape, here, { size: 1, span: 0.5 });
  pieces.update(0.4);
  expect(pieces.object.visible).toBe(true);
  pieces.update(0.2);
  expect(pieces.object.visible).toBe(false);
  expect(pieces.object.children.filter((child) => child.visible)).toEqual([]);
});

it('grows a piece from nothing to its full size, then back', async () => {
  const { growth } = await openPieces();
  const sizeAt = smoothed(growth);
  expect(sizeAt(0, 0.2, 0.1)).toBeCloseTo(0);
  expect(sizeAt(0.05, 0.2, 0.1)).toBeGreaterThan(0.1);
  for (const age of [0.2, 0.5, 0.9]) expect(sizeAt(age, 0.2, 0.1)).toBeCloseTo(1);
  expect(sizeAt(1, 0.2, 0.1)).toBe(0);
  [0, 1, 0].forEach((size, i) => expect(sizeAt([0, 0.99, 1][i]!, 0, 0)).toBeCloseTo(size));
});

it('tumbles the torn plates in flight and flaps the wings of the birds', async () => {
  const { pieces, valuesOf } = await openPieces();
  const from = new THREE.Vector3(4, 3, 0);
  for (const shape of ['plate', 'slab', 'peel', 'feather', 'pane'] as const) {
    pieces.show(shape, here, { size: 1, span: 1, from });
    expect(valuesOf(shape, 'aSway')[3], shape).toBeGreaterThan(0);
  }
  for (const shape of ['crow', 'swallow', 'firefly'] as const) {
    pieces.show(shape, here, { size: 1, span: 1, from, sway: 0.4 });
    expect(valuesOf(shape, 'aSway')[1], shape).toBeCloseTo(0.4);
  }
});

it('stays finite with strange values', async () => {
  const { pieces, meshOf, valuesOf } = await openPieces();
  pieces.show('block', here, { size: new THREE.Vector3(1, 0, 1), span: 1, turn: Number.NaN, from: here.clone() });
  const values = [...meshOf('block').instanceMatrix.array.slice(0, 16), ...['aLife', 'aPath', 'aSway'].flatMap((name) => valuesOf('block', name))];
  expect(values.every(Number.isFinite)).toBe(true);
});

it('neither flies nor sways with reduced motion', async () => {
  const { pieces, meshOf, valuesOf } = await openPieces();
  const style = { size: 1, span: 1, from: new THREE.Vector3(4, 3, 0), sway: 0.2 };
  pieces.show('leaf', here, style);
  calm = true;
  pieces.show('leaf', here, style);
  const moves = (index: number): boolean => [...valuesOf('leaf', 'aPath', index), ...valuesOf('leaf', 'aSway', index)].some((value) => value !== 0);
  expect([moves(0), moves(1)]).toEqual([true, false]);
  expect(meshOf('leaf').count).toBe(2);
});

it('leans a piece, lets it pivot on its foot, and holds the last angle with reduced motion', async () => {
  const { pieces, meshOf, valuesOf } = await openPieces();
  const way = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0));
  const from = here.clone().add(new THREE.Vector3(0, 2, 0));
  pieces.show('column', here, { size: 1, span: 1 });
  pieces.show('column', here, { size: 2, span: 1, way, from, tilt: { from: -1, to: 0.5, start: 0.1, end: 0.4 } });
  const placed = new THREE.Matrix4();
  meshOf('column').getMatrixAt(1, placed);
  const top = new THREE.Vector3(0, 1, 0).applyMatrix4(placed);
  expect([top.x, top.y, top.z].map((side) => Number(side.toFixed(5)))).toEqual([here.x + 2, here.y, here.z]);
  const path = new THREE.Vector3(...valuesOf('column', 'aPath', 1).slice(0, 3)).applyMatrix4(placed);
  expect(path.distanceTo(from)).toBeLessThan(1e-5);
  const rounded = (index: number): number[] => valuesOf('column', 'aTilt', index).map((value) => Number(value.toFixed(3)));
  expect(rounded(0).slice(0, 2)).toEqual([0, 0]);
  expect(rounded(1)).toEqual([-1, 0.5, 0.1, 0.4]);
  calm = true;
  pieces.show('column', here, { size: 1, span: 1, tilt: { from: -1, to: 0.5 } });
  expect(rounded(2).slice(0, 2)).toEqual([0.5, 0.5]);
});

describe('loading', () => {
  const picture = () => vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync');
  const model = () => vi.spyOn(GLTFLoader.prototype, 'loadAsync');
  const scene = () => new THREE.Group().add(...[...geometries].map(([name, geometry]) => Object.assign(new THREE.Mesh(geometry), { name })));

  async function load() {
    const { Effects } = await import('../src/scene/effects.ts');
    const effects = new Effects();
    const paint = vi.spyOn(effects.rings, 'paint').mockImplementation(() => undefined);
    const fill = vi.spyOn(effects.pieces, 'fill');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await effects.load();
    return { paint, fill, warn };
  }

  it('keeps the pieces when the picture is missing', async () => {
    picture().mockRejectedValue(new Error('offline'));
    model().mockResolvedValue({ scene: scene() } as never);
    const { paint, fill, warn } = await load();
    expect([paint, fill, warn].map((spy) => spy.mock.calls.length)).toEqual([0, 1, 1]);
    expect(fill.mock.calls[0]![0].size).toBe(pieceShapes.length);
  });

  it('keeps the picture when the pieces are missing', async () => {
    picture().mockResolvedValue(new THREE.Texture<HTMLImageElement>());
    model().mockRejectedValue(new Error('offline'));
    const { paint, fill, warn } = await load();
    expect([paint, fill, warn].map((spy) => spy.mock.calls.length)).toEqual([1, 0, 1]);
  });
});
