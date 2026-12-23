import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const page = new EventTarget();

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

it('downloads the other dragons only when they are asked for', async () => {
  const download = serveModel();
  const { modelOf } = await import('../src/scene/models.ts');
  page.dispatchEvent(new Event('load'));
  expect(download).not.toHaveBeenCalledWith('./models/ishigaki.glb');
  expect(modelOf('ishigaki')).toBeNull();
  expect(download).toHaveBeenCalledWith('./models/ishigaki.glb');
});
