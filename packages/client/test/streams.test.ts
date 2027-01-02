import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';

let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

const spot = (x: number, z: number, y = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);
const bend = [spot(0, 0), spot(1.7, 0), spot(2.6, 1.5), spot(1.7, 3), spot(2.6, 4.5)];
const style = { width: 0.8, span: 1.2, grow: 0.4 };

async function openStreams() {
  const { Streams } = await import('../src/scene/streams.ts');
  const { Pool } = await import('../src/scene/pool.ts');
  const add = vi.spyOn(Pool.prototype, 'add');
  return { streams: new Streams(), segments: () => add.mock.calls.map(([, values]) => values), spans: () => add.mock.calls.map(([span]) => span) };
}

describe('the streams', () => {
  it.each([
    ['no point', 0, []],
    ['a single point', 1, [spot(1, 2)]],
    ['the same point three times', 1, [spot(1, 2), spot(1, 2), spot(1, 2)]],
    ['a point with no place', 1, [spot(0, 0), spot(Number.NaN, 0), spot(2, 0)]],
    ['a path that turns back', 2, [spot(0, 0), spot(2, 0), spot(0, 0)]],
  ])('stay finite with %s', async (_name, count, path) => {
    const { streams, segments, spans } = await openStreams();
    streams.run('mud', path, { ...style, ragged: 1, tip: 0, height: 1 });
    expect(segments()).toHaveLength(count);
    expect([...spans(), ...segments().flatMap((values) => Object.values(values).flat())].every(Number.isFinite)).toBe(true);
  });

  it('join their segments exactly', async () => {
    const { streams, segments } = await openStreams();
    streams.run('lava', bend, { ...style, tip: 0.2 });
    const laid = segments();
    expect(laid).toHaveLength(bend.length - 1);
    laid.slice(1).forEach((next, i) => {
      const before = laid[i]!;
      expect(next['aFrom']).toEqual(before['aTo']);
      expect(next['aBend']!.slice(0, 2)).toEqual(before['aBend']!.slice(2));
      expect(next['aReach']!.slice(0, 2)).toEqual(before['aReach']!.slice(2));
    });
  });

  it('never fold inside a sharp bend', async () => {
    const { streams, segments } = await openStreams();
    streams.run('mud', [spot(0, 0), spot(1, 0), spot(0.6, 0.9)], { ...style, width: 3 });
    const [left, right] = segments()[0]!['aReach']!.slice(2);
    expect(Math.min(left!, right!)).toBeLessThan(0.8);
    expect(Math.max(left!, right!)).toBeGreaterThan(1.5);
  });

  it('keep the start of a path that is too long', async () => {
    const { streams, segments } = await openStreams();
    streams.run('frost', Array.from({ length: 400 }, (_, i) => spot(i, 0)), style);
    expect(segments()).toHaveLength(320);
    expect(segments()[0]!['aFrom']![0]).toBe(0);
    expect(segments().at(-1)!['aTo']![0]).toBe(320);
  });

  it('climb over a hill between two points', async () => {
    const { streams, segments } = await openStreams();
    streams.land = (x) => (x > 1 && x < 2 ? 0.34 : 0);
    streams.run('mud', [spot(0, 0), spot(3, 0), spot(6, 0), spot(9, 0)], style);
    const heights = segments().map(({ aFrom, aTo }) => Math.min(aFrom![1]!, aTo![1]!));
    expect(heights[0]).toBeGreaterThan(0.34);
    expect(heights[2]).toBeLessThan(0.2);
  });

  it('draw everything at once, then hide', async () => {
    const { streams } = await openStreams();
    streams.update(0.1);
    streams.update(0.1);
    expect(streams.object.visible).toBe(false);
    for (const look of ['mud', 'void', 'wind', 'rust'] as const) streams.run(look, bend, style);
    streams.update(1);
    expect(streams.object.visible).toBe(true);
    expect(streams.object.children).toHaveLength(0);
    streams.update(0.3);
    expect(streams.object.visible).toBe(false);
  });

  it('keep their shape with reduced motion', async () => {
    const { streams, segments } = await openStreams();
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    streams.run('ink', bend, style);
    calm = true;
    streams.run('ink', bend, style);
    const [usual, quiet] = [segments().slice(0, 4), segments().slice(4)];
    for (const field of ['aFrom', 'aTo', 'aBend', 'aReach']) expect(quiet.map((values) => values[field])).toEqual(usual.map((values) => values[field]));
  });
});

it.each(['steel', 'lacquer', 'ridge', 'pit', 'footprint'] as const)('follows two bends without a gap in %s', async (look) => {
  const { streams, segments } = await openStreams();
  streams.run(look, bend, { ...style, width: 1.6, tip: 0.1 });
  const laid = segments();
  expect(laid).toHaveLength(bend.length - 1);
  expect(laid.flatMap((values) => Object.values(values).flat()).every(Number.isFinite)).toBe(true);
  laid.slice(1).forEach((next, i) => {
    expect(next['aFrom']).toEqual(laid[i]!['aTo']);
    expect(next['aReach']!.slice(0, 2)).toEqual(laid[i]!['aReach']!.slice(2));
  });
});

describe('the road in reach', () => {
  const cell = (q: number, r: number): THREE.Vector3 => spot(1.732 * (q + r / 2), 1.5 * r, -0.12);
  const path = [cell(0, 0), cell(1, 0), cell(2, 0), cell(2, 1), cell(2, 2), cell(2, 3), cell(2, 4)];
  const detour = [cell(-1, 3), cell(0, 3), cell(1, 3)];
  const road = [...path.map((at, i) => ({ at, order: 7 - i })), ...detour.map((at, i) => ({ at, order: 5 - i }))];
  const flat = (runs: THREE.Vector3[][]): number[][][] => runs.map((run) => run.map(({ x, z }) => [x, z]));
  const places = (points: THREE.Vector3[]): number[][] => points.map(({ x, z }) => [x, z]);

  it('follows a bend and a detour, each in walking order', async () => {
    const { roadPath } = await import('../src/scene/casts/ground.ts');
    expect(flat(roadPath(road, spot(3, 3), 99))).toEqual([places(path), places([...detour, path[5]!])]);
    expect(flat(roadPath([...road].reverse(), spot(3, 3), 99))).toEqual([places(path), places([...detour, path[5]!])]);
  });

  it('cuts the road where it leaves the reach', async () => {
    const { roadPath } = await import('../src/scene/casts/ground.ts');
    const turn = [cell(0, 0), cell(1, 0), cell(2, 0), cell(3, 0), cell(3, 1), cell(2, 2), cell(1, 2), cell(0, 2)].map((at, i) => ({ at, order: 8 - i }));
    const runs = roadPath(turn, cell(0, 1), 2.7);
    expect(runs).toHaveLength(2);
    for (const run of runs) run.slice(1).forEach((at, i) => expect(at.distanceTo(run[i]!)).toBeCloseTo(1.732, 2));
  });

  it('is empty when no cell is in reach', async () => {
    const { roadPath } = await import('../src/scene/casts/ground.ts');
    expect(roadPath(road, spot(90, 90), 3)).toEqual([]);
    expect(roadPath([], spot(0, 0), 3)).toEqual([]);
  });

  it('never joins two roads that run side by side', async () => {
    const { roadPath } = await import('../src/scene/casts/ground.ts');
    const twin = [0, 1].flatMap((row) => [0, 1, 2, 3].map((q) => ({ at: cell(q, row), order: 9 - q })));
    expect(flat(roadPath(twin, spot(3, 1), 99))).toEqual([0, 1].map((row) => places([0, 1, 2, 3].map((q) => cell(q, row)))));
  });
});

it('shows a cord, a curl of breath and a flame, then frees their places', async () => {
  const { Ribbons } = await import('../src/scene/ribbons.ts');
  const { Pool } = await import('../src/scene/pool.ts');
  const add = vi.spyOn(Pool.prototype, 'add');
  const ribbons = new Ribbons();
  for (let i = 0; i < 2; i++) ribbons.update(0.01);
  ribbons.cord(spot(0, 0, 2), spot(0, 0, 2), 0.05, 0.3, 0.6);
  ribbons.curl(spot(0, 0, 2), 0.8, 1, -0.2, 0.6);
  ribbons.flame(spot(0, 0, 2), spot(0, 1, 0), 0.1, 1, 0.6);
  expect(add).toHaveBeenCalledTimes(3);
  expect(add.mock.calls.flatMap(([, values]) => Object.values(values).flat()).every(Number.isFinite)).toBe(true);
  ribbons.update(0.5);
  expect(ribbons.object.visible).toBe(true);
  ribbons.update(0.2);
  expect(ribbons.object.visible).toBe(false);
});

it('gives the whip its two strands, then frees their places', async () => {
  const { Ribbons } = await import('../src/scene/ribbons.ts');
  const { Pool } = await import('../src/scene/pool.ts');
  const add = vi.spyOn(Pool.prototype, 'add');
  const ribbons = new Ribbons();
  for (let i = 0; i < 2; i++) ribbons.update(0.01);
  ribbons.whip(spot(0, 0, 2), spot(0, 0, 2), 0.1, 1, 0.6);
  expect(add).toHaveBeenCalledTimes(3);
  expect(add.mock.calls.flatMap(([, values]) => Object.values(values).flat()).every(Number.isFinite)).toBe(true);
  ribbons.update(0.5);
  expect(ribbons.object.visible).toBe(true);
  ribbons.update(0.2);
  expect(ribbons.object.visible).toBe(false);
});
