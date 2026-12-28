import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import type { DragonView } from '../src/scene/dragons.ts';

const downloaded = { current: null as object | null };

vi.mock('../src/scene/models.ts', () => ({ sculptedIds: [], modelOf: () => downloaded.current, readyModel: () => downloaded.current }));

const shape = new THREE.BoxGeometry();
const model = { geometry: shape, far: shape, map: new THREE.Texture(), mask: new THREE.Texture() };
const target = new THREE.Vector3(5, 0, 1);

function bodyOf(view: DragonView): THREE.Object3D {
  let body: THREE.Object3D = view.object;
  view.object.traverse((node) => {
    if (node instanceof THREE.Mesh && node.geometry === model.geometry) body = node;
  });
  view.object.updateMatrixWorld(true);
  return body;
}

beforeEach(() => {
  downloaded.current = null;
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
});

async function placed(): Promise<DragonView> {
  const { DragonView } = await import('../src/scene/dragons.ts');
  const view = new DragonView('kazan');
  view.moveTo({ q: 2, r: 1 });
  new THREE.Scene().add(view.object);
  view.update(1, 0);
  return view;
}

it('keeps the same dragon while its model is still downloading', async () => {
  const view = await placed();
  expect(view.renewed()).toBe(view);
});

it('swaps a placed dragon for its model, where it stood and facing its target', async () => {
  const view = await placed();
  view.attack(target);
  for (let i = 0; i < 30; i++) view.update(0.05, 0);
  const { parent, position } = view.object;
  downloaded.current = model;
  const next = view.renewed();
  expect(next).not.toBe(view);
  expect(parent!.children).toEqual([next.object]);
  expect(next.object.position).toEqual(position);
  const ahead = new THREE.Vector3(0, 0, 1).transformDirection(bodyOf(next).matrixWorld);
  expect(Math.atan2(ahead.x, ahead.z)).toBeCloseTo(Math.atan2(target.x - position.x, target.z - position.z), 1);
});

it('prepares the built-in shape while the model is missing, and only then', async () => {
  const { prepareDragon } = await import('../src/scene/dragons.ts');
  const { dragonModels } = await import('../src/models/roster.ts');
  const build = vi.spyOn(dragonModels, 'suigin');
  downloaded.current = model;
  prepareDragon('suigin');
  expect(build).not.toHaveBeenCalled();
  downloaded.current = null;
  prepareDragon('suigin');
  expect(build).toHaveBeenCalledOnce();
});

it('does not make the dragon land a second time', async () => {
  const view = await placed();
  downloaded.current = model;
  const next = view.renewed();
  next.update(0, 0);
  expect(new THREE.Vector3().setFromMatrixPosition(bodyOf(next).matrixWorld).y).toBeCloseTo(0, 1);
});

it('swaps only once', async () => {
  const view = await placed();
  downloaded.current = model;
  const next = view.renewed();
  expect(next.renewed()).toBe(next);
});
