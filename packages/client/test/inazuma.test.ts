import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import { castAt, crowdOf, openStage, shotAt } from './casts.ts';

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
});

const targets = (count: number): [THREE.Vector3, ...THREE.Vector3[]] => [new THREE.Vector3(3, 0.4, 2), ...crowdOf(count - 1)];

it('bounces a gold bolt that burns a branching mark under each enemy', async () => {
  const { effects, play, attacks } = await openStage();
  const burst = vi.spyOn(effects.rings, 'burst');
  const link = vi.spyOn(effects.crystals, 'link');
  const quake = vi.spyOn(effects, 'quake');
  attacks.inazuma(effects, shotAt(targets(5)));
  expect(link).toHaveBeenCalled();
  expect(Math.max(...link.mock.calls.map(([, , , width]) => width))).toBeGreaterThanOrEqual(0.18);
  for (const [, , , , span] of link.mock.calls) expect(span).toBeGreaterThanOrEqual(0.35);
  play(0.3);
  expect(burst.mock.calls.filter(([element, , , , , look]) => element === 'storm' && look === 'roots')).toHaveLength(5);
  expect(link.mock.calls.map(([element]) => element)).toContain('storm');
  expect(quake).not.toHaveBeenCalled();
});

it('darkens the sky and drops twenty strikes, faster and faster, the last one triple', async () => {
  const { effects, play, powers } = await openStage();
  const burst = vi.spyOn(effects.rings, 'burst');
  const toss = vi.spyOn(effects.crystals, 'toss');
  const dim = vi.spyOn(effects, 'dim');
  const quake = vi.spyOn(effects, 'quake');
  const falls: { at: number; radius: number }[] = [];
  let now = 0;
  burst.mockImplementation((element, _, radius) => {
    if (element === 'storm') falls.push({ at: now, radius });
  });
  powers.inazuma(effects, castAt(crowdOf(5)));
  for (; now < 2.4; now += 1 / 30) play(1 / 60);
  expect(falls).toHaveLength(23);
  const strikes = falls.slice(0, 20).map(({ at }) => at);
  expect(strikes[10]! - strikes[0]!).toBeGreaterThan(strikes[19]! - strikes[9]!);
  const triple = falls.slice(20);
  expect(new Set(triple.map(({ at }) => at)).size).toBe(1);
  expect(triple[0]!.at).toBeGreaterThan(strikes[19]!);
  expect(toss.mock.calls.length).toBeGreaterThanOrEqual(12);
  expect(dim).toHaveBeenCalledOnce();
  expect(dim.mock.calls[0]![0]).toBeLessThanOrEqual(0.34);
  expect(quake).toHaveBeenCalled();
});

it('drops tall bolts from above the scene, the last three much thicker, and lights the ground under each', async () => {
  const { effects, play, powers } = await openStage();
  const link = vi.spyOn(effects.crystals, 'link');
  const emit = vi.spyOn(effects.sparks, 'emit');
  const points = crowdOf(5);
  powers.inazuma(effects, castAt(points));
  play(1.55);
  const strikes = link.mock.calls.slice();
  const glows = emit.mock.calls.filter(([{ look }]) => look === 'sun');
  expect(glows.length).toBeGreaterThanOrEqual(20);
  for (const [{ size, span }] of glows) expect(size * span).toBeGreaterThan(0.2);
  play(0.3);
  const finale = link.mock.calls.slice(strikes.length);
  const topOf = (calls: typeof strikes): number => Math.max(...calls.map(([, from]) => from.y));
  const widest = (calls: typeof strikes): number => Math.max(...calls.map(([, , , width]) => width));
  expect(topOf(strikes)).toBeGreaterThan(3);
  expect(widest(strikes)).toBeGreaterThanOrEqual(0.22);
  expect(widest(finale)).toBeGreaterThan(widest(strikes) * 1.3);
});

it('leaves soot on the ground under the gold of a burn', async () => {
  const { effects, play, powers } = await openStage();
  const burst = vi.spyOn(effects.rings, 'burst');
  powers.inazuma(effects, castAt(crowdOf(3)));
  play(0.4);
  expect(burst.mock.calls.slice(0, 2).map(([element, , , span]) => [element, span! > 1.5])).toEqual([['stone', true], ['storm', false]]);
});
