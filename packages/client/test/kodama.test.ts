import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import type { PieceStyle } from '../src/scene/pieces.ts';
import type { StreamStyle } from '../src/scene/streams.ts';
import type { Cast } from '../src/scene/spells.ts';
import { castAt, openStage, roadAt, shotAt } from './casts.ts';

const TARGET = new THREE.Vector3(3, 0.4, 2);
const END = 2.5;

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
});

interface Branch {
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
  const branches: Branch[] = [];
  const pieces: Shown[] = [];
  let time = 0;
  vi.spyOn(stage.effects.streams, 'run').mockImplementation((look, path, style) => void branches.push({ look, path, style, time }));
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((shape, at, style) => void pieces.push({ shape, at, style, time }));
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end - 0.001; time += 1 / 30) stage.play(1 / 60);
  };
  const of = (shape: string): Shown[] => pieces.filter((piece) => piece.shape === shape);
  return { ...stage, branches, pieces, of, wait };
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

function offBranch({ path }: Branch, at: THREE.Vector3): number {
  const ground = at.clone().setY(0);
  return Math.min(...path.map((from, i) => new THREE.Line3(from.clone().setY(0), (path[i + 1] ?? from).clone().setY(0)).closestPointToPoint(ground, true, new THREE.Vector3()).distanceTo(ground)));
}

it('sends three big spirits onto the target, which leave in petals', async () => {
  const { attacks, effects, of, wait } = await watch();
  const emit = vi.spyOn(effects.sparks, 'emit');
  attacks.kodama(effects, shotAt([TARGET]));
  wait(0.1);
  const spirits = of('spirit');
  expect(spirits).toHaveLength(3);
  for (const { at, style, time } of spirits) {
    expect(style.size).toBeGreaterThanOrEqual(0.75);
    expect(style.from).toBeDefined();
    expect(time + style.span * style.rise!).toBeLessThanOrEqual(0.28);
    expect(flat(at, TARGET)).toBeLessThan(1);
    expect(time + style.span).toBeLessThanOrEqual(0.6);
  }
  const petals = (): number => emit.mock.calls.filter(([{ look }]) => look === 'petal').length;
  expect(petals()).toBe(0);
  wait(1.2);
  expect(petals()).toBeGreaterThanOrEqual(12);
});

const detour: Cast['road'] = [...roadAt(2), ...roadAt(-3).map(({ at, order }) => ({ at, order: order + 100 }))];

it.each([['a straight road', roadAt(2)], ['two stretches', detour], ['no road', []]])('grows the branch of the film with %s', async (_, road) => {
  const { powers, effects, branches, wait } = await watch();
  const cast = castAt([], { road, radius: 0.9 });
  powers.kodama(effects, cast);
  wait(END);
  const spots = branches.flatMap(({ path }) => path);
  const across = (axis: 'x' | 'z'): number => Math.max(...spots.map((at) => at[axis])) - Math.min(...spots.map((at) => at[axis]));
  expect(across('x')).toBeGreaterThan(5.5);
  expect(across('x')).toBeLessThan(7.6);
  expect(across('z')).toBeGreaterThan(3);
  expect(across('z')).toBeLessThan(4.6);
  expect(branches).toHaveLength(17);
  for (const { look, style, time } of branches) {
    expect(look).toBe('bark');
    expect(style.tip).toBeLessThan(style.width);
    expect(time + style.span).toBeLessThanOrEqual(END);
  }
  expect(branches.reduce((sum, { path }) => sum + path.length - 1, 0)).toBeLessThanOrEqual(75);
});

it('keeps thick wood off the road: only thin, low branches cross it', async () => {
  const { powers, effects, branches, wait } = await watch();
  powers.kodama(effects, castAt([]));
  wait(END);
  for (const { path, style: { width, tip } } of branches) {
    path.forEach((at, i) => {
      if (Math.abs(at.z - 2) < 0.4) expect(THREE.MathUtils.lerp(width, tip!, i / (path.length - 1))).toBeLessThan(0.36);
    });
  }
});

it('opens one lotus under the dragon and flowers along the wood, one after another', async () => {
  const { powers, effects, branches, pieces, of, wait } = await watch();
  const cast = castAt([]);
  powers.kodama(effects, cast);
  wait(END);
  expect(new Set(pieces.map(({ shape }) => shape))).toEqual(new Set(['lotus', 'leaf', 'blossom', 'spirit']));
  expect(of('lotus')).toHaveLength(1);
  expect(flat(of('lotus')[0]!.at, cast.center)).toBeLessThan(0.6);
  const flowers = of('blossom');
  expect(flowers.length).toBeGreaterThanOrEqual(34);
  expect(new Set(flowers.map(({ style }) => style.tint)).size).toBeGreaterThanOrEqual(3);
  expect(new Set(flowers.map(({ time }) => time.toFixed(1))).size).toBeGreaterThanOrEqual(6);
  for (const { at } of flowers) expect(Math.min(...branches.map((branch) => offBranch(branch, at)))).toBeLessThan(0.45);
  const spirits = of('spirit');
  expect(spirits).toHaveLength(6);
  for (const { style } of spirits) expect(style.size).toBeGreaterThanOrEqual(0.65);
  for (const { style, time } of pieces) expect(time + style.span).toBeLessThanOrEqual(END);
});

it('lets the wind carry the petals away, all in the same direction', async () => {
  const { powers, effects, wait } = await watch();
  const emit = vi.spyOn(effects.sparks, 'emit');
  powers.kodama(effects, castAt([]));
  wait(1.7);
  emit.mockClear();
  wait(1);
  const petals = emit.mock.calls.map(([spark]) => spark).filter(({ look }) => look === 'petal');
  expect(petals.length).toBeGreaterThanOrEqual(30);
  for (const { velocity } of petals) expect(velocity!.x).toBeGreaterThan(0);
});
