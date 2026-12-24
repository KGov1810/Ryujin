import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import type { CrystalElement } from '../src/scene/crystals.ts';
import type { PieceStyle } from '../src/scene/pieces.ts';
import type { StreamStyle } from '../src/scene/streams.ts';
import { castAt, openStage, roadAt, shotAt } from './casts.ts';

const TARGET = new THREE.Vector3(3, 0.4, 2);
const END = 2.5;

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
});

interface Grown {
  look: string;
  path: readonly THREE.Vector3[];
  style: StreamStyle;
  time: number;
}

interface Stem {
  element: CrystalElement;
  from: THREE.Vector3;
  to: THREE.Vector3;
  span: number;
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
  const streams: Grown[] = [];
  const stems: Stem[] = [];
  const pieces: Shown[] = [];
  let time = 0;
  vi.spyOn(stage.effects.streams, 'run').mockImplementation((look, path, style) => void streams.push({ look, path, style, time }));
  vi.spyOn(stage.effects.crystals, 'sprout').mockImplementation((element, from, to, _, span) => void stems.push({ element, from, to, span, time }));
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((shape, at, style) => void pieces.push({ shape, at, style, time }));
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end - 0.001; time += 1 / 30) stage.play(1 / 60);
  };
  return { ...stage, streams, stems, pieces, wait };
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

it('throws a seed that sprouts beside the target, without a ring', async () => {
  const { attacks, effects, pieces, wait } = await watch();
  const ring = vi.spyOn(effects.rings, 'burst');
  const debris = vi.spyOn(effects, 'debris');
  attacks.wakaba(effects, shotAt([TARGET]));
  wait(0.26);
  expect(debris).toHaveBeenCalledOnce();
  expect(pieces.filter(({ style }) => style.from)).toHaveLength(2);
  const sprout = pieces.filter(({ shape, style }) => shape === 'leaf' && !style.from);
  expect(sprout).toHaveLength(2);
  for (const { at, style, time } of sprout) {
    expect(flat(at, TARGET)).toBeLessThan(0.8);
    expect(time + style.span).toBeLessThanOrEqual(1.6);
  }
  wait(1);
  expect(ring).not.toHaveBeenCalled();
});

it.each([['a road beside the dragon', roadAt(2)], ['two stretches', [...roadAt(2), ...roadAt(-3).map(({ at, order }) => ({ at, order: order + 100 }))]]])('dives with thorny vines from the dragon into %s', async (_, road) => {
  const { powers, effects, streams, stems, wait } = await watch();
  const cast = castAt([], { road });
  powers.wakaba(effects, cast);
  wait(END);
  const nearest = [...road].map(({ at }) => at).sort((a, b) => flat(a, cast.center) - flat(b, cast.center)).slice(0, 9);
  const ends = streams.map(({ path }) => path.at(-1)!).filter((end) => nearest.some((cell) => flat(cell, end) < 0.3));
  expect(ends.length).toBeGreaterThanOrEqual(5);
  expect(streams.filter(({ path }) => flat(path[0]!, cast.center) < 0.9).length).toBeGreaterThanOrEqual(5);
  for (const { look, style, time } of streams) {
    expect(look).toBe('bark');
    expect(style.height).toBeGreaterThan(0.3);
    expect(time + style.span).toBeLessThanOrEqual(END);
  }
  expect(streams.reduce((sum, { path }) => sum + path.length - 1, 0)).toBeLessThanOrEqual(60);
  const thorns = stems.filter(({ element }) => element === 'bone');
  expect(thorns.length).toBeGreaterThanOrEqual(20);
  for (const { span, time } of stems) expect(time + span).toBeLessThanOrEqual(END);
});

it('throws earth where the vines dive and come out again', async () => {
  const { powers, effects, wait } = await watch();
  const debris = vi.spyOn(effects, 'debris');
  powers.wakaba(effects, castAt([]));
  wait(END);
  expect(debris.mock.calls.length).toBeGreaterThanOrEqual(5);
  for (const [, at] of debris.mock.calls) expect(at.y).toBeLessThanOrEqual(0.1);
});

it('survives a dragon without any road', async () => {
  const { powers, effects, streams, wait } = await watch();
  powers.wakaba(effects, castAt([], { road: [] }));
  wait(1);
  expect(streams).toHaveLength(0);
});
