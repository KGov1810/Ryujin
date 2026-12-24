import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import type { PieceStyle } from '../src/scene/pieces.ts';
import type { StreamStyle } from '../src/scene/streams.ts';
import type { Cast } from '../src/scene/spells.ts';
import { castAt, openStage, roadAt, shotAt } from './casts.ts';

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

function offStream({ path }: Poured, at: THREE.Vector3): number {
  const ground = at.clone().setY(0);
  return Math.min(...path.map((from, i) => new THREE.Line3(from.clone().setY(0), (path[i + 1] ?? from).clone().setY(0)).closestPointToPoint(ground, true, new THREE.Vector3()).distanceTo(ground)));
}

const lengthOf = ({ path }: Poured): number => path.slice(1).reduce((sum, at, i) => sum + flat(at, path[i]!), 0);

it('spits a splat with short arms on the ground under a flying target', async () => {
  const { attacks, effects, streams, pieces, wait } = await watch();
  const ring = vi.spyOn(effects.rings, 'burst');
  attacks.dokunuma(effects, shotAt([FLYING]));
  wait(0.16);
  expect(streams.length).toBeGreaterThanOrEqual(4);
  wait(1);
  expect(ring).not.toHaveBeenCalled();
  for (const { look, path, style } of streams) {
    expect(look).toBe('mud');
    expect(path.length).toBeGreaterThan(1);
    for (const at of path) {
      expect(at.y).toBeLessThanOrEqual(0);
      expect(flat(at, FLYING)).toBeLessThan(1.3);
    }
    expect(style.span).toBeLessThanOrEqual(1.5);
  }
  expect(new Set(streams.map((stream) => lengthOf(stream).toFixed(2))).size).toBeGreaterThanOrEqual(3);
  expect(pieces.filter(({ shape }) => shape === 'bubble').length).toBeGreaterThanOrEqual(2);
});

const detour: Cast['road'] = [...roadAt(2), ...roadAt(-3).map(({ at, order }) => ({ at, order: order + 100 }))];

it.each([['a straight road', roadAt(2)], ['two stretches', detour], ['no road', []]])('keeps the shape of the film with %s', async (_, road) => {
  const { powers, effects, streams, wait } = await watch();
  const cast = castAt([], { road });
  powers.dokunuma(effects, cast);
  wait(2);
  const spots = streams.flatMap(({ path }) => path);
  const across = (axis: 'x' | 'z'): number => Math.max(...spots.map((at) => at[axis])) - Math.min(...spots.map((at) => at[axis]));
  expect(across('x') / cast.radius).toBeGreaterThan(1.6);
  expect(across('x') / cast.radius).toBeLessThan(1.95);
  expect(across('z') / cast.radius).toBeGreaterThan(1);
  expect(across('z') / cast.radius).toBeLessThan(1.6);
  expect(streams).toHaveLength(17);
  expect(streams.filter(({ path }) => flat(path[0]!, cast.center) < 0.2)).toHaveLength(4);
  for (const { look, style, time } of streams) {
    expect(look).toBe('mud');
    expect(time + style.span).toBeLessThanOrEqual(2.5);
  }
});

it.each([4.33, 6.06, 7.79, 9.53].flatMap((radius) => [1, 2, 3].map((away) => [radius, away] as const)))('fills nearly the whole of a zone of %f, with the road %i away', async (radius, away) => {
  const { powers, effects, streams, pieces, wait } = await watch();
  const center = new THREE.Vector3();
  powers.dokunuma(effects, castAt([], { radius, road: roadAt(away) }));
  wait(2);
  const farthest = Math.max(...streams.flatMap(({ path }) => path.map((at) => flat(at, center))));
  expect(farthest / radius).toBeGreaterThan(0.92);
  expect(farthest / radius).toBeLessThan(0.98);
  for (const { at } of pieces) expect(flat(at, center)).toBeLessThan(radius);
});

it.each([2, -2])('lays its trunk on the road %i away and its branches in the grass', async (away) => {
  const { powers, effects, streams, wait } = await watch();
  const cast = castAt([], { road: roadAt(away) });
  powers.dokunuma(effects, cast);
  wait(2);
  const offRoad = (at: THREE.Vector3): number => Math.min(...cast.road.map((cell) => flat(at, cell.at)));
  for (const { at } of cast.road) if (flat(at, cast.center) <= 3.5) expect(Math.min(...streams.map((stream) => offStream(stream, at)))).toBeLessThan(0.6);
  expect(streams.filter(({ path }) => offRoad(path.at(-1)!) > 1).length).toBeGreaterThanOrEqual(6);
});

it('pops mushrooms and bubbles one after another', async () => {
  const { powers, effects, pieces, wait } = await watch();
  powers.dokunuma(effects, castAt([]));
  wait(2.5);
  expect(new Set(pieces.map(({ shape }) => shape))).toEqual(new Set(['mushroom', 'toadstool', 'bubble']));
  const caps = pieces.filter(({ shape }) => shape !== 'bubble');
  for (const mine of [caps, pieces.filter(({ shape }) => shape === 'bubble')]) {
    expect(mine.length).toBeGreaterThanOrEqual(10);
    expect(new Set(mine.map(({ time }) => time.toFixed(1))).size).toBeGreaterThanOrEqual(5);
  }
  expect(caps).toHaveLength(23);
  expect(caps.filter(({ time }) => time < 1).length).toBeGreaterThanOrEqual(15);
  for (const { style } of caps) expect(style.size).toBeLessThan(1.35);
  for (const { at, style, time } of pieces) {
    expect(at.y).toBeLessThanOrEqual(0);
    expect(time + style.span).toBeLessThanOrEqual(2.5);
  }
});

it('leaves a splat at the feet of the enemies between two arms, 11 at most', async () => {
  const { powers, effects, streams, wait } = await watch();
  const far = Array.from({ length: 30 }, (_, i) => new THREE.Vector3(Math.cos(i) * 5.8, 2, Math.sin(i) * 5.8));
  powers.dokunuma(effects, castAt([], { road: [] }));
  wait(2);
  const bare = streams.length;
  streams.length = 0;
  powers.dokunuma(effects, castAt(far, { road: [] }));
  wait(2);
  const splats = (streams.length - bare) / 2;
  expect(splats).toBeGreaterThan(8);
  expect(splats).toBeLessThanOrEqual(11);
  for (const { path } of streams) for (const at of path) expect(at.y).toBeLessThanOrEqual(0);
});
