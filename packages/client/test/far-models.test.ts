import { existsSync, readFileSync } from 'node:fs';
import { dragonIds } from '@ryujin/sim';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { addFarModel, FAR_TRIANGLES } from '../far-models.ts';

const fileOf = (name: string): URL => new URL(`../public/models/${name}.glb`, import.meta.url);
const modelAt = (name: string): Buffer => readFileSync(fileOf(name));

async function shapesIn(bytes: Buffer): Promise<Map<string, THREE.BufferGeometry>> {
  const { scene } = await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer, '');
  const shapes = new Map<string, THREE.BufferGeometry>();
  scene.traverse((node) => {
    if (node instanceof THREE.Mesh) shapes.set(node.name, node.geometry as THREE.BufferGeometry);
  });
  return shapes;
}

describe.each(dragonIds.filter((id) => existsSync(fileOf(id))))('%s seen from afar', (id) => {
  it('has a lighter shape in the same file, on the same points', async () => {
    const [near, far] = [...(await shapesIn(await addFarModel(modelAt(id)))).values()];
    const triangles = far!.index!.count / 3;
    expect(triangles).toBeLessThanOrEqual(FAR_TRIANGLES);
    expect(triangles).toBeGreaterThan(FAR_TRIANGLES * 0.9);
    expect(near!.index!.count / 3).toBeGreaterThan(triangles * 2);
    for (const part of ['position', 'normal', 'uv']) expect(far!.getAttribute(part)).toBe(near!.getAttribute(part));
  });

  it('keeps its whole shape and its size', async () => {
    const whole = [...(await shapesIn(modelAt(id))).values()][0]!;
    const [near, far] = [...(await shapesIn(await addFarModel(modelAt(id)))).values()];
    expect(near!.index!.array).toEqual(whole.index!.array);
    expect(near!.getAttribute('position').array).toEqual(whole.getAttribute('position').array);
    const seen = new THREE.Box3().setFromPoints([...far!.index!.array].map((i) => new THREE.Vector3().fromBufferAttribute(far!.getAttribute('position'), i)));
    const { min, max } = new THREE.Box3().setFromBufferAttribute(whole.getAttribute('position') as THREE.BufferAttribute);
    expect(seen.min.distanceTo(min)).toBeLessThan(0.15);
    expect(seen.max.distanceTo(max)).toBeLessThan(0.15);
  });
});

it('leaves alone a model that is already light, or already done', async () => {
  const soldier = modelAt('soldier');
  expect(await addFarModel(soldier)).toBe(soldier);
  const done = await addFarModel(modelAt('okibi'));
  expect(await addFarModel(done)).toBe(done);
});

it('keeps the eight legs of Kumo from afar', async () => {
  const far = (await shapesIn(await addFarModel(modelAt('kumo')))).get('far')!;
  const position = far.getAttribute('position');
  const feet: THREE.Vector3[] = [];
  for (const i of far.index!.array) {
    const point = new THREE.Vector3().fromBufferAttribute(position, i);
    if (point.y < 0.08 && feet.every((foot) => foot.distanceTo(point) > 0.3)) feet.push(point);
  }
  expect(feet).toHaveLength(8);
});
