import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import { openStage } from './casts.ts';

let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

const here = new THREE.Vector3(1, 0, 2);

it('ships a light picture of the broken ground', () => {
  const file = readFileSync(new URL('../public/effects/ground.webp', import.meta.url));
  expect([file.toString('ascii', 0, 4), file.toString('ascii', 8, 16)]).toEqual(['RIFF', 'WEBPVP8 ']);
  expect([file.readUInt16LE(26) & 0x3fff, file.readUInt16LE(28) & 0x3fff]).toEqual([2048, 1536]);
  expect(file.length).toBeLessThanOrEqual(300 * 1024);
});

it('lays one mark on the ground, even without a direction', async () => {
  const { effects } = await openStage();
  const { Pool } = await import('../src/scene/pool.ts');
  const add = vi.spyOn(Pool.prototype, 'add');
  effects.rings.mark('gash', here, { radius: 2, span: 1, turn: Number.NaN });
  expect(add).toHaveBeenCalledTimes(1);
  const [span, values] = add.mock.calls[0]!;
  expect([span, ...Object.values(values).flat()].every(Number.isFinite)).toBe(true);
});

it('raises wide marks above the hills, not small ones', async () => {
  const { effects } = await openStage();
  const { Pool } = await import('../src/scene/pool.ts');
  const add = vi.spyOn(Pool.prototype, 'add');
  effects.relief = 0.6;
  effects.rings.mark('rupture', here, { radius: 5, span: 1 });
  effects.rings.mark('rupture', here, { radius: 1, span: 1 });
  const [wide, small] = add.mock.calls.map(([, values]) => values['aAt']![1]!);
  expect(wide! - small!).toBeCloseTo(0.6);
});

it('plays on when the picture of the ground is missing', async () => {
  const { effects } = await openStage();
  vi.spyOn(THREE.TextureLoader.prototype, 'loadAsync').mockRejectedValue(new Error('offline'));
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  await expect(effects.load()).resolves.toBeUndefined();
  effects.rings.mark('rupture', here, { radius: 2, span: 1 });
  expect(() => effects.update(0.1)).not.toThrow();
});

it('throws fewer stones with reduced motion', async () => {
  const { trace } = await openStage();
  const thrown = (): string[] => trace((effects) => effects.debris('stone', here, 10, 2, 0.1)).crystals;
  expect(thrown()).toEqual(Array.from({ length: 10 }, () => 'toss:stone'));
  calm = true;
  expect(thrown()).toHaveLength(3);
});

it('shakes nothing with reduced motion', async () => {
  const { effects } = await openStage();
  const onQuake = vi.fn();
  effects.onQuake = onQuake;
  effects.quake(here, 4, 0.8);
  expect(onQuake).toHaveBeenCalledExactlyOnceWith(here, 4, 0.8);
  calm = true;
  effects.quake(here, 4, 0.8);
  expect(onQuake).toHaveBeenCalledTimes(1);
});

it('throws round stones, not splinters', async () => {
  const { effects } = await openStage();
  const { position, normal, aPart } = effects.crystals.object.geometry.attributes as Record<string, THREE.BufferAttribute>;
  const corners = Array.from({ length: aPart!.count }, (_, i) => i).filter((i) => aPart!.getX(i) === 1);
  const reach = corners.map((i) => new THREE.Vector3().fromBufferAttribute(position!, i).length());
  expect(corners.length / 3).toBeGreaterThanOrEqual(60);
  expect(corners.length / 3).toBeLessThanOrEqual(80);
  expect(Math.min(...reach) / Math.max(...reach)).toBeGreaterThan(0.55);
  expect(corners.every((i) => new THREE.Vector3().fromBufferAttribute(normal!, i).dot(new THREE.Vector3().fromBufferAttribute(position!, i)) > 0)).toBe(true);
});
