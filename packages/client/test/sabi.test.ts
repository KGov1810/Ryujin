import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import type { PieceStyle } from '../src/scene/pieces.ts';
import type { Spark } from '../src/scene/sparks.ts';
import type { StreamStyle } from '../src/scene/streams.ts';
import { castAt, crowdOf, openStage, roadAt, shotAt } from './casts.ts';

const FRAME = 1 / 30;
const FLYING = new THREE.Vector3(2.4, 1.95, 2);
let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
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
  const sparks: (Spark & { time: number })[] = [];
  const quakes: number[] = [];
  let time = 0;
  vi.spyOn(stage.effects.streams, 'run').mockImplementation((look, path, style) => void streams.push({ look, path, style, time }));
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((shape, at, style) => void pieces.push({ shape, at, style, time }));
  vi.spyOn(stage.effects.sparks, 'emit').mockImplementation((spark) => void sparks.push({ ...spark, time }));
  stage.effects.onQuake = () => void quakes.push(time);
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end; ) {
      time += FRAME;
      stage.effects.update(FRAME);
    }
  };
  return { ...stage, streams, pieces, sparks, quakes, wait };
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

it.each([1, 5, 40])('eats the ground from his feet to each of %i walking enemies', async (count) => {
  const { powers, effects, streams, wait } = await watch();
  const points = crowdOf(count);
  const walks = points.map((at) => (seconds: number) => at.clone().add(new THREE.Vector3(seconds, 0, 0)));
  powers.sabi(effects, castAt(points, { walks }));
  wait(2.5);
  expect(streams.length).toBeLessThanOrEqual(40);
  for (const walk of walks) expect(Math.min(...streams.map(({ path, style, time }) => flat(path.at(-1)!, walk(time + style.grow))))).toBeLessThan(0.5);
  for (const { look, path } of streams) {
    expect(look).toBe('rust');
    for (const at of path) expect(at.y).toBe(0);
  }
  expect(streams.filter(({ path }) => path[0]!.length() < 1.5).length).toBeGreaterThanOrEqual(count);
});

it.each([['beside him', roadAt(2)], ['on both sides', [...roadAt(2), ...roadAt(-2)]], ['under his feet', roadAt(0)]])('throws 8 slabs off a road %s', async (_, road) => {
  const { powers, effects, pieces, wait } = await watch();
  powers.sabi(effects, castAt(crowdOf(5), { road }));
  wait(1);
  const slabs = pieces.filter(({ shape }) => shape === 'slab');
  expect(slabs).toHaveLength(8);
  for (const { at, style } of slabs) {
    expect(style.from).toBeDefined();
    for (const cell of road) expect(flat(at, cell.at)).toBeGreaterThan(0.6);
  }
});

it.each([1, 5, 40])('drops a plate from each of %i enemies and is over in 2.5 seconds', async (count) => {
  const { powers, effects, streams, pieces, sparks, quakes, wait } = await watch();
  const points = crowdOf(count);
  powers.sabi(effects, castAt(points));
  wait(3);
  const plates = pieces.filter(({ shape }) => shape === 'plate');
  for (const point of points) expect(plates.some(({ at, style }) => flat(style.from!, point) < 0.5 && flat(at, point) < 1.2)).toBe(true);
  expect(quakes).toHaveLength(1);
  expect(quakes[0]).toBeGreaterThan(0.55);
  expect(quakes[0]).toBeLessThan(0.75);
  for (const { time, span } of [...sparks, ...[...streams, ...pieces].map(({ time, style }) => ({ time, span: style.span }))]) expect(time + span).toBeLessThanOrEqual(2.5);
});

it('keeps the rust and stands still with reduced motion', async () => {
  calm = true;
  const { powers, effects, streams, quakes, wait } = await watch();
  const points = crowdOf(5);
  powers.sabi(effects, castAt(points));
  wait(2.5);
  expect(quakes).toHaveLength(0);
  for (const point of points) expect(Math.min(...streams.map(({ path }) => flat(path.at(-1)!, point)))).toBeLessThan(0.5);
});

it('tears a plate from a flying enemy and drops it beside the road', async () => {
  const { attacks, effects, pieces, sparks, wait } = await watch();
  const shot = shotAt([FLYING]);
  attacks.sabi(effects, shot);
  wait(0.25);
  const [plate, ...others] = pieces;
  expect(others).toHaveLength(0);
  expect(plate!.shape).toBe('plate');
  expect(plate!.style.from!.y).toBeGreaterThan(1.5);
  expect(plate!.at.y).toBeLessThan(0.3);
  for (const cell of shot.road) expect(flat(plate!.at, cell.at)).toBeGreaterThan(0.6);
  expect(sparks.filter(({ look }) => look === 'shard').length).toBeLessThanOrEqual(6);
  expect(sparks.some(({ color }) => color === '#6f9483')).toBe(true);
});
