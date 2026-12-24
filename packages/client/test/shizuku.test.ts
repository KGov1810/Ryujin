import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { castAt, crowdOf, openStage, roadAt, shotAt } from './casts.ts';

let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

const REPEAT = 0.4;
const flat = ({ x, z }: THREE.Vector3): number[] => [x, z];
const gap = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

async function openWater() {
  const stage = await openStage();
  const cover = vi.spyOn(stage.effects.spreads, 'cover');
  return { ...stage, cover };
}

describe('the drop', () => {
  it('bursts in time and leaves a puddle stretched along its flight', async () => {
    const { effects, attacks, play, cover } = await openWater();
    attacks.shizuku(effects, shotAt([new THREE.Vector3(4, 0.5, 0)]));
    expect(cover).not.toHaveBeenCalled();
    play(0.23);
    expect(cover).toHaveBeenCalledOnce();
    const [look, cells] = cover.mock.calls[0]!;
    const size = new THREE.Box3().setFromPoints([...cells]).getSize(new THREE.Vector3());
    expect(look).toBe('water');
    expect(size.x).toBeGreaterThan(size.z * 1.4);
  });

  it('has withdrawn before the next one falls, and dries within a second', async () => {
    const { effects, attacks, play, cover } = await openWater();
    attacks.shizuku(effects, shotAt([new THREE.Vector3(4, 0.5, 0)]));
    play(0.3);
    const { grow, hold, ebb, fade } = cover.mock.calls[0]![2];
    expect(grow + hold + ebb!).toBeLessThanOrEqual(REPEAT);
    expect(grow + hold + fade).toBeLessThanOrEqual(1);
  });
});

describe('the flood', () => {
  it.each([4.33, 6.06, 7.79, 9.53])('covers the road and nearly the whole of a zone of %f, without spilling over', async (radius) => {
    const { HALF_STROKE } = await import('../src/scene/spreads.ts');
    const { effects, powers, play, cover } = await openWater();
    const cast = castAt([new THREE.Vector3(1, 0, 2)], { radius });
    powers.shizuku(effects, cast);
    play(1);
    expect(cover).toHaveBeenCalledOnce();
    const wet = cover.mock.calls[0]![1].map(flat);
    for (const { at } of cast.road.filter((cell) => gap(cell.at, cast.center) < radius * 0.85)) expect(wet).toContainEqual(flat(at));
    const [, cells, { width, reach }] = cover.mock.calls[0]!;
    const farthest = Math.max(...cells.map((at, i) => gap(at, cast.center) + (width as readonly number[])[i]! * HALF_STROKE));
    expect(farthest / radius).toBeGreaterThan(0.92);
    expect(farthest / radius).toBeLessThan(0.98);
    expect(farthest / reach).toBeCloseTo(0.7, 1);
  });

  it('is gone at 2.5 s and leaves the ground dry at 4 s', async () => {
    const { effects, powers, cover } = await openWater();
    let start = 0;
    const starts: number[] = [];
    cover.mockImplementation(() => void starts.push(start));
    powers.shizuku(effects, castAt(crowdOf(6)));
    for (; start < 3; start += 1 / 30) effects.update(1 / 30);
    const { grow, hold, ebb, fade } = cover.mock.calls[0]![2];
    expect(starts).toHaveLength(1);
    expect(starts[0]! + grow + hold + ebb!).toBeCloseTo(2.5, 1);
    expect(starts[0]! + grow + hold + fade).toBeCloseTo(4, 1);
  });

  it('stops raining before 2.5 s', async () => {
    const { effects, powers } = await openWater();
    const ends: number[] = [];
    let now = 0;
    for (const pool of [effects.sparks, effects.ribbons]) vi.spyOn(pool, 'add').mockImplementation((span) => void ends.push(now + span));
    powers.shizuku(effects, castAt(crowdOf(12)));
    for (; now < 4; now += 1 / 30) effects.update(1 / 30);
    expect(Math.max(...ends)).toBeLessThanOrEqual(2.5);
  });

  it('wets the feet of the enemies it leaves aside, and works without a road', async () => {
    const { effects, powers, play, cover } = await openWater();
    const lone = new THREE.Vector3(0, 0.4, -6);
    powers.shizuku(effects, castAt([lone], { road: roadAt(2) }));
    powers.shizuku(effects, castAt([lone], { road: [] }));
    powers.shizuku(effects, castAt([], { road: [] }));
    play(1);
    expect(cover.mock.calls[0]![1].map(flat)).toContainEqual([0, -6]);
    expect(cover.mock.calls[1]![1].map(flat)).toContainEqual([0, -6]);
    expect(cover.mock.calls[2]![1].length).toBeGreaterThan(0);
  });

  it('covers the same ground with reduced motion', async () => {
    const { effects, powers, play, cover } = await openWater();
    powers.shizuku(effects, castAt(crowdOf(3)));
    play(1);
    calm = true;
    powers.shizuku(effects, castAt(crowdOf(3)));
    play(1);
    expect(cover.mock.calls[1]![1]).toEqual(cover.mock.calls[0]![1]);
  });
});
