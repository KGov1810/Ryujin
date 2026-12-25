import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeEach, expect, it, vi } from 'vitest';

const from = new THREE.Vector3(0, 2, 0);
const to = new THREE.Vector3(3, 0.4, 2);
let calm = false;

vi.mock('../src/scene/stage.ts', () => ({
  Stage: class {
    scene = new THREE.Scene();
    renderer = { compile: () => undefined };
    applyBiome = (): void => undefined;
    refreshShadows = (): void => undefined;
    settle = (): void => undefined;
  },
}));
vi.mock('../src/scene/worldmap.ts', () => ({ WorldMap: class { object = new THREE.Group(); } }));

beforeEach(() => {
  vi.resetModules();
  vi.restoreAllMocks();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

async function createEffects() {
  const { Effects } = await import('../src/scene/effects.ts');
  const effects = new Effects();
  const drawn = (): number => effects.object.children.filter((child) => child.visible).length;
  const wait = (seconds: number): void => {
    for (let t = 0; t < seconds; t += 1 / 30) effects.update(1 / 30);
  };
  return { effects, drawn, wait };
}

it('costs nothing to draw at rest', async () => {
  const { effects, drawn, wait } = await createEffects();
  wait(0.1);
  expect(drawn()).toBe(0);
  effects.rage(from, [to]);
  effects.debris('stone', to, 6, 1, 0.1);
  effects.dust(to, 1, 6, '#e6d3b0');
  expect(drawn()).toBeGreaterThan(0);
  wait(2);
  expect(drawn()).toBe(0);
});

it('keeps a few draw calls however many attacks overlap', async () => {
  const { effects, drawn } = await createEffects();
  for (let i = 0; i < 40; i++) {
    effects.rage(from, [to]);
    effects.debris('stone', to, 6, 1, 0.1);
    effects.dust(to, 1, 6, '#e6d3b0');
    effects.puff(to, 2);
    effects.land(to);
    effects.alarm(to);
    effects.update(1 / 30);
  }
  expect(drawn()).toBeLessThanOrEqual(3);
});

it('reuses the oldest slot when a pool is full', async () => {
  const { Pool } = await import('../src/scene/pool.ts');
  const pool = new Pool(new THREE.PlaneGeometry(), 2, { aSize: 1 }, { vertexShader: '', fragmentShader: '' });
  for (const size of [1, 2, 3]) pool.add(1, { aSize: [size] });
  expect([...pool.object.geometry.getAttribute('aSize').array]).toEqual([3, 2]);
});

it('shows fewer sparks with reduced motion', async () => {
  const { Sparks } = await import('../src/scene/sparks.ts');
  const add = vi.spyOn(Sparks.prototype, 'add');
  const { effects } = await createEffects();
  effects.dust(to, 1, 20, '#e6d3b0');
  const usual = add.mock.calls.length;
  add.mockClear();
  calm = true;
  effects.dust(to, 1, 20, '#e6d3b0');
  expect(add.mock.calls.length).toBeGreaterThan(0);
  expect(add.mock.calls.length).toBeLessThan(usual / 2);
});

it('drops gold seals for the energy an enemy gives, and none when it gives nothing', async () => {
  const { Sparks } = await import('../src/scene/sparks.ts');
  const emit = vi.spyOn(Sparks.prototype, 'emit');
  const { effects } = await createEffects();
  const looks = () => emit.mock.calls.map(([spark]) => spark.look);
  effects.puff(to, 2);
  expect(looks().filter((look) => look === 'seal')).toHaveLength(6);
  expect(looks()).not.toContain('shard');
  emit.mockClear();
  effects.puff(to, 0);
  expect(looks()).not.toContain('seal');
});

it('gilds a doubled attack with a few golden sparks only', async () => {
  const { Sparks } = await import('../src/scene/sparks.ts');
  const emit = vi.spyOn(Sparks.prototype, 'emit');
  const { effects, drawn, wait } = await createEffects();
  wait(0.1);
  effects.rage(from, Array.from({ length: 12 }, () => to));
  expect(emit.mock.calls.length).toBeGreaterThan(0);
  wait(0.3);
  expect(drawn()).toBe(1);
  expect(emit.mock.calls.length).toBeLessThan(50);
  expect(new Set(emit.mock.calls.map(([{ look }]) => look))).toEqual(new Set(['sun', 'shard']));
  wait(0.7);
  expect(drawn()).toBe(0);
});

it('forgets the spells of a battle that was left', async () => {
  const { effects, drawn, wait } = await createEffects();
  wait(0.1);
  effects.rage(from, Array.from({ length: 12 }, () => to));
  wait(0.1);
  expect(drawn()).toBeGreaterThan(0);
  effects.clear();
  expect(drawn()).toBe(0);
  wait(0.5);
  expect(drawn()).toBe(0);
  effects.dust(to, 1, 6, '#e6d3b0');
  expect(drawn()).toBeGreaterThan(0);
});

function serveFiles() {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const scene = new THREE.Group().add(Object.assign(new THREE.Mesh(new THREE.BoxGeometry()), { name: 'column' }));
  const ground = vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockImplementation(() => Promise.resolve(new THREE.Texture<HTMLImageElement>()));
  const pieces = vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue({ scene } as never);
  return { ground, pieces };
}

it('fetches again at the next load the files that failed', async () => {
  const { ground, pieces } = serveFiles();
  ground.mockRejectedValueOnce(new Error('offline'));
  pieces.mockRejectedValueOnce(new Error('offline'));
  const { effects } = await createEffects();
  const arrived = vi.fn();
  effects.onPieces = arrived;
  await effects.load();
  expect(console.warn).toHaveBeenCalledTimes(2);
  expect(arrived).not.toHaveBeenCalled();
  await effects.load();
  expect([ground.mock.calls.length, pieces.mock.calls.length]).toEqual([2, 2]);
  expect(arrived).toHaveBeenCalledOnce();
  effects.pieces.show('column', to, { size: 1, span: 1 });
  expect(effects.pieces.object.children.map((child) => child.name)).toContain('column');
});

it('does not fetch again what is loaded', async () => {
  const { ground, pieces } = serveFiles();
  const { effects } = await createEffects();
  await effects.load();
  await effects.load();
  expect([ground.mock.calls.length, pieces.mock.calls.length]).toEqual([1, 1]);
});

it('does not fetch twice what is still on its way', async () => {
  const { ground, pieces } = serveFiles();
  const { effects } = await createEffects();
  await Promise.all([effects.load(), effects.load()]);
  expect([ground.mock.calls.length, pieces.mock.calls.length]).toEqual([1, 1]);
});

it.each(['ground', 'pieces'] as const)('fetches only the %s again when it alone failed', async (failed) => {
  const served = serveFiles();
  served[failed].mockRejectedValueOnce(new Error('offline'));
  const { effects } = await createEffects();
  await effects.load();
  await effects.load();
  expect(served[failed]).toHaveBeenCalledTimes(2);
  expect(served[failed === 'ground' ? 'pieces' : 'ground']).toHaveBeenCalledOnce();
});

it('fetches again the missing files when a fight starts', async () => {
  const { pieces } = serveFiles();
  pieces.mockRejectedValueOnce(new Error('offline'));
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }), addEventListener: () => undefined });
  vi.stubGlobal('document', { readyState: 'loading' });
  const { forestEdge, starterRanks } = await import('@ryujin/sim');
  const { Game } = await import('../src/game.ts');
  const game = new Game({} as HTMLCanvasElement, 1, forestEdge, { changed: () => undefined, event: () => undefined });
  await vi.waitFor(() => expect(console.warn).toHaveBeenCalledWith('The spell pieces are unavailable, spells play without them', expect.any(Error)));
  game.restart(1, starterRanks);
  expect(pieces.mock.calls.filter(([url]) => url === './effects/pieces.glb')).toHaveLength(2);
});
