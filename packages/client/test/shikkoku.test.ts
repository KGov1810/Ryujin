import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import type { PieceStyle } from '../src/scene/pieces.ts';
import type { StreamStyle } from '../src/scene/streams.ts';
import { castAt, crowdOf, openStage, shotAt } from './casts.ts';

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
});

async function watch() {
  const stage = await openStage();
  const streams: { look: string; path: readonly THREE.Vector3[]; style: StreamStyle; time: number }[] = [];
  const pieces: { shape: string; at: THREE.Vector3; style: PieceStyle; time: number }[] = [];
  let time = 0;
  vi.spyOn(stage.effects.streams, 'run').mockImplementation((look, path, style) => void streams.push({ look, path, style, time }));
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((shape, at, style) => void pieces.push({ shape, at, style, time }));
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end - 0.001; time += 1 / 30) stage.play(1 / 60);
  };
  const ends = (): number[] => [...streams, ...pieces].map((shown) => shown.time + shown.style.span);
  return { ...stage, streams, pieces, wait, ends };
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

it('claws the ground under the target with three strokes of ink that dry one after the other', async () => {
  const { attacks, effects, streams, wait } = await watch();
  const target = new THREE.Vector3(3, 2, 2);
  attacks.shikkoku(effects, shotAt([target]));
  wait(0.26);
  const claws = streams.filter(({ path }) => path.length > 2);
  expect(claws).toHaveLength(3);
  wait(1.5);
  const center = new THREE.Vector3();
  for (const { look, path } of claws) {
    expect(look).toBe('ink');
    expect(flat(path[0]!, center)).toBeLessThan(flat(path.at(-1)!, center));
    for (const at of path) expect(at.y).toBeLessThanOrEqual(0);
    expect(Math.min(...path.map((at) => flat(at, target)))).toBeLessThan(1.1);
  }
  expect(new Set(claws.map(({ time, style }) => (time + style.span).toFixed(2))).size).toBe(3);
});

it('raises one reaper behind the dragon, whose scythe sweeps in front of it', async () => {
  const { powers, effects, pieces, wait } = await watch();
  powers.shikkoku(effects, castAt(crowdOf(3)));
  wait(2.5);
  const reapers = pieces.filter(({ shape }) => shape === 'reaper');
  expect(reapers).toHaveLength(1);
  expect(reapers[0]!.at.z).toBeLessThan(0);
  const sweeps = pieces.filter(({ shape, style }) => shape === 'scythe' && Math.abs(style.sway ?? 0) > 2);
  expect(sweeps).toHaveLength(1);
});

it('keeps the reaper off a road that passes behind the dragon', async () => {
  const { powers, effects, pieces, wait } = await watch();
  const road = Array.from({ length: 10 }, (_, order) => ({ at: new THREE.Vector3(-0.8, -0.12, -order * 1.7), order }));
  powers.shikkoku(effects, castAt([], { road }));
  wait(1);
  expect(pieces.find(({ shape }) => shape === 'reaper')!.at.x).toBeGreaterThan(0.5);
});

it.each([[1, 3], [5, 15], [40, 40]])('turns %i reaped enemies into %i crows', async (enemies, crows) => {
  const { powers, effects, pieces, wait } = await watch();
  const points = crowdOf(enemies);
  powers.shikkoku(effects, castAt(points));
  wait(2.5);
  const flock = pieces.filter(({ shape }) => shape === 'crow');
  expect(flock).toHaveLength(crows);
  for (const point of points) expect(flock.some(({ style }) => flat(style.from!, point) < 0.5)).toBe(true);
});

it('ends Fauche within two and a half seconds', async () => {
  const { powers, effects, wait, ends } = await watch();
  powers.shikkoku(effects, castAt(crowdOf(20)));
  wait(2.5);
  expect(Math.max(...ends())).toBeLessThanOrEqual(2.5);
});
