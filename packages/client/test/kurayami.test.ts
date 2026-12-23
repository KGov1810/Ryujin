import * as THREE from 'three';
import { beforeEach, expect, it, vi } from 'vitest';
import type { PieceStyle } from '../src/scene/pieces.ts';
import type { StreamStyle } from '../src/scene/streams.ts';
import { castAt, crowdOf, openStage, roadAt, shotAt } from './casts.ts';

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
});

async function watch() {
  const stage = await openStage();
  const streams: { look: string; path: readonly THREE.Vector3[]; style: StreamStyle; time: number }[] = [];
  const pieces: { shape: string; at: THREE.Vector3; style: PieceStyle; time: number }[] = [];
  let time = 0;
  vi.spyOn(stage.effects.streams, 'run').mockImplementation((look, path, style) => void streams.push({ look, path, style, time }));
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((shape, at, style) => void pieces.push({ shape, at, style, time }));
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end - 0.001; time += 1 / 30) stage.play(1 / 60);
  };
  return { ...stage, streams, pieces, wait };
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const middle = (path: readonly THREE.Vector3[]): THREE.Vector3 => path[0]!.clone().lerp(path.at(-1)!, 0.5);

it.each([[3, 2], [1, 1.2], [-6, 0], [2, -8]])('opens one eye beside the target at %f, %f, on the side of the dragon but never on it', async (x, z) => {
  const { attacks, effects, pieces, wait } = await watch();
  const target = new THREE.Vector3(x, 0.4, z);
  attacks.kurayami(effects, shotAt([target]));
  wait(0.26);
  expect(pieces.length).toBeGreaterThan(0);
  wait(1.5);
  const center = new THREE.Vector3();
  const eye = pieces[0]!.at;
  for (const { shape, at } of pieces) {
    expect(shape).toBe('eye');
    expect(flat(at, eye)).toBeLessThan(0.01);
  }
  expect(flat(eye, target)).toBeGreaterThan(1);
  expect(flat(eye, target)).toBeLessThan(2);
  expect(flat(eye, center)).toBeGreaterThan(1.5);
  expect(flat(eye, center)).toBeLessThan(Math.max(2.6, flat(target, center)));
});

it('opens a wider eye for everyone at the twentieth attack', async () => {
  const { attacks, effects, pieces, wait } = await watch();
  const widest = (): number => Math.max(...pieces.map(({ style }) => (style.size as THREE.Vector3).x));
  const [first, ...others] = crowdOf(4);
  attacks.kurayami(effects, shotAt([first!, ...others]));
  wait(1.5);
  const usual = widest();
  attacks.kurayami(effects, shotAt([first!, ...others], { special: true }));
  wait(1.5);
  expect(widest()).toBeGreaterThan(usual * 1.3);
});

it('tears the road open lengthwise where the enemies meet, then shuts', async () => {
  const { powers, effects, streams, wait } = await watch();
  const burst = vi.spyOn(effects.rings, 'burst');
  const place = new THREE.Vector3(5, 0, 2.3);
  powers.kurayami(effects, castAt(crowdOf(5), { place, road: roadAt(2) }));
  wait(2.5);
  expect(streams.every(({ look }) => look === 'void')).toBe(true);
  const widest = streams.toSorted((a, b) => b.style.width - a.style.width)[0]!;
  const length = flat(widest.path[0]!, widest.path.at(-1)!);
  expect(length).toBeGreaterThan(7);
  expect(length).toBeLessThan(8);
  expect(widest.style.width).toBeGreaterThan(3);
  expect(widest.style.width).toBeLessThan(length / 2);
  expect(flat(middle(widest.path), place)).toBeLessThan(0.6);
  expect(Math.abs(widest.path[0]!.z - widest.path.at(-1)!.z)).toBeLessThan(1);
  const last = streams.toSorted((a, b) => b.time + b.style.span - a.time - a.style.span)[0]!;
  expect(last.style.width).toBeLessThan(widest.style.width / 3);
  expect(burst.mock.calls.every(([, , , , , look]) => !['swirl', 'eclipse'].includes(look ?? ''))).toBe(true);
});

it('raises torn lips along both shores, folded outwards, gone before the tear is shut', async () => {
  const { powers, effects, streams, pieces, wait } = await watch();
  const place = new THREE.Vector3(5, 0, 2);
  powers.kurayami(effects, castAt(crowdOf(5), { place }));
  wait(2.5);
  const lips = pieces.filter(({ shape }) => shape === 'lip');
  const last = Math.max(...streams.map(({ time, style }) => time + style.span));
  for (const bank of [-1, 1]) expect(lips.filter(({ at }) => (at.z - place.z) * bank > 0.3).length).toBeGreaterThanOrEqual(5);
  for (const { at, style, time } of lips) {
    expect(Math.cos(style.turn!) * (at.z - place.z)).toBeGreaterThan(0);
    expect(time + style.span).toBeLessThan(last);
  }
});

it('drags the grass into the tear and ends within two and a half seconds', async () => {
  const { powers, effects, streams, pieces, wait } = await watch();
  const place = new THREE.Vector3(5, 0, 2);
  powers.kurayami(effects, castAt(crowdOf(20), { place }));
  wait(2.5);
  const drawn = pieces.filter(({ shape, style }) => shape === 'leaf' && style.from);
  expect(drawn.length).toBeGreaterThanOrEqual(12);
  for (const { at, style } of drawn) expect(Math.abs(at.z - place.z)).toBeLessThan(Math.abs(style.from!.z - place.z));
  expect(Math.max(...[...streams, ...pieces].map(({ time, style }) => time + style.span))).toBeLessThanOrEqual(2.5);
});
