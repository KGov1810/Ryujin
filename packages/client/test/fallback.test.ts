import { buildableCells } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ModelName } from '../src/scene/models.ts';

const page = Object.assign(new EventTarget(), { matchMedia: () => ({ matches: false }) });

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
  vi.stubGlobal('window', page);
  vi.stubGlobal('document', { readyState: 'loading' });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockImplementation(() => Promise.resolve(new THREE.Texture<HTMLImageElement>()));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function serveModel() {
  const scene = new THREE.Group().add(new THREE.Mesh(new THREE.BufferGeometry()));
  return vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockResolvedValue({ scene } as never);
}

it('downloads only once the home screen is shown', async () => {
  const download = serveModel();
  const { modelOf } = await import('../src/scene/models.ts');
  expect(download).not.toHaveBeenCalled();
  page.dispatchEvent(new Event('load'));
  expect(modelOf('okibi')).toBeNull();
  await vi.waitFor(() => expect(modelOf('okibi')).not.toBeNull());
  expect(download).toHaveBeenCalledTimes(9);
});

it('gives no model after a failed download, then tries again when asked', async () => {
  const download = serveModel().mockRejectedValueOnce(new Error('offline'));
  const { modelOf } = await import('../src/scene/models.ts');
  page.dispatchEvent(new Event('load'));
  await vi.waitFor(() => expect(console.warn).toHaveBeenCalled());
  expect(modelOf('okibi')).toBeNull();
  await vi.waitFor(() => expect(modelOf('okibi')).not.toBeNull());
  expect(download).toHaveBeenCalledTimes(10);
});

it('loads hunters without a mask', async () => {
  serveModel();
  const { readyModel } = await import('../src/scene/models.ts');
  page.dispatchEvent(new Event('load'));
  await vi.waitFor(() => expect(readyModel('soldier')).not.toBeNull());
  expect(THREE.TextureLoader.prototype.loadAsync).not.toHaveBeenCalledWith('./models/soldier-mask.webp');
});

it('can be looked at every frame without starting a download', async () => {
  const download = serveModel();
  const { readyModel } = await import('../src/scene/models.ts');
  expect(readyModel('runner')).toBeNull();
  expect(download).not.toHaveBeenCalled();
});

it('leaves the bosses out of the first download', async () => {
  const download = serveModel();
  const { modelOf } = await import('../src/scene/models.ts');
  page.dispatchEvent(new Event('load'));
  expect(download).not.toHaveBeenCalledWith('./models/smith.glb');
  expect(modelOf('smith')).toBeNull();
  expect(download).toHaveBeenCalledWith('./models/smith.glb');
});

it('downloads the other dragons only when they are asked for', async () => {
  const download = serveModel();
  const { modelOf } = await import('../src/scene/models.ts');
  page.dispatchEvent(new Event('load'));
  expect(download).not.toHaveBeenCalledWith('./models/ishigaki.glb');
  expect(modelOf('ishigaki')).toBeNull();
  expect(download).toHaveBeenCalledWith('./models/ishigaki.glb');
});

function serveFreshModels() {
  return vi.spyOn(GLTFLoader.prototype, 'loadAsync').mockImplementation(() => Promise.resolve({ scene: new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry())) } as never));
}

async function arrived(...names: ModelName[]) {
  const { modelOf, readyModel } = await import('../src/scene/models.ts');
  for (const name of names) modelOf(name as DragonId);
  await vi.waitFor(() => expect(names.map((name) => readyModel(name))).not.toContain(null));
  return names.map((name) => readyModel(name as DragonId)!);
}

it('releases from the graphics card and from memory a dragon outside the team', async () => {
  serveFreshModels();
  const [model] = await arrived('kazan');
  const disposed = [model!.geometry, model!.map, model!.mask].map((part) => vi.spyOn(part, 'dispose'));
  const { readyModel, releaseDragonModels } = await import('../src/scene/models.ts');
  releaseDragonModels(['suigin']);
  expect(readyModel('kazan')).toBeNull();
  for (const dispose of disposed) expect(dispose).toHaveBeenCalledOnce();
});

it('keeps the dragons of the team, the one of the home screen and the hunters, and fetches nothing', async () => {
  const download = serveFreshModels();
  const models = await arrived('kazan', 'okibi', 'soldier');
  const disposed = models.map(({ geometry }) => vi.spyOn(geometry, 'dispose'));
  download.mockClear();
  const { modelOf, releaseDragonModels } = await import('../src/scene/models.ts');
  releaseDragonModels(['kazan']);
  releaseDragonModels(['kazan']);
  expect([modelOf('kazan'), modelOf('okibi'), modelOf('soldier')]).toEqual(models);
  for (const dispose of disposed) expect(dispose).not.toHaveBeenCalled();
  expect(download).not.toHaveBeenCalled();
});

it('takes the lighter shape of a dragon when its file has one, and its only shape otherwise', async () => {
  const [near, far] = [new THREE.BufferGeometry(), new THREE.BufferGeometry()];
  const scene = new THREE.Group().add(new THREE.Mesh(near), Object.assign(new THREE.Mesh(far), { name: 'far' }));
  serveModel().mockResolvedValueOnce({ scene } as never);
  const { modelOf, readyModel } = await import('../src/scene/models.ts');
  modelOf('kazan');
  await vi.waitFor(() => expect(readyModel('kazan')).not.toBeNull());
  expect(readyModel('kazan')!.geometry).toBe(near);
  expect(readyModel('kazan')!.far).toBe(far);
  modelOf('sango');
  await vi.waitFor(() => expect(readyModel('sango')).not.toBeNull());
  expect(readyModel('sango')!.far).toBe(readyModel('sango')!.geometry);
});

it('fetches a released dragon again when it is asked for', async () => {
  const download = serveFreshModels();
  const [before] = await arrived('kazan');
  const { releaseDragonModels } = await import('../src/scene/models.ts');
  releaseDragonModels([]);
  download.mockClear();
  const [after] = await arrived('kazan');
  expect(download).toHaveBeenCalledExactlyOnceWith('./models/kazan.glb');
  expect(after!.geometry).not.toBe(before!.geometry);
});

it('releases at the next fight a dragon that arrives after leaving the team', async () => {
  serveFreshModels();
  const { modelOf, readyModel, releaseDragonModels } = await import('../src/scene/models.ts');
  modelOf('kazan');
  releaseDragonModels([]);
  await vi.waitFor(() => expect(readyModel('kazan')).not.toBeNull());
  releaseDragonModels([]);
  expect(readyModel('kazan')).toBeNull();
});

it('leaves no released model on screen when a fight starts', async () => {
  serveFreshModels();
  const { forestEdge, sameRank } = await import('@ryujin/sim');
  const { Game } = await import('../src/game.ts');
  const { readyModel } = await import('../src/scene/models.ts');
  const game = new Game({} as HTMLCanvasElement, 1, forestEdge, { changed: () => undefined, event: () => undefined });
  const drawn = (): THREE.BufferGeometry[] => {
    const geometries: THREE.BufferGeometry[] = [];
    game.stage.scene.traverse((node) => {
      if (node instanceof THREE.Mesh) geometries.push(node.geometry as THREE.BufferGeometry);
    });
    return geometries;
  };
  game.restart(1, sameRank(['kazan', 'suigin'], 1));
  const [left, stays] = await arrived('kazan', 'suigin');
  const spot = buildableCells(forestEdge)[0]!;
  game.aim('kazan', spot);
  game.aim('suigin', spot);
  expect(drawn()).toEqual(expect.arrayContaining([left!.geometry, stays!.geometry]));
  game.restart(2, sameRank(['suigin'], 1));
  expect(readyModel('kazan')).toBeNull();
  expect(drawn()).not.toContain(left!.geometry);
  expect(drawn()).toContain(stays!.geometry);
});
