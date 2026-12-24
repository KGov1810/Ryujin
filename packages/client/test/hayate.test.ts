import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import { castAt, crowdOf, openStage, roadAt, shotAt } from './casts.ts';

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
});

const countOf = (names: readonly string[], name: string): number => names.filter((other) => other === name).length;
const far = new THREE.Vector3(5, 0.4, 5);

it.each([['close', new THREE.Vector3(2, 0.4, 2)], ['far', far]])('flies a train of crescents through a %s target, then furrows the road', async (_, target) => {
  const { attackOf } = await openStage();
  const usual = attackOf('hayate', shotAt([target]));
  expect(countOf(usual.ribbons, 'blade')).toBeGreaterThanOrEqual(5);
  expect(usual.streams.length).toBeGreaterThanOrEqual(2);
  expect(new Set(usual.streams)).toEqual(new Set(['wind']));
  expect(usual.pieces).toContain('tuft');
  expect(usual.rings).toEqual(['mark:gash']);
  const triple = attackOf('hayate', shotAt([target], { special: true }));
  expect(triple.streams.length).toBeGreaterThan(usual.streams.length);
  expect(countOf(triple.ribbons, 'blade')).toBeGreaterThan(countOf(usual.ribbons, 'blade'));
});

it('leads a gust all the way from the dragon to a far target, which it strikes in time', async () => {
  const { attacks, effects, play } = await openStage();
  const run = vi.spyOn(effects.streams, 'run');
  const blade = vi.spyOn(effects.ribbons, 'blade');
  attacks.hayate(effects, shotAt([far]));
  play(0.2);
  const [, path] = run.mock.calls[0]!;
  expect(path[0]!.length()).toBeLessThan(1.5);
  expect(path.at(-1)!.length()).toBeGreaterThan(far.length());
  expect(Math.min(...blade.mock.calls.map(([, at]) => Math.hypot(at.x - far.x, at.z - far.z)))).toBeLessThan(0.6);
});

it('runs long bands of wind on both sides of the road for more than a second', async () => {
  const { powers, effects, play } = await openStage();
  const run = vi.spyOn(effects.streams, 'run');
  const show = vi.spyOn(effects.pieces, 'show');
  const quake = vi.spyOn(effects, 'quake');
  const cast = castAt(crowdOf(3), { radius: 8.66, road: roadAt(2) });
  powers.hayate(effects, cast);
  play(3);
  expect(quake).toHaveBeenCalledExactlyOnceWith(cast.center, cast.radius, 0.3);
  const bands = run.mock.calls.filter(([, path, { width }]) => width >= 0.6 && Math.abs(path[0]!.x - path.at(-1)!.x) > 3);
  expect(bands.length).toBeGreaterThanOrEqual(8);
  for (const [, , { span }] of bands) expect(span).toBeGreaterThanOrEqual(1);
  const sideOf = ([, path]: (typeof bands)[number]): number => path.reduce((sum, at) => sum + at.z - 2, 0) / path.length;
  expect(bands.filter((band) => sideOf(band) > 0.8).length).toBeGreaterThanOrEqual(3);
  expect(bands.filter((band) => sideOf(band) < -0.8).length).toBeGreaterThanOrEqual(3);
  expect(bands.filter((band) => Math.abs(sideOf(band)) <= 0.8).length).toBeLessThanOrEqual(2);
  for (const [look, path] of run.mock.calls) {
    expect(look).toBe('wind');
    expect(path.at(-1)!.x).toBeGreaterThan(path[0]!.x);
    for (const at of path) expect(Math.abs(at.x)).toBeLessThanOrEqual(4.8);
  }
  const tufts = show.mock.calls.filter(([shape]) => shape === 'tuft');
  expect(tufts.length).toBeGreaterThanOrEqual(36);
  expect(tufts.length).toBeLessThanOrEqual(90);
  for (const [, at] of tufts) expect(Math.abs(at.z - 2)).toBeGreaterThan(0.8);
});
