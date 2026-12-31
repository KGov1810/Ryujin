import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { mythicModels } from '../src/models/mythic.ts';
import { checkShapes, pointsOf } from './shapes.ts';

vi.hoisted(() => vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) }));
vi.mock('../src/scene/models.ts', () => ({ modelOf: () => null, readyModel: () => null }));

describe('the shapes of the mythic dragons', () => checkShapes(mythicModels));

it('gives each of the five tails of Goshiki its own colour', () => {
  const seen = new Set<string>();
  const shape = mythicModels.goshiki();
  shape.updateMatrixWorld(true);
  shape.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const { emissive } = node.material as THREE.MeshStandardMaterial;
    if (new THREE.Box3().setFromObject(node).max.z < -1.2) seen.add(emissive.getHexString());
  });
  for (const deep of ['ff5a2e', '4fb9ff', 'ffcf2e', '7ac943', 'a06bff']) expect(seen).toContain(deep);
});

it('opens the wings of Suzaku wider than its tail', () => {
  const points = pointsOf(mythicModels, 'suzaku');
  const reachOf = (some: THREE.Vector3[]): number => Math.max(...some.map(({ x }) => Math.abs(x)));
  expect(reachOf(points)).toBeGreaterThan(reachOf(points.filter(({ z }) => z < -1.5)) + 0.5);
});
