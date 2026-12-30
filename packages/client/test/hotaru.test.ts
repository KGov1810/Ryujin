import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PieceStyle } from '../src/scene/pieces.ts';
import type { Spark } from '../src/scene/sparks.ts';
import type { Cast, Shot } from '../src/scene/spells.ts';
import { castAt, crowdOf, openStage, roadAt, shotAt } from './casts.ts';

const FRAME = 1 / 60;
const HIT = 0.25;
const TARGET = new THREE.Vector3(3, 0.4, 2);

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
});

afterEach(() => vi.restoreAllMocks());

interface Shown {
  at: THREE.Vector3;
  style: PieceStyle;
  time: number;
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

async function watch(run: (stage: Awaited<ReturnType<typeof openStage>>) => void, seconds = 3) {
  const stage = await openStage();
  const flies: Shown[] = [];
  const sparks: (Spark & { time: number })[] = [];
  const threads: { time: number; span: number }[] = [];
  const dims: number[][] = [];
  let time = 0;
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((shape, at, style) => {
    expect(shape).toBe('firefly');
    flies.push({ at, style, time });
  });
  vi.spyOn(stage.effects.sparks, 'emit').mockImplementation((spark) => void sparks.push({ ...spark, at: spark.at.clone(), time }));
  vi.spyOn(stage.effects.ribbons, 'blade').mockImplementation((_, __, ___, ____, span) => void threads.push({ time, span }));
  stage.effects.onDim = (...dim) => dims.push(dim);
  run(stage);
  for (; time < seconds; time += FRAME) stage.effects.update(FRAME);
  return { flies, sparks, threads, dims };
}

const attack = (shot: Shot) => watch(({ attacks, effects }) => attacks.hotaru(effects, shot));
const power = (cast: Cast) => watch(({ powers, effects }) => powers.hotaru(effects, cast));

function landing({ at, velocity, gravity = 0, span }: Spark): THREE.Vector3 {
  return at.clone().addScaledVector(velocity!, span).setY(at.y + velocity!.y * span - (gravity * span * span) / 2);
}

describe('the drop of light', () => {
  it.each([
    ['Hotaru', new THREE.Vector3()],
    ['Kagami, who copies it', new THREE.Vector3(6, 0, -3)],
  ])('leaves from behind %s, flies over the head and hits in time', async (_, center) => {
    const { sparks } = await attack(shotAt([TARGET], { center, from: new THREE.Vector3(-9, 2, 9) }));
    const drop = sparks.find(({ look }) => look === 'drop')!;
    const ahead = TARGET.clone().sub(center).setY(0).normalize();
    expect(drop.at.clone().sub(center).dot(ahead)).toBeLessThan(-0.8);
    expect(drop.at.y).toBeGreaterThan(0.8);
    expect(drop.time + drop.span).toBeLessThanOrEqual(HIT);
    expect(landing(drop).distanceTo(TARGET)).toBeLessThan(0.05);
    const top = drop.at.y + drop.velocity!.y ** 2 / (2 * drop.gravity!);
    expect(top).toBeGreaterThan(1.8);
  });

  it('lets fireflies out where it bursts', async () => {
    const { flies } = await attack(shotAt([TARGET]));
    expect(flies.length).toBeGreaterThan(0);
    expect(flies[0]!.time).toBeLessThanOrEqual(HIT + FRAME);
    expect(flies[0]!.style.from!.distanceTo(TARGET)).toBeLessThan(0.3);
    for (const { at } of flies) expect(flat(at, TARGET)).toBeLessThan(1.4);
  });
});

describe('the fireflies', () => {
  it('are sixty at most, and find every one of forty enemies', async () => {
    const points = crowdOf(40);
    const { flies } = await power(castAt(points));
    const alive = flies.map(({ time }) => flies.filter((other) => other.time <= time && other.time + other.style.span > time + 0.001).length);
    expect(Math.max(...alive)).toBeLessThanOrEqual(60);
    for (const point of points) expect(flies.some(({ at }) => at.distanceTo(point) < 1)).toBe(true);
  });

  it('rise from the grass on both sides of the road, never on it', async () => {
    const road = roadAt(2);
    const { flies } = await power(castAt([new THREE.Vector3(3, 0, 2), new THREE.Vector3(-3, 0, 2)], { road }));
    const born = flies.filter(({ style }) => style.from!.y < 0.3).map(({ style }) => style.from!);
    expect(born.length).toBeGreaterThan(15);
    expect(born.some(({ z }) => z > 3) && born.some(({ z }) => z < 1)).toBe(true);
    for (const home of born) expect(Math.min(...road.map(({ at }) => flat(at, home)))).toBeGreaterThan(1);
  });

  it('join a walker where it will be, and a glider at its height', async () => {
    const start = new THREE.Vector3(-3, 1.55, 2);
    const { flies } = await power(castAt([start], { walks: [(seconds) => start.clone().setX(start.x + seconds)] }));
    const last = Math.max(...flies.map(({ time, style }) => time + style.span));
    const { at, time, style } = flies.find((fly) => fly.time + fly.style.span === last)!;
    expect(Math.abs(at.x - (start.x + time + style.span))).toBeLessThan(0.7);
    expect(at.y).toBeGreaterThan(1.55);
  });

  it('give the daylight back in time and leave nothing behind', async () => {
    const { flies, sparks, threads, dims } = await power(castAt(crowdOf(40)));
    expect(dims).toHaveLength(1);
    expect(dims[0]![0]).toBeCloseTo(0.33);
    expect(dims[0]![1]).toBeLessThanOrEqual(2.4);
    expect(threads.length).toBeGreaterThan(0);
    const ends = [...flies.map(({ time, style }) => time + style.span), ...[...sparks, ...threads].map(({ time, span }) => time + span)];
    expect(Math.max(...ends)).toBeLessThanOrEqual(2.5);
  });

  it('are calm without a target', async () => {
    expect((await power(castAt([]))).flies).toEqual([]);
  });
});

describe('the fireflies of the mark', () => {
  const above = new THREE.Vector3(1, 2, 3);
  const spotOf = (swarm: { object: THREE.InstancedMesh }, index: number): THREE.Matrix4 => {
    const placed = new THREE.Matrix4();
    swarm.object.getMatrixAt(index, placed);
    return placed;
  };
  const placeOf = (swarm: { object: THREE.InstancedMesh }, index: number): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(spotOf(swarm, index));

  it('take the shape of the piece without changing it', async () => {
    const { Fireflies } = await import('../src/scene/fireflies.ts');
    const shape = new THREE.BoxGeometry();
    const width = shape.getAttribute('position').getX(0);
    const swarm = new Fireflies(3);
    const [mesh, ball] = [swarm.object, swarm.object.geometry];
    swarm.dress(shape);
    swarm.hold({ id: 1, markTicks: 60 }, above, 1, 0);
    expect(swarm.count()).toBe(4);
    expect(swarm.object).toBe(mesh);
    expect(swarm.object.geometry).not.toBe(ball);
    expect(swarm.object.geometry.getAttribute('position').count).toBe(24);
    expect(shape.getAttribute('position').getX(0)).toBe(width);
  });

  it('sit on the hunter by two and circle it by two, head first', async () => {
    const { Fireflies } = await import('../src/scene/fireflies.ts');
    const swarm = new Fireflies(3);
    const placesAt = (time: number, at = above): THREE.Vector3[] => {
      swarm.hold({ id: 1, markTicks: 60 }, at, 1, time);
      swarm.count();
      return [0, 1, 2, 3].map((i) => placeOf(swarm, i));
    };
    const before = placesAt(1);
    const head = new THREE.Vector3(0, 0, 1).transformDirection(spotOf(swarm, 2));
    const after = placesAt(1.02);
    const moved = before.map((at, i) => after[i]!.distanceTo(at));
    expect(moved.map((way) => way > 0.01)).toEqual([false, false, true, true]);
    expect(after[2]!.clone().sub(before[2]!).setY(0).normalize().dot(head.setY(0).normalize())).toBeGreaterThan(0.95);
    const walked = placesAt(1, above.clone().setX(5));
    expect(walked[0]!.x - before[0]!.x).toBeCloseTo(4);
  });
});
