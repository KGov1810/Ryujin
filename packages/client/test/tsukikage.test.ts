import { dragons, TICKS_PER_SECOND } from '@ryujin/sim';
import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import { castAt, openStage, roadAt, shotAt } from './casts.ts';

const TARGET = new THREE.Vector3(3, 0.4, 2);
const FLYING = new THREE.Vector3(3, 2.4, 2);
const ECLIPSE = dragons.tsukikage.power.haste!.ticks / TICKS_PER_SECOND;

let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

it('throws a crescent that strikes a flyer at its height', async () => {
  const { effects, attacks, play } = await openStage();
  const emit = vi.spyOn(effects.sparks, 'emit');
  const blade = vi.spyOn(effects.ribbons, 'blade');
  attacks.tsukikage(effects, shotAt([FLYING]));
  expect(emit.mock.calls.some(([{ look }]) => look === 'crescent')).toBe(true);
  play(0.26);
  expect(blade.mock.lastCall![1].y).toBeGreaterThanOrEqual(FLYING.y);
});

it.each([TARGET, FLYING])('lays the cut shadow on the ground, away from the dragon', async (target) => {
  const { effects, attacks, play } = await openStage();
  const run = vi.spyOn(effects.streams, 'run');
  const shot = shotAt([target]);
  attacks.tsukikage(effects, shot);
  play(0.5);
  expect(run).toHaveBeenCalledTimes(1);
  const [look, [foot, head]] = run.mock.calls[0]!;
  expect(look).toBe('mercury');
  for (const at of [foot!, head!]) expect(at.y).toBeLessThanOrEqual(0);
  expect(head!.distanceTo(shot.from)).toBeGreaterThan(foot!.distanceTo(shot.from));
});

it.each([['in front', roadAt(2)], ['behind', roadAt(-2)], ['nowhere', []]])('draws a large moon with its belly towards the player, the road being %s', async (_, road) => {
  const { effects, powers, play } = await openStage();
  const run = vi.spyOn(effects.streams, 'run');
  powers.tsukikage(effects, castAt([], { road }));
  play(1.5);
  expect(run).toHaveBeenCalledTimes(1);
  const [, [left, right], { width, span }] = run.mock.calls[0]!;
  expect(right!.distanceTo(left!)).toBeCloseTo(8.4);
  expect(right!.x - left!.x).toBeGreaterThan(6.5);
  expect(width).toBeGreaterThan(4);
  expect(span).toBeLessThanOrEqual(2.5);
});

it('lights up every dragon', async () => {
  const { effects, powers, play } = await openStage();
  const beam = vi.spyOn(effects.ribbons, 'beam');
  const countFor = (count: number): number => {
    beam.mockClear();
    powers.tsukikage(effects, castAt([], { dragons: Array.from({ length: count }, (_, i) => new THREE.Vector3(i * 2, 0, 0)) }));
    play(1.5);
    return beam.mock.calls.length;
  };
  const alone = countFor(1);
  expect(countFor(9) - alone).toBe(8 * 4);
});

it('keeps a small crescent over a dragon until the end of the eclipse', async () => {
  const { crescentAt } = await import('../src/scene/casts/tsukikage.ts');
  const foot = new THREE.Vector3(1, 0, 1);
  const sizeAt = (age: number): number => crescentAt(foot, age, ECLIPSE - age).size;
  expect(sizeAt(0.5)).toBe(0);
  for (let age = 1.2; age < ECLIPSE - 0.4; age += 0.2) expect(sizeAt(age)).toBeCloseTo(0.95);
  expect(sizeAt(ECLIPSE)).toBe(0);
  const highAt = (age: number): number => crescentAt(foot, age, 1).at.y;
  expect(highAt(2)).not.toBe(highAt(2.2));
  calm = true;
  expect(highAt(2)).toBe(highAt(2.2));
});
