import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import { castAt, openStage, roadAt, shotAt } from './casts.ts';

let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

const ahead = (x: number): THREE.Vector3 => new THREE.Vector3(x, 0.4, 0);

async function recorded() {
  const stage = await openStage();
  const show = vi.spyOn(stage.effects.pieces, 'show');
  const spots = (): THREE.Vector3[] => show.mock.calls.map(([, at]) => at);
  return { ...stage, show, spots };
}

it('plays stone columns one after the other along the road, towards the target', async () => {
  const { effects, play, attacks, show, spots } = await recorded();
  attacks.ishigaki(effects, shotAt([ahead(1.6)], { road: roadAt(0) }));
  play(0.04);
  const early = spots().length;
  play(0.26);
  expect(early).toBeGreaterThan(0);
  expect(early).toBeLessThan(spots().length);
  expect(show.mock.calls.every(([shape, at, { from }]) => shape === 'column' && from!.y < at.y)).toBe(true);
  expect(spots().length).toBeGreaterThanOrEqual(7);
  const places = spots().map(({ x }) => x);
  expect(places).toEqual(places.toSorted((a, b) => a - b));
  expect(places[0]).toBeGreaterThan(0.5);
  for (const { z } of spots()) expect(z).toBeCloseTo(0);
  play(1);
  expect(show.mock.calls.every(([, , { span }]) => span < 1.5)).toBe(true);
});

it('follows a road that turns', async () => {
  const { effects, play, attacks, spots } = await recorded();
  const road = [[2, 3], [2, 2], [1, 1], [0, 0], [-1, 0], [-2, 0]].map(([x, z], i) => ({ at: new THREE.Vector3(x, -0.12, z), order: 6 - i }));
  attacks.ishigaki(effects, shotAt([new THREE.Vector3(1.8, 0.4, 1.8)], { road }));
  play(0.5);
  for (const { x, z } of spots()) expect(Math.min(...[[0, 0, 1, 1], [1, 1, 2, 2], [2, 2, 2, 3]].map(([ax, az, bx, bz]) => {
    const line = new THREE.Line3(new THREE.Vector3(ax, 0, az), new THREE.Vector3(bx, 0, bz));
    const at = new THREE.Vector3(x, 0, z);
    return line.closestPointToPoint(at, true, new THREE.Vector3()).distanceTo(at);
  }))).toBeLessThan(0.1);
});

it('plays a line on each side when enemies come from both, and no more', async () => {
  const { effects, play, attacks, spots } = await recorded();
  const mark = vi.spyOn(effects.rings, 'mark');
  attacks.ishigaki(effects, shotAt([ahead(1.6), ahead(-1.6), ahead(2)], { road: roadAt(0) }));
  play(0.5);
  expect(spots().filter(({ x }) => x > 0).length).toBe(spots().filter(({ x }) => x < 0).length);
  expect(spots().length).toBeLessThanOrEqual(16);
  expect(mark.mock.calls.length).toBeLessThanOrEqual(5);
});

it('aims straight at the target without a road', async () => {
  const { effects, play, attacks, spots } = await recorded();
  attacks.ishigaki(effects, shotAt([new THREE.Vector3(1.5, 0.4, 1.5)], { road: [] }));
  play(0.5);
  expect(spots().length).toBeGreaterThanOrEqual(7);
  for (const { x, z } of spots()) expect(x).toBeCloseTo(z);
});

it('breaks the earth where the columns come out', async () => {
  const { attackOf } = await openStage();
  const { rings, streams } = attackOf('ishigaki', shotAt([ahead(1.6)], { road: roadAt(0) }));
  expect(rings.length).toBeGreaterThan(0);
  expect(rings.every((name) => name.startsWith('mark:'))).toBe(true);
  expect(streams).toEqual([]);
});

it('shakes the ground and raises dust with Rempart, but leaves the stones to the zone', async () => {
  const { effects, play, powers, show } = await recorded();
  const quake = vi.spyOn(effects, 'quake');
  const emit = vi.spyOn(effects.sparks, 'emit');
  const burst = vi.spyOn(effects.rings, 'burst');
  const cast = castAt([], { road: roadAt(0), radius: 4.33 });
  powers.ishigaki(effects, cast);
  play(1);
  expect(quake).toHaveBeenCalledExactlyOnceWith(cast.center, cast.radius, 0.5);
  expect(emit.mock.calls.length).toBeGreaterThan(20);
  expect(emit.mock.calls.every(([{ look, at }]) => look === 'dust' && [at.x, at.y, at.z].every(Number.isFinite))).toBe(true);
  expect(show).not.toHaveBeenCalled();
  expect(burst).not.toHaveBeenCalled();
});

it('keeps the columns with reduced motion', async () => {
  calm = true;
  const { effects, play, attacks, spots } = await recorded();
  attacks.ishigaki(effects, shotAt([ahead(1.6)], { road: roadAt(0) }));
  play(0.5);
  expect(spots().length).toBeGreaterThanOrEqual(7);
});
