import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GULF, MAW } from '../src/scene/reactions.ts';
import type { PieceShape } from '../src/scene/pieces.ts';
import type { StreamLook } from '../src/scene/streams.ts';
import { castAt, openStage, shotAt } from './casts.ts';

const FRAME = 1 / 60;
const PUSH = 5.2;
let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

interface Dug {
  look: StreamLook;
  path: THREE.Vector3[];
  time: number;
  grow: number;
  span: number;
}

async function watch() {
  const stage = await openStage();
  const dug: Dug[] = [];
  const shown: { shape: PieceShape; at: THREE.Vector3; time: number; span: number }[] = [];
  const thrown: { time: number; span: number }[] = [];
  const puffs: { time: number; span: number }[] = [];
  const marks = [vi.spyOn(stage.effects.rings, 'mark'), vi.spyOn(stage.effects.rings, 'burst')];
  let time = 0;
  vi.spyOn(stage.effects.streams, 'run').mockImplementation((look, path, { grow, span }) => void dug.push({ look, path: path.map((at) => at.clone()), time, grow, span }));
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((shape, at, { span }) => void shown.push({ shape, at: at.clone(), time, span }));
  vi.spyOn(stage.effects.crystals, 'toss').mockImplementation((_, __, ___, ____, span) => void thrown.push({ time, span }));
  vi.spyOn(stage.effects.sparks, 'emit').mockImplementation(({ span }) => void puffs.push({ time, span }));
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end; ) {
      time += FRAME;
      stage.effects.update(FRAME);
    }
  };
  const over = (): number => Math.max(...[...dug, ...shown, ...thrown, ...puffs].map((one) => one.time + one.span));
  const worms = () => shown.filter(({ shape }) => shape === 'worm');
  const all = (look: StreamLook): Dug[] => dug.filter((one) => one.look === look);
  const tunnels = (): Dug[] => all('ridge').filter(({ path }) => path.length > 2);
  const mounds = (): Dug[] => all('ridge').filter(({ path }) => path.length === 2);
  return { ...stage, shown, thrown, marks, wait, over, worms, all, tunnels, mounds };
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const middle = ({ path }: Dug): THREE.Vector3 => path[0]!.clone().lerp(path.at(-1)!, 0.5);
const nearest = (path: readonly THREE.Vector3[], at: THREE.Vector3): number => Math.min(...path.map((point) => flat(point, at)));
const rowOf = (count: number): THREE.Vector3[] => Array.from({ length: count }, (_, i) => new THREE.Vector3(5 - (i * 9) / Math.max(5, count), 0, 2));
const walking = (at: THREE.Vector3) => (seconds: number): THREE.Vector3 => at.clone().add(new THREE.Vector3(seconds, 0, 0));
const pushed = (at: THREE.Vector3) => (seconds: number): THREE.Vector3 => at.clone().add(new THREE.Vector3(seconds - PUSH, 0, 0));
const gulf = (points: THREE.Vector3[], walks = points.map(pushed)) => castAt(points, { walks });

describe('the Gallery of Mogura', () => {
  it.each([false, true])('runs from the dragon and bursts under the walking enemy within a quarter of a second (copied: %s)', async (isCopied) => {
    const { attacks, effects, tunnels, mounds, worms, marks, wait, over } = await watch();
    const [center, from] = [new THREE.Vector3(-3, 0, -1), new THREE.Vector3(-2, 1.4, 0.2)];
    const target = new THREE.Vector3(2, 0, 2);
    attacks.mogura(effects, shotAt([target], { center, from, walks: [walking(target)], ...(isCopied && { copied: true as const }) }));
    wait(2);
    const [tunnel] = tunnels();
    const there = walking(target)(0.25);
    expect(tunnels()).toHaveLength(1);
    expect(flat(tunnel!.path[0]!, from)).toBeLessThan(1);
    expect(flat(tunnel!.path.at(-1)!, there)).toBeLessThan(0.2);
    expect(tunnel!.time + tunnel!.grow).toBeLessThanOrEqual(0.26);
    expect(mounds()).toHaveLength(1);
    expect(mounds()[0]!.time).toBeLessThanOrEqual(0.25);
    expect(flat(middle(mounds()[0]!), there)).toBeLessThan(0.2);
    expect(worms()).toHaveLength(0);
    for (const mark of marks) expect(mark).not.toHaveBeenCalled();
    expect(over()).toBeLessThan(1.3);
  });

  it('stays on the ground under a flying enemy', async () => {
    const { attacks, effects, all, wait } = await watch();
    attacks.mogura(effects, shotAt([new THREE.Vector3(2, 1.55, 2)]));
    wait(1);
    for (const { path } of all('ridge')) for (const at of path) expect(at.y).toBe(0);
  });
});

describe('the Gulf of Mogura', () => {
  it.each([1, 5, 40])('opens one pit under %i enemies, closed before they come out', async (count) => {
    const { powers, effects, all, tunnels, mounds, worms, marks, wait, over } = await watch();
    const points = rowOf(count);
    powers.mogura(effects, gulf(points));
    wait(3);
    const [pit] = all('pit');
    expect(all('pit')).toHaveLength(1);
    const xs = pit!.path.map(({ x }) => x);
    expect(Math.min(...xs)).toBeLessThan(points.at(-1)!.x - 0.5);
    expect(Math.max(...xs)).toBeGreaterThan(points[0]!.x + 0.5);
    for (const { z } of pit!.path) expect(z).toBeCloseTo(2);
    expect(pit!.time + pit!.grow).toBeLessThan(GULF.sunk);
    expect(pit!.time + pit!.span).toBeLessThan(GULF.out + 0.3);
    expect(tunnels().length).toBe(Math.min(count, 5));
    for (const { time, grow } of tunnels()) {
      expect(time).toBeGreaterThanOrEqual(GULF.sunk);
      expect(time + grow).toBeCloseTo(GULF.out, 1);
    }
    const outs = points.map((at) => pushed(at)(GULF.out));
    for (const out of outs) expect(Math.min(...mounds().map((one) => flat(middle(one), out)))).toBeLessThan(0.5);
    for (const { time } of mounds()) expect(Math.abs(time - GULF.out)).toBeLessThan(0.05);
    expect(worms().length).toBeGreaterThan(0);
    expect(worms().length).toBeLessThanOrEqual(3);
    for (const mark of marks) expect(mark).not.toHaveBeenCalled();
    expect(over()).toBeLessThanOrEqual(2.5);
  });

  it('leads each ridge to a new place, behind the hole', async () => {
    const { powers, effects, tunnels, wait } = await watch();
    const points = rowOf(4);
    powers.mogura(effects, gulf(points));
    wait(3);
    const ends = tunnels().map(({ path }) => path.at(-1)!);
    for (const at of points) expect(nearest(ends, pushed(at)(GULF.out))).toBeLessThan(0.5);
    for (const { path } of tunnels()) expect(path[0]!.x).toBeGreaterThan(path.at(-1)!.x + 1);
  });

  it('leaves the road whole under an enemy that is not pushed back', async () => {
    const { powers, effects, all, mounds, wait } = await watch();
    const points = [4, 0, -4].map((x) => new THREE.Vector3(x, 0, 2));
    powers.mogura(effects, gulf(points, [pushed(points[0]!), walking(points[1]!), pushed(points[2]!)]));
    wait(3);
    expect(all('pit')).toHaveLength(2);
    for (const { path } of all('pit')) expect(nearest(path, points[1]!)).toBeGreaterThan(1.5);
    expect(mounds()).toHaveLength(2);
  });

  it('follows a bend of the road', async () => {
    const { powers, effects, all, wait } = await watch();
    const road = Array.from({ length: 14 }, (_, order) => ({ order, at: order < 7 ? new THREE.Vector3(order * 1.7, 0, 0) : new THREE.Vector3(10.2, 0, (order - 6) * 1.7) }));
    powers.mogura(effects, castAt([new THREE.Vector3(7, 0, 0), new THREE.Vector3(10.2, 0, 3.4)], { center: new THREE.Vector3(8, 0, 3), road }));
    wait(3);
    const [pit] = all('pit');
    expect(all('pit')).toHaveLength(1);
    expect(nearest(pit!.path, new THREE.Vector3(10.2, 0, 0))).toBeLessThan(0.8);
  });

  it('does nothing to the road without a target', async () => {
    const { powers, effects, all, shown, wait } = await watch();
    powers.mogura(effects, castAt([]));
    wait(3);
    expect([...all('pit'), ...all('ridge'), ...shown]).toHaveLength(0);
  });

  it('keeps the hole and the ridges with reduced motion, without flying clods', async () => {
    calm = true;
    const { powers, effects, all, tunnels, mounds, thrown, wait } = await watch();
    powers.mogura(effects, gulf(rowOf(4)));
    wait(3);
    expect([all('pit').length, tunnels().length, mounds().length, thrown.length]).toEqual([1, 4, 4, 0]);
  });
});

describe('the swallowing of Mogura', () => {
  it('opens a hole, digs a ridge, and bursts out with a single worm', async () => {
    const { effects, all, tunnels, mounds, worms, marks, wait, over } = await watch();
    const { swallow } = await import('../src/scene/tricks.ts');
    const [from, to] = [new THREE.Vector3(4, 0, 2), new THREE.Vector3(-3, 0, 2)];
    swallow(effects, from, to);
    wait(2);
    expect(all('pit').map((one) => flat(middle(one), from) < 0.1)).toEqual([true]);
    expect(tunnels()).toHaveLength(1);
    const [{ path, time, grow }] = tunnels() as [Dug];
    expect(flat(path[0]!, from)).toBeLessThan(0.1);
    expect(flat(path.at(-1)!, to)).toBeLessThan(0.1);
    expect(time).toBeGreaterThan(MAW.sunk - 0.1);
    expect(time + grow).toBeLessThanOrEqual(MAW.out + 0.02);
    expect(mounds().map((one) => flat(middle(one), to) < 0.1)).toEqual([true]);
    expect(Math.abs(mounds()[0]!.time - MAW.out)).toBeLessThan(0.05);
    expect(worms()).toHaveLength(1);
    for (const mark of marks) expect(mark).not.toHaveBeenCalled();
    expect(over()).toBeLessThanOrEqual(1.5);
  });
});
