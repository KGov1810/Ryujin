import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { castAt, crowdOf, openStage, roadAt, shotAt } from './casts.ts';
import type { Cast } from '../src/scene/spells.ts';

let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

const FRAME = 1 / 30;
const HALF_CONE = Math.PI / 6;
const FILM_FLAMES = 107;
const TRACE_END = 4;
const ROAD_LINE = 2;
const gap = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const target = new THREE.Vector3(2, 0.4, 2);
const marchers = Array.from({ length: 6 }, (_, i) => new THREE.Vector3(i * 1.3 - 3.2, 0, ROAD_LINE));
const winding: Cast['road'] = [...roadAt(ROAD_LINE).slice(0, 15), ...[3.7, 5.4, 7.1].map((z, i) => ({ at: new THREE.Vector3(0, -0.12, z), order: 15 + i }))];

async function watch(run: (stage: Awaited<ReturnType<typeof openStage>>) => void) {
  const stage = await openStage();
  const { effects, play } = stage;
  const covers: { cells: THREE.Vector3[]; widths: number[]; from: THREE.Vector3; reach: number; start: number; end: number; grown: number }[] = [];
  const flames: { at: THREE.Vector3; height: number; start: number; end: number }[] = [];
  const sparks: { look: string; at: THREE.Vector3; start: number; end: number }[] = [];
  let now = 0;
  vi.spyOn(effects.spreads, 'cover').mockImplementation((look, cells, { from, reach, width, grow, hold, fade }) => {
    expect(look).toBe('scorch');
    covers.push({ cells: cells.map((cell) => cell.clone()), widths: [width].flat(), from: from.clone(), reach, start: now, end: now + grow + hold + fade, grown: now + grow });
  });
  vi.spyOn(effects.ribbons, 'blade').mockImplementation((element, at, { radius, tilt }, _, span) => {
    expect(element).toBe('fire');
    flames.push({ at: at.clone(), height: at.y + radius * 0.94 * Math.abs(Math.sin(tilt)), start: now, end: now + span });
  });
  vi.spyOn(effects.sparks, 'emit').mockImplementation(({ look, at, span }) => void sparks.push({ look, at: at.clone(), start: now, end: now + span }));
  const quake = vi.spyOn(effects, 'onQuake');
  run(stage);
  for (; now < TRACE_END + 1; now += FRAME) play(1 / 60);
  return { covers, flames, sparks, quake };
}

const attack = (points: Parameters<typeof shotAt>[0], from = new THREE.Vector3(0.5, 1.5, 0.5)) => watch(({ effects, attacks }) => attacks.okibi(effects, shotAt(points, { from })));
const power = (cast: Cast) => watch(({ effects, powers }) => powers.okibi(effects, cast));

describe('Souffle ardent', () => {
  it('stays inside the cone that burns the enemies', async () => {
    const { covers, flames } = await attack([target]);
    const aim = Math.atan2(target.z, target.x);
    for (const at of [...covers[0]!.cells, ...flames.map((flame) => flame.at)]) {
      const off = Math.atan2(at.z, at.x) - aim;
      expect(Math.abs(off)).toBeLessThan(HALF_CONE);
    }
  });

  it('chars the ground under its target within 0.26 s, then lets it go before 1.5 s', async () => {
    const { covers, flames, sparks } = await attack([target]);
    expect(covers).toHaveLength(1);
    const [{ cells, start, end }] = covers as [(typeof covers)[number]];
    expect(start).toBeLessThanOrEqual(0.1);
    expect(Math.min(...cells.map((cell) => gap(cell, target)))).toBeLessThan(0.6);
    for (const last of [end, ...flames.map((flame) => flame.end), ...sparks.map((spark) => spark.end)]) expect(last).toBeLessThanOrEqual(1.5);
    expect(flames.some((flame) => flame.start <= 0.26 && gap(flame.at, target) < 1.2)).toBe(true);
  });

  it('chars the ground, not the air, under a glider', async () => {
    const { covers } = await attack([target.clone().setY(1.6)]);
    for (const { y } of covers[0]!.cells) expect(y).toBeLessThanOrEqual(0);
  });
});

describe.each(Object.entries({ straight: castAt(marchers), winding: castAt(marchers, { road: winding }), 'without enemies': castAt([]), 'without a road': castAt(crowdOf(5), { road: [] }) }))('Brasier on a %s road', (_, cast) => {
  it('starts at the dragon and burns the road around it, up to the edge of its zone', async () => {
    const { covers } = await power(cast);
    expect(covers).toHaveLength(1);
    const [{ cells, from }] = covers as [(typeof covers)[number]];
    expect(gap(from, cast.center)).toBeLessThan(1.6);
    for (const { at } of cast.road.filter((cell) => gap(cell.at, cast.center) < cast.radius * 0.8)) expect(Math.min(...cells.map((cell) => gap(cell, at)))).toBeLessThan(0.5);
    const farthest = Math.max(...cells.map((cell) => gap(cell, cast.center)));
    expect(farthest).toBeGreaterThan(cast.radius * 0.9);
    expect(farthest).toBeLessThan(cast.radius * 0.97);
  });

  it('draws claws, never a disc', async () => {
    const { covers } = await power(cast);
    const reaches = Array.from({ length: 24 }, (_, i) => Math.max(0, ...covers[0]!.cells.filter((cell) => Math.floor(((Math.atan2(cell.z, cell.x) + Math.PI) / (2 * Math.PI)) * 24) % 24 === i).map((cell) => gap(cell, cast.center))));
    expect(Math.max(...reaches)).toBeGreaterThan(2 * reaches.toSorted((a, b) => a - b)[6]!);
  });

  it('sharpens every claw to a point, without a knob at its end', async () => {
    const { covers } = await power(cast);
    const { cells, widths } = covers[0]!;
    expect(cells.length).toBeLessThanOrEqual(170);
    const isEnd = (cell: THREE.Vector3, i: number): boolean => {
      const sides = cells.filter((other, j) => i !== j && gap(other, cell) > 0.01 && gap(other, cell) < widths[i]! * 1.2).map((other) => Math.atan2(other.z - cell.z, other.x - cell.x)).toSorted((a, b) => a - b);
      return Math.max(...sides.map((side, j) => (sides[j + 1] ?? sides[0]! + 2 * Math.PI) - side)) > 1.3 * Math.PI;
    };
    const ends = cells.flatMap((cell, i) => (isEnd(cell, i) ? [widths[i]!] : []));
    expect(ends.length).toBeGreaterThanOrEqual(6);
    for (const width of ends) expect(width).toBeLessThanOrEqual(0.16);
  });

  it('keeps at most 60 % of the flames of the film', async () => {
    const { flames } = await power(cast);
    expect(flames.length).toBeGreaterThan(30);
    for (const { start } of flames) expect(flames.filter((flame) => flame.start <= start && flame.end > start).length).toBeLessThanOrEqual(FILM_FLAMES * 0.6);
  });

  it('ends its fire before 2.5 s and its trace before 4 s', async () => {
    const { covers, flames, sparks } = await power(cast);
    for (const { end } of [...flames, ...sparks]) expect(end).toBeLessThanOrEqual(2.5);
    expect(covers[0]!.end).toBeGreaterThan(3.5);
    expect(covers[0]!.end).toBeLessThanOrEqual(TRACE_END);
  });
});

it.each([4.33, 6.06, 7.79, 9.53])('burns nearly the whole of a zone of %f in the same time, without spilling over', async (radius) => {
  const { HALF_STROKE } = await import('../src/scene/spreads.ts');
  const { covers, flames } = await power(castAt([], { radius }));
  const { cells, widths, from, reach } = covers[0]!;
  const farthest = Math.max(...cells.map((cell, i) => cell.length() + widths[i]! * HALF_STROKE));
  expect(farthest / radius).toBeGreaterThan(0.92);
  expect(farthest / radius).toBeLessThan(0.98);
  expect(Math.max(...cells.map((cell) => gap(cell, from))) / reach).toBeCloseTo(0.67, 1);
  for (const { at } of flames) expect(gap(at, new THREE.Vector3())).toBeLessThan(radius);
});

it('keeps its tall flames off the enemies', async () => {
  const { flames } = await power(castAt(marchers, { road: [] }));
  for (const { at, height } of flames.filter((flame) => flame.height > 0.75 && flame.start > 0.3)) for (const enemy of marchers) expect(at.z > enemy.z && gap(at, enemy) < 0.4, `${height}`).toBe(false);
});

it('chars the same ground without a tremor and with fewer flames when animations are reduced', async () => {
  const usual = await power(castAt(marchers));
  vi.resetModules();
  calm = true;
  const quiet = await power(castAt(marchers));
  expect(quiet.covers[0]!.cells.map((cell) => cell.toArray())).toEqual(usual.covers[0]!.cells.map((cell) => cell.toArray()));
  expect(usual.quake).toHaveBeenCalled();
  expect(quiet.quake).not.toHaveBeenCalled();
  expect(quiet.sparks.length).toBeLessThan(usual.sparks.length * 0.6);
  expect(quiet.flames.length).toBeLessThan(usual.flames.length * 0.6);
});
