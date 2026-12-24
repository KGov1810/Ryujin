import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import { castAt, crowdOf, openStage, shotAt } from './casts.ts';

const MOUTH = new THREE.Vector3(0.5, 2, 1.2);
const [first] = crowdOf(1);

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
});

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

async function watch() {
  const stage = await openStage();
  const beam = vi.spyOn(stage.effects.ribbons, 'beam');
  const run = vi.spyOn(stage.effects.streams, 'run');
  const show = vi.spyOn(stage.effects.pieces, 'show');
  return { ...stage, beam, run, show };
}

it('widens its beam and its molten ground with the heat', async () => {
  const { effects, attacks, beam, run } = await watch();
  const widest = (heat: number): [number, number] => {
    vi.clearAllMocks();
    attacks.nichirin(effects, shotAt([first!], { heat }));
    return [Math.max(...beam.mock.calls.map(([, , , width]) => width)), run.mock.calls[0]![2].width];
  };
  const [[cold, small], [hot, large]] = [widest(0), widest(1)];
  expect(hot).toBeGreaterThan(cold * 1.5);
  expect(large).toBeGreaterThan(small * 1.5);
});

it('melts the ground under a flying target', async () => {
  const { effects, attacks, run } = await watch();
  attacks.nichirin(effects, shotAt([new THREE.Vector3(3, 2, 2)]));
  const [look, path] = run.mock.calls[0]!;
  expect(look).toBe('molten');
  for (const at of path) expect(at.y).toBeLessThanOrEqual(0);
});

it('raises one sun out of the ground, even without any enemy', async () => {
  const { effects, play, powers, beam, show } = await watch();
  powers.nichirin(effects, castAt([]));
  play(1.5);
  expect(show).toHaveBeenCalledTimes(1);
  const [shape, , { from, span }] = show.mock.calls[0]!;
  expect(shape).toBe('sun');
  expect(from!.y).toBeLessThan(-2);
  expect(span).toBeLessThanOrEqual(2.5);
  expect(beam).not.toHaveBeenCalled();
});

it.each([[1, 1], [12, 12], [40, 12]])('burns %i enemies with %i rays, all at the same time', async (count, rays) => {
  const { effects, play, powers, beam, run } = await watch();
  powers.nichirin(effects, castAt(crowdOf(count), { road: [] }));
  play(0.85);
  const suns = beam.mock.calls.filter(([look]) => look === 'sun');
  expect(new Set(suns.map(([, , { x, z }]) => `${x},${z}`)).size).toBe(rays);
  play(1);
  expect(run.mock.calls.length).toBeLessThanOrEqual(28);
});

it('sends its rays from the mouth of its last attack', async () => {
  const { effects, play, attacks, powers, beam } = await watch();
  attacks.nichirin(effects, shotAt([first!], { from: MOUTH }));
  play(0.3);
  beam.mockClear();
  powers.nichirin(effects, castAt(crowdOf(5)));
  play(1);
  expect(beam).toHaveBeenCalled();
  for (const [, from] of beam.mock.calls) expect(from.distanceTo(MOUTH)).toBeLessThan(0.01);
});

it('follows an enemy wherever he walks', async () => {
  const { effects, play, powers, beam } = await watch();
  const walker = new THREE.Vector3(3, 0.4, 2);
  powers.nichirin(effects, castAt([walker], { walks: [(seconds) => walker.clone().setX(walker.x - 1.6 * seconds)] }));
  play(1.5);
  const reached = beam.mock.calls.map(([, , to]) => to);
  const steps = reached.map((to) => flat(to, walker));
  expect(steps).toEqual(steps.toSorted((a, b) => a - b));
  expect(steps.at(-1)).toBeCloseTo(1.6 * 1.32, 1);
  for (const to of reached) expect(to.x).toBeLessThan(walker.x);
});

it.each([20, 40])('burns %i enemies with 110 sparks at most', async (count) => {
  const { powerOf } = await openStage();
  expect(powerOf('nichirin', castAt(crowdOf(count))).sparks.length).toBeLessThanOrEqual(110);
});
