import { readFileSync } from 'node:fs';
import type { DragonId } from '@ryujin/sim';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it, vi } from 'vitest';
import { sculptedIds } from '../src/scene/models.ts';

const SCALE = 0.8;
const shapes = new Map<DragonId, THREE.BufferGeometry>();

vi.hoisted(() => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }), addEventListener: () => undefined });
  vi.stubGlobal('document', { readyState: 'loading' });
});

vi.mock('../src/scene/models.ts', async (load) => {
  const picture = new THREE.Texture();
  return { ...(await load<object>()), modelOf: (id: DragonId) => ({ geometry: shapes.get(id), far: shapes.get(id), map: picture, mask: picture }) };
});

async function readShape(id: DragonId): Promise<THREE.BufferGeometry> {
  const bytes = readFileSync(new URL(`../public/models/${id}.glb`, import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, '');
  let shape = new THREE.BufferGeometry();
  scene.traverse((node) => {
    if (node instanceof THREE.Mesh) shape = node.geometry as THREE.BufferGeometry;
  });
  shapes.set(id, shape);
  return shape;
}

function distanceTo(shape: THREE.BufferGeometry, spot: THREE.Vector3): number {
  const position = shape.getAttribute('position');
  const at = new THREE.Vector3();
  let best = Infinity;
  for (let i = 0; i < position.count; i++) best = Math.min(best, at.fromBufferAttribute(position, i).distanceTo(spot));
  return best;
}

it.each(sculptedIds)('%s attacks from the mouth of its model', async (id) => {
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const shape = await readShape(id);
  const { DragonView } = await import('../src/scene/dragons.ts');
  const view = new DragonView(id);
  view.face(new THREE.Vector3(0, 0, 5));
  view.update(1, 0);
  view.update(1, 0);
  expect(distanceTo(shape, view.mouth().divideScalar(SCALE))).toBeLessThan(0.1);
});
