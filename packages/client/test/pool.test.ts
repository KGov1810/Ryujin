import * as THREE from 'three';
import { expect, it } from 'vitest';
import { Pool } from '../src/scene/pool.ts';

const poolOf = (capacity = 40): Pool => {
  const pool = new Pool(new THREE.PlaneGeometry(1, 1), capacity, { aAt: 1 }, { vertexShader: '', fragmentShader: '' });
  pool.update(0);
  return pool;
};
const drawn = ({ object: { geometry } }: Pool): number[] => [...geometry.getAttribute('aAt').array.slice(0, geometry.instanceCount)];
const fill = (pool: Pool, spans: readonly number[]): void => spans.forEach((span, i) => pool.add(span, { aAt: [i] }));

it('stops drawing what is over, even while something else goes on', () => {
  const pool = poolOf();
  fill(pool, Array.from({ length: 40 }, (_, i) => (i % 10 === 0 ? 5 : 1)));
  expect(drawn(pool)).toHaveLength(40);
  pool.update(2);
  expect(drawn(pool)).toEqual([0, 10, 20, 30]);
  pool.update(4);
  expect(pool.object.visible).toBe(false);
});

it('draws the newest over the oldest, whatever ended in between', () => {
  const pool = poolOf(6);
  fill(pool, [1, 5, 1, 5, 1, 5]);
  pool.update(2);
  for (const at of [6, 7, 8]) pool.add(5, { aAt: [at] });
  expect(drawn(pool)).toEqual([1, 3, 5, 6, 7, 8]);
});

it('gives up what ends first when it is full', () => {
  const pool = poolOf(4);
  fill(pool, [3, 1, 3, 3]);
  pool.add(3, { aAt: [9] });
  expect(drawn(pool).toSorted()).toEqual([0, 2, 3, 9]);
});

it('sends what it moved to the graphics card, and nothing more', () => {
  const pool = poolOf();
  fill(pool, Array.from({ length: 40 }, (_, i) => (i < 30 ? 1 : 5)));
  const at = pool.object.geometry.getAttribute('aAt') as THREE.InstancedBufferAttribute;
  at.clearUpdateRanges();
  const { version } = at;
  pool.update(2);
  expect(drawn(pool)).toEqual([30, 31, 32, 33, 34, 35, 36, 37, 38, 39]);
  expect(at.version).toBeGreaterThan(version);
  expect(at.updateRanges).toEqual([{ start: 0, count: 10 }]);
});
