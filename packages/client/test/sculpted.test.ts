import * as THREE from 'three';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('../src/scene/models.ts', () => ({
  sculptedIds: ['shizuku'],
  readyModel: () => null,
  modelOf: () => ({ geometry: new THREE.BoxGeometry(2, 2.6, 2).translate(0, 1.3, 0), far: Object.assign(new THREE.BoxGeometry(2, 2.6, 2), { name: 'far' }), map: new THREE.Texture(), mask: new THREE.Texture() }),
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function shizuku() {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const { DragonView } = await import('../src/scene/dragons.ts');
  return new DragonView('shizuku');
}

it('Shizuku fires from the mouth of her raised head', async () => {
  const view = await shizuku();
  view.face(new THREE.Vector3(0, 0, 5));
  view.update(1, 0);
  view.update(1, 0);
  const mouth = view.mouth();
  expect(mouth.x).toBeCloseTo(0.04 * 0.8);
  expect(mouth.y).toBeCloseTo(1.67 * 0.8);
  expect(mouth.z).toBeCloseTo(1.27 * 0.8);
});

it.each([[3, 2], [0, -4], [-5, 0.5]])('Shizuku stands upright and faces a target at %d, %d', async (x, z) => {
  const view = await shizuku();
  view.attack(new THREE.Vector3(x, 0, z));
  view.update(1, 0);
  view.update(1, 0);
  view.object.updateMatrixWorld(true);
  const body = view.object.children.at(-1)!.children[0]!;
  const ahead = new THREE.Vector3(0, 0, 1).transformDirection(body.matrixWorld);
  expect(Math.atan2(ahead.x, ahead.z)).toBeCloseTo(Math.atan2(x, z));
  expect(view.object.children.at(-1)!.rotation.x).toBe(0);
});

it('is drawn with her lighter shape when she is seen from afar', async () => {
  const view = await shizuku();
  const body = view.object.children.at(-1)!.children[0]!.children[0] as THREE.Mesh;
  const near = body.geometry;
  view.standBack(true);
  expect(body.geometry.name).toBe('far');
  view.standBack(false);
  expect(body.geometry).toBe(near);
});
