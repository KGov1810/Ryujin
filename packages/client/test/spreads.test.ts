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
const style = { from: spot(0, 0), reach: 5, width: 2.6, grow: 0.8, hold: 0.9, ebb: 0.7, fade: 2.3 };
const LIFE = style.grow + style.hold + style.fade;

async function openSpreads() {
  const { Spreads } = await import('../src/scene/spreads.ts');
  const { Pool } = await import('../src/scene/pool.ts');
  const add = vi.spyOn(Pool.prototype, 'add');
  const spreads = new Spreads();
  spreads.update(0);
  return { spreads, cells: () => add.mock.calls.map(([, values]) => values), spans: () => add.mock.calls.map(([span]) => span) };
}

const numbers = (cells: Record<string, readonly number[]>[]): number[] => cells.flatMap((values) => Object.values(values).flat());

describe('the spreads', () => {
  it('lay one patch on each point', async () => {
    const { spreads, cells } = await openSpreads();
    spreads.cover('water', bend, style);
    expect(cells().map(({ aSpot }) => aSpot!.slice(0, 2))).toEqual(bend.map(({ x, z }) => [x, z]));
  });

  it('reach a near cell before a far one, and the last one before they are full', async () => {
    const { spreads, cells } = await openSpreads();
    spreads.cover('scorch', bend, style);
    const delays = cells().map(({ aSpot, aFrom }) => Math.hypot(aSpot![0]! - aFrom![0]!, aSpot![1]! - aFrom![1]!) * aFrom![2]!);
    expect(delays[0]).toBe(0);
    expect(delays[1]).toBeLessThan(delays[4]!);
    expect(delays[4]).toBeLessThan(1);
  });

  it('draw both looks at once, then hide', async () => {
    const { spreads, spans } = await openSpreads();
    spreads.update(0.1);
    expect(spreads.object.visible).toBe(false);
    spreads.cover('water', bend, style);
    spreads.cover('scorch', bend, style);
    for (const span of spans()) expect(span).toBeCloseTo(LIFE);
    spreads.update(LIFE - 0.05);
    expect(spreads.object.visible).toBe(true);
    expect(spreads.object.children).toHaveLength(0);
    spreads.update(0.1);
    expect(spreads.object.visible).toBe(false);
  });

  it('know every neighbour of a cell, whatever their widths', async () => {
    const { spreads, cells } = await openSpreads();
    spreads.cover('water', [spot(0, 0), spot(1.7, 0), spot(0, 1), spot(9, 0)], { ...style, width: [2.6, 2.6, 0.8, 2.6] });
    const near = cells().map((values) => Object.entries(values).filter(([name, [, , radius]]) => name.startsWith('aNear') && radius! > 0).map(([, [x, z]]) => [x, z]));
    expect(near[0]).toEqual(expect.arrayContaining([[1.7, 0], [0, 1]]));
    expect(near[2]).toEqual(expect.arrayContaining([[0, 0], [1.7, 0]]));
    expect(near[3]).toEqual([]);
  });

  it.each([
    ['no cell', 0, [], {}],
    ['one cell on the start', 1, [spot(0, 0)], { reach: 0 }],
    ['the same cell three times', 1, [spot(1, 2), spot(1, 2), spot(1, 2)], {}],
    ['a cell with no place', 2, [spot(0, 0), spot(Number.NaN, 0), spot(2, 0)], {}],
    ['a start with no place', 1, [spot(0, 0)], { from: spot(Number.NaN, 0) }],
    ['no time and no width', 1, [spot(1, 0)], { grow: 0, hold: 0, ebb: 0, fade: 0, width: 0 }],
    ['missing widths', 2, [spot(0, 0), spot(1, 0)], { width: [1] }],
  ])('stay finite with %s', async (_name, count, points, change) => {
    const { spreads, cells, spans } = await openSpreads();
    spreads.cover('water', points, { ...style, ...change });
    expect(cells()).toHaveLength(count);
    expect([...spans(), ...numbers(cells())].every(Number.isFinite)).toBe(true);
  });

  it('cover the same ground with reduced motion', async () => {
    const { spreads, cells } = await openSpreads();
    spreads.cover('water', bend, style);
    calm = true;
    spreads.cover('water', bend, style);
    const [usual, quiet] = [cells().slice(0, bend.length), cells().slice(bend.length)];
    expect(quiet.map(({ aSpot }) => aSpot)).toEqual(usual.map(({ aSpot }) => aSpot));
    expect(quiet[0]!['aLook']).not.toEqual(usual[0]!['aLook']);
  });

  it('follow the relief of the land', async () => {
    const { spreads } = await openSpreads();
    spreads.land = (x) => (x > 5 ? 0.34 : -0.12);
    const { image } = spreads.object.material.uniforms['uLand']!.value as THREE.DataTexture;
    const data = image.data as Uint8Array;
    expect(data[0]).toBeLessThan(data[image.width - 1]!);
  });
});

it('belong to the effects', async () => {
  const { Effects } = await import('../src/scene/effects.ts');
  const effects = new Effects();
  effects.update(0);
  effects.spreads.cover('water', bend, style);
  expect(effects.object.children).toContain(effects.spreads.object);
  effects.update(LIFE + 0.1);
  expect(effects.spreads.object.visible).toBe(false);
});
