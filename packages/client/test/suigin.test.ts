import { dragons, TICKS_PER_SECOND } from '@ryujin/sim';
import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import { castAt, crowdOf, openStage, shotAt } from './casts.ts';

const FLYING = new THREE.Vector3(3, 2, 2);
const FURY = dragons.suigin.power.fury!.ticks / TICKS_PER_SECOND;

let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

it('shatters into a crown of metal on each target, without any ring', async () => {
  const { attackOf } = await openStage();
  const [first, ...others] = crowdOf(3);
  const { rings, crystals, ribbons, streams } = attackOf('suigin', shotAt([first!, ...others]));
  expect(rings).toEqual([]);
  expect(crystals).toEqual(Array(21).fill('iron'));
  expect(ribbons).toEqual(['trail', 'trail', 'trail']);
  expect(streams).toEqual(['mercury', 'mercury', 'mercury']);
});

it('gathers its metal on the ground under a flying target', async () => {
  const { effects, attacks, play } = await openStage();
  const run = vi.spyOn(effects.streams, 'run');
  attacks.suigin(effects, shotAt([FLYING]));
  play(0.5);
  const [, [home]] = run.mock.calls[0]!;
  expect(home!.y).toBeLessThanOrEqual(0);
  expect(Math.hypot(home!.x - FLYING.x, home!.z - FLYING.z)).toBeLessThan(0.8);
});

it('spreads one round pool under the dragon for the whole power', async () => {
  const { effects, powers, play } = await openStage();
  const run = vi.spyOn(effects.streams, 'run');
  powers.suigin(effects, castAt([]));
  play(1.5);
  expect(run).toHaveBeenCalledTimes(1);
  const [look, [left, right], { width, span }] = run.mock.calls[0]!;
  expect(look).toBe('mercury');
  expect(right!.x - left!.x).toBeGreaterThan(4.5);
  expect(width).toBeGreaterThan(2.5);
  expect(span).toBeGreaterThan(2);
  expect(span).toBeLessThanOrEqual(2.5);
});

it('beats faster and faster', async () => {
  const { effects, powers } = await openStage();
  const emit = vi.spyOn(effects.sparks, 'emit');
  const beats: number[] = [];
  powers.suigin(effects, castAt([]));
  for (let time = 0; time < 2.5; time += 1 / 30) {
    const before = emit.mock.calls.length;
    effects.update(1 / 30);
    if (emit.mock.calls.slice(before).some(([{ look }]) => look === 'smoke')) beats.push(time);
  }
  const gaps = beats.slice(1).map((beat, i) => beat - beats[i]!);
  expect(gaps.length).toBeGreaterThanOrEqual(3);
  expect(gaps.at(-1)).toBeLessThan(gaps[0]!);
});

it('bristles with metal until the end of the fury', async () => {
  const { SPIKES, spikesAt } = await import('../src/scene/casts/suigin.ts');
  const countAt = (age: number): number => spikesAt(age, FURY - age).length;
  expect(countAt(0)).toBe(0);
  for (let age = 0.7; age < FURY - 0.1; age += 0.1) expect(countAt(age), `${age}`).toBeGreaterThan(20);
  expect(countAt(FURY)).toBe(0);
  for (let age = 0; age <= FURY; age += 0.05) expect(countAt(age)).toBeLessThanOrEqual(SPIKES);
});

it('keeps its metal still with reduced motion', async () => {
  const { spikesAt } = await import('../src/scene/casts/suigin.ts');
  const heights = (age: number): number[] => spikesAt(age, FURY - age).map(({ size }) => size.y);
  expect(heights(3)).not.toEqual(heights(3.1));
  calm = true;
  expect(heights(3)).toEqual(heights(3.1));
});
