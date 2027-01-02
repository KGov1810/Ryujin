import type { Enemy } from '@ryujin/sim';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PieceShape, PieceStyle } from '../src/scene/pieces.ts';
import type { Spark } from '../src/scene/sparks.ts';
import type { Cast } from '../src/scene/spells.ts';
import { castAt, crowdOf, openStage, shotAt } from './casts.ts';

const FRAME = 1 / 60;
const TARGET = new THREE.Vector3(2.4, 0.4, 2);
let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

afterEach(() => vi.restoreAllMocks());

interface Shown {
  shape: PieceShape;
  at: THREE.Vector3;
  style: PieceStyle;
  time: number;
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

async function watch() {
  const stage = await openStage();
  const pieces: Shown[] = [];
  const sparks: (Spark & { time: number })[] = [];
  let time = 0;
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((shape, at, style) => void pieces.push({ shape, at: at.clone(), style, time }));
  vi.spyOn(stage.effects.sparks, 'emit').mockImplementation((spark) => void sparks.push({ ...spark, at: spark.at.clone(), time }));
  const rings = vi.spyOn(stage.effects.rings, 'burst');
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end; ) {
      time += FRAME;
      stage.effects.update(FRAME);
    }
  };
  return { ...stage, pieces, sparks, rings, wait };
}

const onGround = (pieces: readonly Shown[], { center }: Cast): Shown[] => pieces.filter(({ shape, at }) => shape === 'redcap' && flat(at, center) > 1);

describe('the puff of Kinoko', () => {
  it('leaves its mouth and reaches the enemy where it walks, within a quarter of a second', async () => {
    const { attacks, effects, sparks, rings, wait } = await watch();
    const walk = (seconds: number): THREE.Vector3 => TARGET.clone().add(new THREE.Vector3(-3 * seconds, 0, 0));
    const shot = shotAt([TARGET], { walks: [walk] });
    attacks.kinoko(effects, shot);
    wait(1);
    const [first] = sparks;
    expect(first!.time).toBeLessThan(0.05);
    expect(first!.at.distanceTo(shot.from)).toBeLessThan(0.3);
    const landed = sparks.filter(({ at }) => at.distanceTo(shot.from) > 1);
    expect(landed.length).toBeGreaterThan(10);
    for (const { at, time } of landed) {
      expect(time).toBeLessThanOrEqual(0.25);
      expect(flat(at, walk(time))).toBeLessThan(0.7);
    }
    expect(rings).not.toHaveBeenCalled();
  });
});

describe('the Sporée of Kinoko', () => {
  it.each([1, 5, 40])('grows mushrooms on the ground with %i enemies, off the road and away from the dragons', async (count) => {
    const { powers, effects, pieces, sparks, rings, wait } = await watch();
    const cast = castAt(crowdOf(count), { dragons: [new THREE.Vector3(), new THREE.Vector3(3, 0, -2), new THREE.Vector3(-3, 0, -3)] });
    powers.kinoko(effects, cast);
    wait(3);
    const grown = onGround(pieces, cast);
    expect(grown.length).toBeGreaterThanOrEqual(15);
    for (const { at } of grown) {
      expect(flat(at, cast.center)).toBeLessThanOrEqual(cast.radius);
      for (const road of cast.road) expect(flat(at, road.at)).toBeGreaterThan(1);
      for (const dragon of cast.dragons) expect(flat(at, dragon)).toBeGreaterThan(1);
    }
    for (const { time, span } of [...sparks, ...pieces.map(({ time, style }) => ({ time, span: style.span }))]) expect(time + span).toBeLessThanOrEqual(2.5);
    expect(rings).not.toHaveBeenCalled();
  });

  it('keeps its mushrooms with reduced motion, without swaying', async () => {
    calm = true;
    const { powers, effects, pieces, wait } = await watch();
    const cast = castAt(crowdOf(5));
    powers.kinoko(effects, cast);
    wait(3);
    const grown = onGround(pieces, cast);
    expect(grown.length).toBeGreaterThanOrEqual(15);
    for (const { style } of grown) expect(style.tilt).toBeUndefined();
  });
});

it.each(['attack', 'power'] as const)('swells the cap of Kinoko in its %s, but not that of Kagami', async (act) => {
  const swollen = async (change: { copied?: true }): Promise<number> => {
    const { attacks, powers, effects, pieces } = await watch();
    if (act === 'attack') attacks.kinoko(effects, shotAt([TARGET], change));
    else powers.kinoko(effects, castAt([TARGET], change));
    return pieces.filter(({ at }) => flat(at, new THREE.Vector3()) < 1.5).length;
  };
  expect(await swollen({})).toBe(1);
  expect(await swollen({ copied: true })).toBe(0);
});

describe('the spores that burst', () => {
  async function burst(count: number, height = 0) {
    const stage = await watch();
    const { burstSpores } = await import('../src/scene/casts/kinoko.ts');
    for (let i = 0; i < count; i++) burstSpores(stage.effects, new THREE.Vector3(i * 3, height, 0));
    stage.wait(2);
    return stage;
  }

  it('pop one mushroom after the other, without a ring', async () => {
    const { pieces, rings, sparks } = await burst(1);
    const caps = pieces.filter(({ shape }) => shape === 'redcap');
    expect(caps).toHaveLength(3);
    expect(new Set(caps.map(({ style }) => style.span)).size).toBe(3);
    expect(sparks.length).toBeGreaterThan(20);
    expect(rings).not.toHaveBeenCalled();
  });

  it('are smaller when many burst together, but each one shows', async () => {
    const one = await burst(1);
    vi.resetModules();
    const many = await burst(40);
    expect(many.sparks.length).toBeLessThan(one.sparks.length * 20);
    expect(many.pieces.length).toBeLessThanOrEqual(160);
    for (let i = 0; i < 40; i++) expect(many.sparks.some(({ at }) => Math.abs(at.x - i * 3) < 1)).toBe(true);
  });

  it('burst in the air under a flying enemy', async () => {
    const { sparks } = await burst(1, 2);
    for (const { at, time } of sparks) if (time < 0.1) expect(at.y).toBeGreaterThan(2);
  });
});

describe('the mushrooms on an enemy', () => {
  const ABOVE = new THREE.Vector3(1, 1.4, 3);
  const sporesOf = (left: number): NonNullable<Enemy['spores']> => ({ dragon: 'kinoko', damage: 30, radius: 1000, left });

  async function grow() {
    const { Caps } = await import('../src/scene/caps.ts');
    const caps = new Caps(40);
    const placed = new THREE.Matrix4();
    const show = (time: number, left: number | null, enemies = 1): number => {
      for (let id = 0; id < enemies; id++) caps.hold({ id, spores: left === null ? null : sporesOf(left) }, ABOVE, 1, time);
      return caps.count();
    };
    const read = (index: number): { at: THREE.Vector3; way: THREE.Quaternion; size: number } => {
      const [at, way, scale] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];
      caps.object.getMatrixAt(index, placed);
      placed.decompose(at, way, scale);
      return { at, way, size: scale.y };
    };
    return { show, read };
  }

  it('are three while the spores last, and none without', async () => {
    const { show, read } = await grow();
    expect(show(0, null)).toBe(0);
    expect(show(1, 60)).toBe(0);
    expect(show(2, 40)).toBe(3);
    for (const index of [0, 1, 2]) expect(read(index).at.distanceTo(ABOVE)).toBeLessThan(1.3);
    expect(show(3, null)).toBe(0);
    expect(show(4, 60)).toBe(0);
  });

  it('wait for the rain of the power before they grow', async () => {
    const { show } = await grow();
    show(0, 120);
    expect(show(0.7, 106)).toBe(0);
    expect(show(1.6, 88)).toBe(3);
  });

  it('are two each in a crowd', async () => {
    const { show } = await grow();
    show(0, 60, 40);
    expect(show(2, 40, 40)).toBe(80);
  });

  it('shrink when the spores are about to end', async () => {
    const { show, read } = await grow();
    show(0, 60);
    show(2, 30);
    const full = read(0).size;
    show(2, 5);
    expect(read(0).size).toBeCloseTo(full / 2);
  });

  it.each([false, true])('sway, except with reduced motion (%s)', async (isCalm) => {
    calm = isCalm;
    const { show, read } = await grow();
    show(0, 60);
    show(2, 40);
    const before = read(0).way;
    show(2.3, 34);
    expect(read(0).way.angleTo(before) < 0.001).toBe(isCalm);
  });
});
