import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PieceShape, PieceStyle } from '../src/scene/pieces.ts';
import { castAt, crowdOf, openStage, shotAt } from './casts.ts';

const FRAME = 1 / 60;
const WALKING = new THREE.Vector3(2.4, 0, 2);
const FLYING = new THREE.Vector3(2.4, 1.55, 2);
const BITE = 0.8;
let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

interface Shown {
  shape: PieceShape;
  at: THREE.Vector3;
  style: PieceStyle;
  time: number;
}

interface Lump {
  at: THREE.Vector3;
  time: number;
  span: number;
}

async function watch() {
  const stage = await openStage();
  const shown: Shown[] = [];
  const lumps: Lump[] = [];
  const furrows: Lump[] = [];
  const puffs: Lump[] = [];
  const quake = vi.fn();
  let time = 0;
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((shape, at, style) => void shown.push({ shape, at: at.clone(), style, time }));
  vi.spyOn(stage.effects.crystals, 'toss').mockImplementation((_, at, __, ___, span) => void lumps.push({ at: at.clone(), time, span }));
  vi.spyOn(stage.effects.streams, 'run').mockImplementation((_, [at], { span }) => void furrows.push({ at: at!.clone(), time, span }));
  vi.spyOn(stage.effects.sparks, 'emit').mockImplementation(({ at, span }) => void puffs.push({ at: at.clone(), time, span }));
  stage.effects.onQuake = quake;
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end; ) {
      time += FRAME;
      stage.effects.update(FRAME);
    }
  };
  const fangs = (): Shown[] => shown.filter(({ shape }) => shape === 'fang');
  return { ...stage, shown, fangs, lumps, furrows, puffs, quake, wait };
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const landing = ({ style, time }: Shown): number => time + style.span * (style.rise ?? 0);
const ending = ({ style, time }: Shown): number => time + style.span;
const rootOf = ({ at, style }: Shown): THREE.Vector3 => new THREE.Vector3(0, style.size as number, 0).applyQuaternion(style.way!).add(at);
const walking = (at: THREE.Vector3) => (seconds: number): THREE.Vector3 => at.clone().add(new THREE.Vector3(seconds, 0, 0));
const closing = (fangs: Shown[], seconds: number): Shown[] => fangs.filter((fang) => fang.style.from && Math.abs(landing(fang) - seconds) < 0.02);

function sidesOf([left, right]: Shown[], target: THREE.Vector3): { tips: number[]; roots: number[] } {
  return { tips: [left!.at.x - target.x, right!.at.x - target.x], roots: [rootOf(left!).x - target.x, rootOf(right!).x - target.x] };
}

describe('the crossed fangs of Kiba', () => {
  it.each([['walking', WALKING], ['flying', FLYING]])('close on both sides of a %s enemy and cross within a quarter of a second', async (_, target) => {
    const { attacks, effects, fangs, lumps, wait } = await watch();
    attacks.kiba(effects, shotAt([target], { walks: [walking(target)] }));
    wait(1.5);
    const shut = closing(fangs(), 0.25);
    const there = walking(target)(0.25);
    expect(shut).toHaveLength(2);
    const { tips, roots } = sidesOf(shut, there);
    expect(Math.sign(tips[0]!)).toBe(-Math.sign(tips[1]!));
    for (const i of [0, 1]) expect(Math.sign(tips[i]!)).toBe(-Math.sign(roots[i]!));
    for (const { at } of shut) {
      expect(flat(at, there)).toBeLessThan(1.3);
      expect(Math.abs(at.y - target.y)).toBeLessThan(0.3);
    }
    expect(lumps.length).toBeGreaterThan(6);
    for (const { at, time } of lumps) {
      expect(at.y).toBeLessThan(0.3);
      expect(time).toBeGreaterThan(0.2);
    }
  });

  it('follow the enemy, which keeps walking', async () => {
    const { attacks, effects, fangs, wait } = await watch();
    attacks.kiba(effects, shotAt([WALKING], { walks: [walking(WALKING)] }));
    wait(1.5);
    const shut = closing(fangs(), 0.25);
    const held = fangs().filter(({ style, time }) => time > 0.24 && !style.from);
    expect(held).toHaveLength(8);
    held.forEach((fang, i) => expect(Math.abs(fang.at.x - shut[i % 2]!.at.x - (fang.time - 0.25))).toBeLessThan(0.03));
  });

  it('leave from the mouth that bites, even when Kagami copies it', async () => {
    const { attacks, effects, fangs, wait } = await watch();
    const from = new THREE.Vector3(5, 2, -1);
    attacks.kiba(effects, shotAt([WALKING], { from, center: new THREE.Vector3(5, 0, -2), copied: true }));
    wait(0.05);
    expect(fangs()).toHaveLength(2);
    for (const { style } of fangs()) expect(style.from!.distanceTo(from)).toBeLessThan(0.3);
  });
});

describe('the Bite of Kiba', () => {
  it.each([1, 5, 40])('closes two huge fangs on a single enemy among %i', async (count) => {
    const { powers, effects, fangs, furrows, wait } = await watch();
    const points = crowdOf(count);
    const walks = points.map(walking);
    powers.kiba(effects, castAt(points, { walks }));
    wait(3);
    const shut = closing(fangs(), BITE);
    const there = walks[0]!(BITE);
    expect(shut).toHaveLength(2);
    for (const { at, style } of shut) {
      expect(flat(at, there)).toBeLessThan(1);
      expect(style.size).toBeGreaterThan(3);
    }
    const { roots } = sidesOf(shut, there);
    expect(Math.sign(roots[0]!)).toBe(-Math.sign(roots[1]!));
    for (let t = 0; t < 2.5; t += FRAME) expect(fangs().filter((fang) => fang.time <= t && ending(fang) > t).length).toBeLessThanOrEqual(4);
    expect(furrows).toHaveLength(2);
  });

  it('does nothing without a target', async () => {
    const { powers, effects, shown, lumps, furrows, puffs, quake, wait } = await watch();
    powers.kiba(effects, castAt([]));
    wait(3);
    expect([shown, lumps, furrows, puffs, quake.mock.calls].map(({ length }) => length)).toEqual([0, 0, 0, 0, 0]);
  });

  it('closes at the height of a flying enemy and lifts the earth from the ground', async () => {
    const { powers, effects, fangs, shown, lumps, furrows, wait } = await watch();
    powers.kiba(effects, castAt([FLYING]));
    wait(3);
    for (const fang of closing(fangs(), BITE)) {
      expect(fang.at.y).toBeGreaterThan(FLYING.y - 0.7);
      expect(fang.at.y).toBeLessThan(FLYING.y + 0.3);
    }
    expect(lumps.length).toBeGreaterThan(40);
    for (const { at } of [...lumps, ...furrows, ...shown.filter(({ shape }) => shape !== 'fang')]) expect(at.y).toBeLessThan(0.5);
  });

  it('tears the earth backwards, away from the viewer', async () => {
    const { powers, effects, lumps, wait } = await watch();
    powers.kiba(effects, castAt([WALKING]));
    wait(3);
    const torn = lumps.filter(({ time }) => time > 1.35 && time < 1.6);
    const depths = torn.map(({ at }) => at.z);
    expect(torn.length).toBeGreaterThan(20);
    expect(depths.at(-1)!).toBeLessThan(depths[0]! - 0.8);
  });

  it.each([false, true])('is over in 2.5 seconds (reduced motion: %s)', async (isCalm) => {
    calm = isCalm;
    const { powers, effects, shown, fangs, lumps, furrows, puffs, quake, wait } = await watch();
    powers.kiba(effects, castAt([WALKING]));
    wait(3);
    for (const { time, span } of [...lumps, ...furrows, ...puffs, ...shown.map(({ time, style }) => ({ time, span: style.span }))]) expect(time + span).toBeLessThanOrEqual(2.5);
    for (let t = BITE + 2 * FRAME; t < 1.3; t += FRAME) expect(fangs().filter((fang) => fang.time <= t && ending(fang) > t).length).toBeGreaterThanOrEqual(2);
    expect(quake.mock.calls.length > 0).toBe(!isCalm);
  });

  it('only shows planted fangs on the walking enemy, with reduced motion', async () => {
    calm = true;
    const { powers, effects, fangs, wait } = await watch();
    const walk = walking(WALKING);
    powers.kiba(effects, castAt([WALKING], { walks: [walk] }));
    wait(3);
    expect(fangs().length).toBeGreaterThan(0);
    for (const { at, time, style } of fangs()) {
      expect(style.from).toBeUndefined();
      expect(flat(at, walk(time))).toBeLessThan(0.5);
    }
  });
});
