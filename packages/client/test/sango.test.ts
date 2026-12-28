import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import type { PieceStyle } from '../src/scene/pieces.ts';
import type { StreamStyle } from '../src/scene/streams.ts';
import type { Cast } from '../src/scene/spells.ts';
import { castAt, openStage, shotAt } from './casts.ts';

const RANGE_FOUR = 7.79;
const NO_RANGE = 0.87;

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
});

async function watch() {
  const stage = await openStage();
  const { placeOn } = await import('../src/scene/wave.ts');
  const streams: { look: string; path: readonly THREE.Vector3[]; style: StreamStyle; time: number }[] = [];
  const pieces: { shape: string; at: THREE.Vector3; style: PieceStyle; time: number }[] = [];
  let time = 0;
  vi.spyOn(stage.effects.streams, 'run').mockImplementation((look, path, style) => void streams.push({ look, path, style, time }));
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((shape, at, style) => void pieces.push({ shape, at, style, time }));
  const roll = vi.spyOn(stage.effects.waves, 'roll');
  const jet = vi.spyOn(stage.effects.waves, 'jet');
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end - 0.001; time += 1 / 30) stage.play(1 / 60);
  };
  const rolled = (): THREE.Vector3[] => [0, 0.25, 0.5, 0.75, 1].map((share) => placeOn(roll.mock.calls[0]![0], share).at);
  return { ...stage, streams, pieces, roll, jet, wait, rolled };
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

it('shoots one jet across its whole reach, with coral on both sides', async () => {
  const { attacks, effects, jet, streams, pieces, wait } = await watch();
  const burst = vi.spyOn(effects.rings, 'burst');
  const shot = shotAt([new THREE.Vector3(3, 2, 0), new THREE.Vector3(5, 0.4, 0)], { radius: RANGE_FOUR });
  attacks.sango(effects, shot);
  wait(0.1);
  expect(jet).toHaveBeenCalledOnce();
  const [from, to] = jet.mock.calls[0]!;
  expect(from).toEqual(shot.from);
  expect(flat(from, to)).toBeCloseTo(RANGE_FOUR);
  wait(1);
  expect(burst).not.toHaveBeenCalled();
  expect(streams.map(({ look }) => look)).toEqual(['sand']);
  expect(new Set(pieces.map(({ shape }) => shape))).toEqual(new Set(['coral']));
  for (const side of [-1, 1]) expect(pieces.filter(({ at }) => Math.sign(at.z) === side).length).toBeGreaterThanOrEqual(4);
  for (const { at, style, time } of pieces) {
    expect(at.y).toBeLessThanOrEqual(0);
    expect(time + style.span).toBeLessThanOrEqual(1.5);
  }
  for (const { path } of streams) for (const at of path) expect(at.y).toBeLessThanOrEqual(0);
});

it('rolls one wave from the sanctuary up the road, with sand behind it', async () => {
  const { powers, effects, roll, rolled, streams, wait } = await watch();
  const quake = vi.spyOn(effects, 'quake');
  const cast = castAt([], { radius: NO_RANGE });
  powers.sango(effects, cast);
  wait(0.3);
  expect(roll).toHaveBeenCalledOnce();
  expect(quake).toHaveBeenCalledExactlyOnceWith(cast.center, 7.8, 0.5);
  const path = rolled();
  for (const at of path) expect(at.z).toBeCloseTo(2, 0);
  expect(path.at(-1)!.x - path[0]!.x).toBeGreaterThan(6);
  expect(path.at(-1)!.x - path[0]!.x).toBeLessThan(RANGE_FOUR);
  expect((path.at(-1)!.x + path[0]!.x) / 2).toBeCloseTo(0, 0);
  const [sand] = streams;
  expect(sand!.look).toBe('sand');
  expect(sand!.style.width).toBeLessThan(3.2);
  expect(flat(sand!.path[0]!, path[0]!)).toBeLessThan(0.5);
  expect(flat(sand!.path.at(-1)!, path.at(-1)!)).toBeLessThan(0.5);
});

const cells = [[8.7, 3], [9.5, 4.5], [8.7, 6], [6.9, 6], [5.2, 6], [3.5, 6], [1.7, 6], [2.6, 7.5], [1.7, 9], [3.5, 9], [5.2, 9], [6.9, 9], [8.7, 9], [9.5, 10.5], [8.7, 12]] as const;
const winding: Cast['road'] = cells.map(([x, z], i) => ({ at: new THREE.Vector3(x, -0.12, z), order: cells.length - i }));

it.each([['below the dragon', 4.3, 7.5, 9, -1], ['near a hairpin', 8, 4.5, 6, 1]])('takes the straight stretch %s and runs against the enemies', async (_, x, z, row, way) => {
  const { powers, effects, rolled, wait } = await watch();
  powers.sango(effects, castAt([], { center: new THREE.Vector3(x, 0, z), radius: NO_RANGE, road: winding }));
  wait(0.3);
  const path = rolled();
  for (const at of path.slice(1, -1)) expect(Math.abs(at.z - row)).toBeLessThan(0.8);
  expect((path.at(-1)!.x - path[0]!.x) * way).toBeGreaterThan(5);
});

it.each([['at the top of the road', 3], ['at the bottom of the road', 9]])('rolls over the enemies near the dragon, %s', async (_, row) => {
  const { powers, effects, rolled, wait } = await watch();
  const road: Cast['road'] = [3, 6, 9].flatMap((z, turn) => Array.from({ length: 6 }, (_cell, i) => ({ at: new THREE.Vector3(turn % 2 ? 8.7 - i * 1.73 : i * 1.73, -0.12, z), order: 18 - turn * 6 - i })));
  const group = [3, 4, 5].map((x) => new THREE.Vector3(x, 0.4, row));
  const faraway = new THREE.Vector3(4, 0.4, row === 3 ? 9 : 3);
  powers.sango(effects, castAt([...group, faraway], { center: new THREE.Vector3(4.3, 0, 6), radius: NO_RANGE, road }));
  wait(0.3);
  const path = rolled();
  for (const enemy of group) expect(Math.min(...path.map((at) => flat(at, enemy)))).toBeLessThan(1.2);
  expect(path.at(-1)!.x).toBeLessThan(path[0]!.x);
});

it('leaves coral and starfish one after another, then takes them back in the same order', async () => {
  const { powers, effects, pieces, wait } = await watch();
  powers.sango(effects, castAt([], { radius: NO_RANGE }));
  wait(2.5);
  expect(new Set(pieces.map(({ shape }) => shape))).toEqual(new Set(['coral', 'starfish']));
  for (const shape of ['coral', 'starfish']) expect(pieces.filter((piece) => piece.shape === shape).length).toBeGreaterThanOrEqual(5);
  const laid = pieces.toSorted((a, b) => a.at.x - b.at.x);
  expect(laid[0]!.time).toBeLessThan(laid.at(-1)!.time - 0.5);
  expect(laid[0]!.time + laid[0]!.style.span).toBeLessThan(laid.at(-1)!.time + laid.at(-1)!.style.span - 0.2);
  for (const { at, style, time } of pieces) {
    expect(at.y).toBeLessThan(0.3);
    expect(style.size).toBeLessThan(1.1);
    expect(time + style.span).toBeLessThanOrEqual(2.5);
  }
});

it('still rolls without any road', async () => {
  const { powers, effects, roll, wait } = await watch();
  powers.sango(effects, castAt([], { road: [] }));
  wait(0.3);
  expect(roll).toHaveBeenCalledOnce();
});

it('leaves a small puddle under the enemies the wave does not reach', async () => {
  const { powers, effects, streams, wait } = await watch();
  const far = Array.from({ length: 30 }, (_, i) => new THREE.Vector3(i / 5 - 3, 2, -5));
  powers.sango(effects, castAt([new THREE.Vector3(0, 0.4, 2), ...far], { radius: NO_RANGE }));
  wait(2);
  const puddles = streams.slice(1);
  expect(puddles.length).toBeGreaterThan(4);
  expect(puddles.length).toBeLessThanOrEqual(14);
  for (const { path, style, time } of puddles) {
    for (const at of path) expect(at.y).toBeLessThanOrEqual(0);
    expect(path[0]!.z).toBeLessThan(-4);
    expect(style.width).toBeLessThan(1);
    expect(time + style.span).toBeLessThanOrEqual(2.5);
  }
});
