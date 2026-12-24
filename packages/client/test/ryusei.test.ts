import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import type { PieceStyle } from '../src/scene/pieces.ts';
import type { StreamStyle } from '../src/scene/streams.ts';
import { castAt, crowdOf, openStage, roadAt, shotAt } from './casts.ts';

const AREA = 2.6;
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
  const stones: { at: THREE.Vector3; end: THREE.Vector3; time: number; span: number }[] = [];
  let time = 0;
  vi.spyOn(stage.effects.streams, 'run').mockImplementation((look, path, style) => void streams.push({ look, path, style, time }));
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((shape, at, style) => void pieces.push({ shape, at, style, time }));
  vi.spyOn(stage.effects.crystals, 'toss').mockImplementation((_, at, velocity, __, span, gravity = 9) => void stones.push({ at, end: at.clone().addScaledVector(velocity.clone().setY(0), (2 * velocity.y) / gravity), time, span }));
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end - 0.001; time += 1 / 30) stage.play(1 / 60);
  };
  return { ...stage, streams, pieces, stones, wait };
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const five = (): [THREE.Vector3, ...THREE.Vector3[]] => [new THREE.Vector3(3, 2, 2), ...crowdOf(4)];

it('plants one star per strike in torn earth, one after another, on the ground under a flying target', async () => {
  const { attacks, effects, streams, pieces, wait } = await watch();
  const targets = five();
  attacks.ryusei(effects, shotAt(targets));
  wait(0.26);
  expect(streams).toHaveLength(1);
  wait(1.8);
  expect(streams.map(({ look }) => look)).toEqual(Array(5).fill('gouge'));
  for (const { path } of streams) for (const at of path) expect(at.y).toBeLessThanOrEqual(0);
  expect(new Set(pieces.map(({ shape }) => shape))).toEqual(new Set(['star']));
  const falling = pieces.filter(({ style }) => style.from);
  expect(falling).toHaveLength(5);
  expect(new Set(falling.map(({ time }) => time.toFixed(2))).size).toBe(5);
  for (const { at, style, time } of pieces) {
    expect(at.y).toBeLessThan(0.1);
    expect(Math.min(...targets.map((target) => flat(target, at)))).toBeLessThan(0.8);
    expect(time + style.span).toBeLessThanOrEqual(2);
  }
});

it.each([['no enemy', 0], ['three enemies', 3], ['forty enemies', 40]])('ploughs one slanted, winding trench within the zone it crushes (%s)', async (_, count) => {
  const { powers, effects, streams, pieces, stones, wait } = await watch();
  const quake = vi.spyOn(effects, 'quake');
  const dim = vi.spyOn(effects, 'dim');
  const place = new THREE.Vector3(3, 0, 2);
  const points = Array.from({ length: count }, (__, i) => new THREE.Vector3(3 + Math.cos((i * 2 * Math.PI) / count), 0, 2 + Math.sin((i * 2 * Math.PI) / count)));
  powers.ryusei(effects, castAt(points, { place, radius: 0.87 }));
  wait(2.6);
  expect(streams.map(({ look }) => look)).toEqual(['gouge']);
  const [{ path, style, time }] = streams as [Poured];
  expect(time + style.span).toBeLessThanOrEqual(2.5);
  const [tail, nose] = [path[0]!, path.at(-1)!];
  const slant = Math.abs(Math.atan2(nose.z - tail.z, nose.x - tail.x));
  expect(Math.min(slant, Math.PI - slant)).toBeGreaterThan(0.4);
  expect(flat(tail, nose)).toBeGreaterThan(3.5);
  expect(flat(tail, nose)).toBeLessThan(4.5);
  const axis = new THREE.Line3(tail, nose);
  expect(Math.max(...path.map((at) => axis.closestPointToPoint(at, true, new THREE.Vector3()).distanceTo(at)))).toBeGreaterThan(0.06);
  for (const at of path) expect(flat(at, place)).toBeLessThan(AREA);
  expect(stones.length).toBeGreaterThanOrEqual(40);
  for (const { end, time: start, span } of stones) {
    expect(flat(end, place)).toBeLessThan(AREA + 0.3);
    expect(start + span).toBeLessThanOrEqual(2.5);
  }
  const shards = pieces.filter(({ shape }) => shape === 'star');
  expect(shards.length).toBeGreaterThanOrEqual(12);
  for (const { at } of shards) expect(flat(at, place)).toBeLessThanOrEqual(AREA);
  for (const piece of pieces) expect(piece.time + piece.style.span).toBeLessThanOrEqual(2.5);
  expect(new Set(pieces.map(({ shape }) => shape)).size).toBeLessThanOrEqual(4);
  expect(quake).toHaveBeenCalledExactlyOnceWith(expect.anything(), AREA, 0.6);
  expect(dim).toHaveBeenCalledOnce();
  expect(dim.mock.calls[0]![0]).toBeLessThanOrEqual(1 / 3);
});

it('keeps its stars pale gold for about half of their life', async () => {
  const { attacks, effects, pieces, wait } = await watch();
  attacks.ryusei(effects, shotAt([new THREE.Vector3(3, 0, 2)]));
  wait(2);
  const [gold, ...cooler] = pieces;
  const end = Math.max(...pieces.map(({ time, style }) => time + style.span));
  expect(gold!.style.span / end).toBeGreaterThan(0.45);
  expect(cooler).toHaveLength(2);
  expect(new Set(pieces.map(({ at }) => at.toArray().join())).size).toBe(1);
});

it('comes down from the top of the screen, whatever way the road goes', async () => {
  for (const turn of [0, 1, 2, 3, 4, 5]) {
    const { powers, effects, streams, pieces, wait } = await watch();
    const axis = new THREE.Vector3(0, 1, 0);
    const road = roadAt(0).map(({ at, order }) => ({ at: at.applyAxisAngle(axis, turn), order }));
    powers.ryusei(effects, castAt([], { place: new THREE.Vector3(), road }));
    wait(1);
    const { path } = streams[0]!;
    expect(path.at(-1)!.z).toBeGreaterThan(path[0]!.z);
    const heart = pieces.find(({ style }) => style.from && style.from.y > 2)!;
    expect(heart.style.from!.z).toBeLessThan(0);
    vi.restoreAllMocks();
  }
});

it('leaves out most of the stones with reduced motion, not the trench', async () => {
  calm = true;
  const { powers, effects, streams, stones, wait } = await watch();
  powers.ryusei(effects, castAt([]));
  wait(2.6);
  expect(streams).toHaveLength(1);
  expect(stones.length).toBeLessThan(30);
});
