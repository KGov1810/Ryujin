import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import type { PieceStyle } from '../src/scene/pieces.ts';
import type { Cast } from '../src/scene/spells.ts';
import type { StreamStyle } from '../src/scene/streams.ts';
import { castAt, crowdOf, openStage, roadAt, shotAt } from './casts.ts';

const FLYING = new THREE.Vector3(3, 2, 2);

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
});

interface Poured {
  look: string;
  path: readonly THREE.Vector3[];
  style: StreamStyle;
  time: number;
}

interface Shown {
  shape: string;
  at: THREE.Vector3;
  style: PieceStyle;
  time: number;
}

async function watch() {
  const stage = await openStage();
  const streams: Poured[] = [];
  const pieces: Shown[] = [];
  let time = 0;
  vi.spyOn(stage.effects.streams, 'run').mockImplementation((look, path, style) => void streams.push({ look, path, style, time }));
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((shape, at, style) => void pieces.push({ shape, at, style, time }));
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end - 0.001; time += 1 / 30) stage.play(1 / 60);
  };
  return { ...stage, streams, pieces, wait };
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const heightOf = ({ size }: PieceStyle): number => (typeof size === 'number' ? size : size.y);

it('throws a bomb of dark rock that bursts on the ground under a flying target', async () => {
  const { attacks, effects, streams, pieces, wait } = await watch();
  const shot = shotAt([FLYING]);
  attacks.kazan(effects, shot);
  expect(new Set(pieces.map(({ shape }) => shape))).toEqual(new Set(['sun', 'block']));
  for (const { style } of pieces) expect(flat(style.from!, shot.from)).toBeLessThan(0.6);
  wait(0.23);
  expect(streams.length).toBeGreaterThanOrEqual(4);
  wait(2);
  for (const { look, path, style, time } of streams) {
    expect(look).toBe('lava');
    expect(time + style.span).toBeLessThanOrEqual(2);
    for (const at of path) {
      expect(at.y).toBeLessThanOrEqual(0);
      expect(flat(at, FLYING)).toBeLessThan(1.3);
    }
  }
});

it('hardens the splash into dark slabs, one after another', async () => {
  const { attacks, effects, pieces, wait } = await watch();
  attacks.kazan(effects, shotAt([FLYING]));
  wait(2);
  const slabs = pieces.filter(({ shape }) => shape === 'column');
  expect(slabs.length).toBeGreaterThanOrEqual(8);
  expect(new Set(slabs.map(({ time }) => time.toFixed(2))).size).toBeGreaterThanOrEqual(4);
  for (const { at, style, time } of slabs) {
    expect(at.y).toBeLessThanOrEqual(0);
    expect(flat(at, FLYING)).toBeLessThan(1.2);
    expect(heightOf(style)).toBeLessThan(0.4);
    expect(time + style.span).toBeLessThanOrEqual(2);
  }
});

it.each([2, 6, 14, 30])('cracks the ground under each of %i enemies during an eruption', async (count) => {
  const { attackOf, attacks, effects, play } = await openStage();
  const [first, ...others] = crowdOf(count);
  const { rings, streams, pieces, crystals, sparks } = attackOf('kazan', shotAt([first!, ...others], { special: true }));
  expect(rings).toEqual(Array(Math.min(count, 14)).fill('mark:rupture'));
  expect(streams.length).toBeGreaterThanOrEqual(2);
  expect(streams.length).toBeLessThanOrEqual(6);
  expect(pieces.length).toBeLessThanOrEqual(16);
  expect(crystals.length).toBeLessThanOrEqual(24);
  expect(sparks.length).toBeLessThanOrEqual(40);
  const mark = vi.spyOn(effects.rings, 'mark');
  attacks.kazan(effects, shotAt([FLYING], { special: true }));
  play(0.2);
  expect(mark.mock.calls[0]![2].ground ?? 0).toBeLessThanOrEqual(0);
});

const detour: Cast['road'] = [...roadAt(2), ...roadAt(-3).map(({ at, order }) => ({ at, order: order + 100 }))];

it.each([['a straight road', roadAt(2)], ['two stretches', detour], ['no road', []]])('raises one volcano whose lava reaches the road (%s)', async (_, road) => {
  const { powers, effects, streams, pieces, wait } = await watch();
  const quake = vi.spyOn(effects, 'quake');
  const cast = castAt([], { road, dragons: [new THREE.Vector3()], radius: 4.33 });
  powers.kazan(effects, cast);
  wait(2.5);
  const [volcano, ...more] = pieces.filter(({ shape }) => shape === 'volcano');
  expect(more).toEqual([]);
  expect(heightOf(volcano!.style)).toBeLessThanOrEqual(1.6);
  expect(volcano!.time + volcano!.style.span * volcano!.style.rise!).toBeLessThanOrEqual(0.5);
  expect(volcano!.time + volcano!.style.span).toBeLessThanOrEqual(2.5);
  expect(volcano!.at.z).toBeLessThan(-0.8);
  expect(quake).toHaveBeenCalledOnce();
  const spots = streams.flatMap(({ path }) => path);
  const across = Math.max(...spots.map(({ x }) => x)) - Math.min(...spots.map(({ x }) => x));
  expect(across).toBeGreaterThan(3.5);
  expect(across).toBeLessThan(cast.radius * 2 * 0.7);
  expect(streams.filter(({ path }) => path.at(-1)!.z > 1).length).toBeGreaterThanOrEqual(4);
  expect(new Set(pieces.map(({ shape }) => shape)).size).toBeLessThanOrEqual(4);
  for (const { look, style, time } of streams) {
    expect(look).toBe('lava');
    expect(time + style.span).toBeLessThanOrEqual(2.5);
  }
});

it('pours the lava down the side of the volcano, never through the air', async () => {
  const { powers, effects, streams, pieces, wait } = await watch();
  powers.kazan(effects, castAt([], { dragons: [new THREE.Vector3()] }));
  wait(2.5);
  const { at, style, time } = pieces.find(({ shape }) => shape === 'volcano')!;
  const high = streams.filter(({ path }) => path.some(({ y }) => y > 0.1));
  expect(high.length).toBeGreaterThanOrEqual(4);
  for (const { path, ...stream } of high) {
    expect(path[0]!.y).toBeGreaterThan(path.at(-1)!.y);
    for (const spot of path) if (spot.y > 0.1) expect(flat(spot, at)).toBeLessThan(1.4);
    expect(stream.time + stream.style.span).toBeLessThanOrEqual(time + style.span * (1 - style.fall!) + 0.1);
  }
});

it.each([[0, -1.5], [-1, -1.2], [1, -1.2]])('keeps the volcano off a neighbour at %f, %f', async (x, z) => {
  const { powers, effects, pieces, wait } = await watch();
  const neighbour = new THREE.Vector3(x, 0, z);
  powers.kazan(effects, castAt([], { dragons: [new THREE.Vector3(), neighbour] }));
  wait(1);
  expect(flat(pieces.find(({ shape }) => shape === 'volcano')!.at, neighbour)).toBeGreaterThan(1.3);
});
