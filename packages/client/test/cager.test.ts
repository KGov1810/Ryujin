import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import { openStage } from './casts.ts';

let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

const cage = new THREE.Vector3(4, 1.4, 5);
const land = (x: number): number => (x > 4 ? 0.34 : -0.12);

async function breakOne() {
  const { effects, trace } = await openStage();
  const { breakCage } = await import('../src/scene/cager.ts');
  const show = vi.spyOn(effects.pieces, 'show');
  breakCage(effects, cage, land);
  const thrown = show.mock.calls.map(([shape, at, { from }]) => ({ shape, at, from }));
  show.mockRestore();
  return { thrown, seen: trace((stage) => breakCage(stage, cage, land)) };
}

it('throws the bars of a broken cage all around, down to the ground', async () => {
  const { thrown, seen } = await breakOne();
  expect(thrown.length).toBeGreaterThanOrEqual(6);
  for (const { at, from } of thrown) {
    expect(from).toBe(cage);
    expect(at.y).toBe(land(at.x));
    expect(Math.hypot(at.x - cage.x, at.z - cage.z)).toBeLessThan(1.5);
  }
  expect(new Set(thrown.map(({ at }) => `${at.x > cage.x} ${at.z > cage.z}`)).size).toBe(4);
  expect(seen.sparks).toContain('dust');
});

it('throws fewer of them when animations are reduced', async () => {
  const usual = await breakOne();
  calm = true;
  const quiet = await breakOne();
  expect(quiet.thrown.length).toBeLessThan(usual.thrown.length / 2);
  expect(quiet.seen.sparks.length).toBeLessThan(usual.seen.sparks.length);
});
