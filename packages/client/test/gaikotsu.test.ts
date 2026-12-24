import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import type { PieceStyle } from '../src/scene/pieces.ts';
import { castAt, openStage, roadAt, shotAt } from './casts.ts';

const GROUND = -0.05;

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
});

async function watch() {
  const stage = await openStage();
  const pieces: { shape: string; at: THREE.Vector3; style: PieceStyle; time: number }[] = [];
  let time = 0;
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((shape, at, style) => void pieces.push({ shape, at, style, time }));
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end - 0.001; time += 1 / 30) stage.play(1 / 60);
  };
  const shown = (name: string) => pieces.filter(({ shape }) => shape === name);
  return { ...stage, pieces, wait, shown };
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const heightOf = (size: PieceStyle['size']): number => (typeof size === 'number' ? size : size.y);

it.each([0.4, 2])('catches a target %f high with an open hand out of the ground, which then closes', async (height) => {
  const { attacks, effects, wait, shown } = await watch();
  const target = new THREE.Vector3(3, height, 2);
  attacks.gaikotsu(effects, shotAt([target]));
  wait(0.26);
  expect(shown('palm')).toHaveLength(1);
  wait(1.5);
  const [[open], [shut]] = [shown('palm'), shown('hand')];
  expect([shown('palm').length, shown('hand').length]).toEqual([1, 1]);
  for (const { at, style } of [open!, shut!]) {
    expect(flat(at, target)).toBeLessThan(0.5);
    expect(at.y).toBeLessThanOrEqual(GROUND);
    expect(heightOf(style.size)).toBeGreaterThan(height + 0.8);
  }
  expect(open!.style.from!.y).toBeLessThan(-1);
  expect(shut!.at.distanceTo(open!.at)).toBeLessThan(0.01);
  expect(Math.abs(open!.time + open!.style.span - shut!.time)).toBeLessThan(0.1);
  expect(shut!.time + shut!.style.span).toBeLessThanOrEqual(1.5);
});

it('opens a row of graves across the road, each with a dead who walks towards the enemies', async () => {
  const { powers, effects, wait, shown } = await watch();
  const cast = castAt([], { road: roadAt(2) });
  powers.gaikotsu(effects, cast);
  wait(2.5);
  const graves = shown('grave');
  expect(graves.length).toBeGreaterThanOrEqual(5);
  expect(graves.some(({ at }) => at.z < 2) && graves.some(({ at }) => at.z > 2)).toBe(true);
  expect(Math.max(...graves.map(({ at }) => flat(at, cast.center)))).toBeLessThan(5);
  const dead = shown('skeleton');
  const risen = dead.filter(({ style }) => style.from!.y < -0.5);
  expect(risen).toHaveLength(graves.length);
  for (const { at } of graves) expect(risen.some((body) => flat(body.at, at) < 0.8)).toBe(true);
  const steps = dead.filter((body) => !risen.includes(body));
  expect(steps.length).toBeGreaterThanOrEqual(graves.length * 3);
  for (const { style } of steps) expect(dead.some(({ at }) => at.distanceTo(style.from!) < 0.01)).toBe(true);
  const averageX = (list: typeof dead): number => list.reduce((sum, { at }) => sum + at.x, 0) / list.length;
  expect(averageX(dead.slice(-graves.length))).toBeGreaterThan(averageX(risen) + 0.5);
});

it('keeps its graves off the dragon, even without a road', async () => {
  const { powers, effects, wait, shown } = await watch();
  const cast = castAt([], { road: [] });
  powers.gaikotsu(effects, cast);
  wait(2.5);
  expect(shown('grave').length).toBeGreaterThanOrEqual(5);
  for (const { at } of shown('grave')) expect(flat(at, cast.center)).toBeGreaterThan(1.2);
});

it('ends Légion within two and a half seconds', async () => {
  const { powers, effects, pieces, wait } = await watch();
  powers.gaikotsu(effects, castAt([]));
  wait(2.5);
  expect(Math.max(...pieces.map(({ time, style }) => time + style.span))).toBeLessThanOrEqual(2.5);
});
