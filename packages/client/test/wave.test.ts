import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

const spot = (x: number, z: number, y = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);
const straight = [spot(-4, 2), spot(4, 2)];
const style = { size: 0.6, span: 1.6, tide: 2.3 };

async function openWaves() {
  const { Waves, courseOf, placeOn } = await import('../src/scene/wave.ts');
  const { Pool } = await import('../src/scene/pool.ts');
  const add = vi.spyOn(Pool.prototype, 'add');
  return { waves: new Waves(), courseOf, placeOn, added: () => add.mock.calls.map(([span, values]) => [span, ...Object.values(values).flat()]) };
}

describe('the course of a wave', () => {
  it('runs straight from one end of its path to the other', async () => {
    const { courseOf, placeOn } = await openWaves();
    const course = courseOf(straight);
    for (const share of [0, 0.3, 0.5, 1]) {
      const { at, ahead } = placeOn(course, share);
      expect(at.x).toBeCloseTo(-4 + 8 * share);
      expect(at.z).toBeCloseTo(2);
      expect(ahead.x).toBeCloseTo(1);
    }
  });

  it('turns little by little in a sharp bend', async () => {
    const { courseOf, placeOn } = await openWaves();
    const course = courseOf([spot(0, 0), spot(3.5, 0), spot(4.4, 1.5), spot(3.5, 3), spot(0, 3)]);
    const steps = Array.from({ length: 41 }, (_, i) => placeOn(course, i / 40));
    steps.slice(1).forEach(({ at, ahead }, i) => {
      expect(at.distanceTo(steps[i]!.at)).toBeLessThan(0.45);
      expect(ahead.dot(steps[i]!.ahead)).toBeGreaterThan(0.85);
    });
  });
});

it('leans to the same side all along a bend, towards the camera', async () => {
  const { courseOf, placeOn } = await openWaves();
  for (const way of [1, -1]) {
    const course = courseOf([spot(0, 0), spot(4 * way, 0), spot(4 * way, -3), spot(2 * way, -4)]);
    expect(placeOn(course, 0).side.z).toBeGreaterThan(0.9);
    for (let i = 0; i < 20; i++) expect(placeOn(course, i / 20).side.dot(placeOn(course, (i + 1) / 20).side)).toBeGreaterThan(0.7);
  }
});

describe('the waves', () => {
  it.each([
    ['no point', []],
    ['a single point', [spot(1, 2)]],
    ['the same point twice', [spot(1, 2), spot(1, 2)]],
    ['a point with no place', [spot(0, 0), spot(Number.NaN, 0), spot(2, 0)]],
  ])('stay finite with %s', async (_name, path) => {
    const { waves, courseOf, added } = await openWaves();
    waves.roll(courseOf(path), style);
    waves.jet(spot(1, 2, 2), spot(1, 2, 2), 0.6);
    expect(added()).toHaveLength(2);
    expect(added().flat().every(Number.isFinite)).toBe(true);
  });

  it('are one drawing, hidden when nothing rolls', async () => {
    const { waves, courseOf } = await openWaves();
    waves.update(0.1);
    waves.update(0.1);
    expect(waves.object.visible).toBe(false);
    waves.roll(courseOf(straight), style);
    waves.jet(spot(0, 0, 2), spot(4, 3), 0.6);
    expect(waves.object.geometry.instanceCount).toBe(2);
    waves.update(1);
    expect(waves.object.visible).toBe(true);
    expect(waves.object.children).toHaveLength(0);
    waves.update(0.7);
    expect(waves.object.visible).toBe(false);
  });

  it('stand still with reduced motion', async () => {
    const { waves, courseOf, added } = await openWaves();
    waves.roll(courseOf(straight), style);
    calm = true;
    waves.roll(courseOf(straight), style);
    const [usual, quiet] = added();
    expect(quiet).not.toEqual(usual);
    expect(quiet!.filter((value, i) => value !== usual![i])).toEqual([1]);
  });
});
