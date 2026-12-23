import { dragonIds } from '@ryujin/sim';
import * as THREE from 'three';
import { expect, it, vi } from 'vitest';

vi.mock('../src/scene/models.ts', () => ({ modelOf: () => null }));

it.each(dragonIds)('%s keeps facing its target while it casts its power', async (id) => {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
  const { DragonView } = await import('../src/scene/dragons.ts');
  const view = new DragonView(id);
  view.attack(new THREE.Vector3(3, 0, 2));
  view.update(1, 0);
  const headingOf = (): number => {
    view.object.updateMatrixWorld(true);
    let ahead = new THREE.Vector3();
    view.object.children.at(-1)!.traverse((node) => {
      if (node instanceof THREE.Mesh) ahead = new THREE.Vector3(0, 0, 1).transformDirection(node.matrixWorld);
    });
    return Math.atan2(ahead.x, ahead.z);
  };
  const heading = headingOf();
  expect(heading).toBeCloseTo(Math.atan2(3, 2));
  view.unleash();
  for (let time = 0; time < 1; time += 1 / 30) {
    view.update(1 / 30, time);
    expect(headingOf()).toBeCloseTo(heading);
  }
});
