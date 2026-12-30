import { createBattle, forestEdge, sameRank, TICKS_PER_SECOND } from '@ryujin/sim';
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Spark } from '../src/scene/sparks.ts';
import { castAt, openStage, shotAt } from './casts.ts';

const FRAME = 1 / 60;
const HIT = 0.25;
const END = 2.5;
const ARRIVAL = 0.6;
let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

async function watch() {
  const stage = await openStage();
  const { Pool } = await import('../src/scene/pool.ts');
  const curls: { at: THREE.Vector3; radius: number; time: number }[] = [];
  const sparks: Spark[] = [];
  const ends: number[] = [];
  let time = 0;
  const { ribbons, sparks: pool } = stage.effects;
  const curl = ribbons.curl.bind(ribbons);
  vi.spyOn(ribbons, 'curl').mockImplementation((at, radius, ...rest) => {
    curls.push({ at: at.clone(), radius, time });
    curl(at, radius, ...rest);
  });
  const emit = pool.emit.bind(pool);
  vi.spyOn(pool, 'emit').mockImplementation((spark) => {
    sparks.push(spark);
    emit(spark);
  });
  const add = Pool.prototype.add;
  vi.spyOn(Pool.prototype, 'add').mockImplementation(function (this: InstanceType<typeof Pool>, span, values) {
    ends.push(time + span);
    add.call(this, span, values);
  });
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end; time += FRAME) stage.effects.update(FRAME);
  };
  return { ...stage, curls, sparks, ends, wait };
}

describe('the breath of Ibuki', () => {
  it.each([0.4, 1.55])('curls around a walking target at height %f in time', async (height) => {
    const { attacks, effects, curls, wait } = await watch();
    const target = new THREE.Vector3(3, height, 2);
    attacks.ibuki(effects, shotAt([target], { walks: [(seconds) => target.clone().setX(3 + seconds)] }));
    wait(1);
    const around = curls.filter(({ at, radius }) => flat(at, target.clone().setX(3 + HIT)) < 0.1 && radius > 0.6);
    expect(around).toHaveLength(1);
    expect(around[0]!.time).toBeLessThanOrEqual(HIT);
    expect(around[0]!.at.y).toBeLessThan(height);
    expect(Math.abs(around[0]!.at.y - height)).toBeLessThan(0.5);
  });

  it('runs to the sanctuary, arrives when the rope starts, and is over in time', async () => {
    const { powers, effects, curls, ends, wait } = await watch();
    const cast = castAt([]);
    const shrine = cast.road[0]!.at;
    powers.ibuki(effects, cast);
    wait(3);
    const reached = curls.filter(({ at }) => flat(at, shrine) < 1.6);
    expect(reached.length).toBeGreaterThan(0);
    expect(Math.min(...reached.map(({ time }) => time))).toBeLessThanOrEqual(ARRIVAL + FRAME * 2);
    expect(Math.max(...ends)).toBeLessThanOrEqual(END);
  });

  it('mends and parries with the same curls, without sun or ring', async () => {
    const { mendShrine, parry } = await import('../src/scene/casts/ibuki.ts');
    const { effects, curls, sparks, wait } = await watch();
    const burst = vi.spyOn(effects.rings, 'burst');
    const orbit = vi.spyOn(effects.ribbons, 'orbit');
    const shrine = new THREE.Vector3(6, 0, 2);
    parry(effects, shrine);
    const parried = curls.length;
    expect(parried).toBeGreaterThan(1);
    mendShrine(effects, new THREE.Vector3(0, 2, 0), shrine);
    wait(1);
    expect(curls.length).toBeGreaterThan(parried);
    expect(sparks.map(({ look }) => look)).not.toContain('sun');
    expect(burst).not.toHaveBeenCalled();
    expect(orbit).not.toHaveBeenCalled();
  });
});

describe('the sacred rope', () => {
  async function hung() {
    const { Ward } = await import('../src/scene/ward.ts');
    const ward = new Ward();
    const battle = createBattle(forestEdge, 1, sameRank(['ibuki'], 1));
    const papers = ward.object.children.find((child) => child instanceof THREE.InstancedMesh)!;
    const rope = ward.object.children.find((child) => child !== papers) as THREE.Mesh;
    let time = 0;
    const run = (seconds: number, left = 100): void => {
      for (const end = time + seconds; time < end - FRAME / 2; time += FRAME) {
        battle.ward = left;
        ward.update(battle, FRAME, time, () => 0);
      }
    };
    const pose = (): number[] => [...(papers as THREE.InstancedMesh).instanceMatrix.array, ...rope.scale.toArray()];
    return { ward, run, pose, length: () => rope.geometry.drawRange.count / rope.geometry.getIndex()!.count, count: (papers as THREE.InstancedMesh).count };
  }

  it('waits for the breath, ties itself with six papers, and goes when the barrier ends', async () => {
    const { ward, run, length, count } = await hung();
    run(0.5);
    expect(ward.object.visible).toBe(false);
    run(0.3);
    expect(ward.object.visible).toBe(true);
    expect(length()).toBeGreaterThan(0);
    expect(length()).toBeLessThan(1);
    run(1);
    expect(length()).toBe(1);
    expect(count).toBe(6);
    run(FRAME, 2);
    expect(length()).toBeLessThan(0.8);
    run(FRAME, 0);
    expect(ward.object.visible).toBe(false);
  });

  it('does not blink when the barrier is cast again before its end', async () => {
    const { ward, run, length } = await hung();
    run(2);
    run(FRAME, 4);
    const left = length();
    for (let i = 0; i < 60; i++) {
      run(FRAME, 5 * TICKS_PER_SECOND);
      expect(ward.object.visible).toBe(true);
      expect(length()).toBeGreaterThanOrEqual(left);
    }
    expect(length()).toBe(1);
  });

  it('lifts its papers and recoils when an enemy is stopped, then settles', async () => {
    const [still, stirred] = [await hung(), await hung()];
    const apart = (): number => Math.max(...still.pose().map((value, i) => Math.abs(value - stirred.pose()[i]!)));
    for (const { run } of [still, stirred]) run(2);
    expect(apart()).toBe(0);
    stirred.ward.stir();
    for (const { run } of [still, stirred]) run(0.12);
    expect(apart()).toBeGreaterThan(0.2);
    for (const { run } of [still, stirred]) run(1.5);
    expect(apart()).toBeLessThan(0.01);
  });

  it('hangs without moving with reduced motion', async () => {
    calm = true;
    const { ward, run, pose, length } = await hung();
    run(0.7);
    expect(ward.object.visible).toBe(true);
    expect(length()).toBe(1);
    const before = pose();
    ward.stir();
    run(0.12);
    expect(pose()).toEqual(before);
  });
});
