import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Roll } from '../src/scene/casts/taiko.ts';
import type { StreamLook, StreamStyle } from '../src/scene/streams.ts';
import { castAt, crowdOf, openStage, roadAt, shotAt } from './casts.ts';

const FRAME = 1 / 60;
const TARGET = new THREE.Vector3(3, 0, 2);
const REACH = 6.06;
const BRIEF = 0.4;
let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

interface Stroke {
  look: StreamLook;
  path: THREE.Vector3[];
  style: StreamStyle;
  time: number;
}

async function watch() {
  const stage = await openStage();
  const { beat } = await import('../src/scene/casts/taiko.ts');
  const painted: Stroke[] = [];
  const marks: Stroke[] = [];
  const flying: number[] = [];
  let time = 0;
  vi.spyOn(stage.effects.streams, 'run').mockImplementation((look, path, style) => void (style.span < BRIEF ? marks : painted).push({ look, path: path.map((at) => at.clone()), style, time }));
  for (const [pool, act] of [[stage.effects.sparks, 'emit'], [stage.effects.crystals, 'toss'], [stage.effects.ribbons, 'cut'], [stage.effects.pieces, 'show']] as const) vi.spyOn(pool as unknown as Record<string, () => void>, act).mockImplementation(() => void flying.push(time));
  const [burst, orbit] = [vi.spyOn(stage.effects.rings, 'burst'), vi.spyOn(stage.effects.ribbons, 'orbit')];
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end - FRAME / 2; ) {
      time += FRAME;
      stage.effects.update(FRAME);
    }
  };
  const drum = (points: readonly THREE.Vector3[], roll?: Roll, road = roadAt(2)): void => beat(stage.effects, new THREE.Vector3(), REACH, points, roll, road);
  const roll = (speed: number, road = roadAt(2)): void => {
    for (let left = 4; left >= 0; left--) {
      wait(0.6 / speed);
      drum([TARGET], { left, seconds: (left * 0.6) / speed + 0.5 }, road);
    }
    wait(1);
  };
  return { ...stage, painted, marks, flying, burst, orbit, wait, drum, roll };
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const middle = (path: readonly THREE.Vector3[]): THREE.Vector3 => path.reduce((sum, at) => sum.add(at), new THREE.Vector3()).divideScalar(path.length);
const lengthOf = (path: readonly THREE.Vector3[]): number => path.slice(1).reduce((sum, at, i) => sum + at.distanceTo(path[i]!), 0);

describe('the three brush strokes of Taiko', () => {
  it('stand between the drum and the target, each wider and longer than the last', async () => {
    const { attacks, effects, painted, wait } = await watch();
    attacks.taiko(effects, shotAt([TARGET]));
    wait(1.2);
    const strokes = painted.slice(0, 3);
    expect(strokes.map(({ look }) => look)).toEqual(['lacquer', 'lacquer', 'lacquer']);
    for (const measure of [({ style }: Stroke) => style.width, ({ path }: Stroke) => lengthOf(path), ({ path }: Stroke) => -flat(middle(path), TARGET)]) {
      const sizes = strokes.map(measure);
      expect(sizes).toEqual(sizes.toSorted((a, b) => a - b));
    }
    for (const { path } of strokes) {
      const heights = path.map(({ y }) => y);
      expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.2);
    }
  });

  it('reach the target in a quarter of a second, where it will be, and flake away', async () => {
    const { attacks, effects, painted, marks, wait } = await watch();
    attacks.taiko(effects, shotAt([TARGET], { walks: [(seconds) => TARGET.clone().add(new THREE.Vector3(-seconds * 2, 0, 0))] }));
    wait(1.2);
    expect(marks).toHaveLength(1);
    expect(marks[0]!.time).toBeLessThanOrEqual(0.25);
    expect(flat(middle(marks[0]!.path), TARGET.clone().add(new THREE.Vector3(-0.44, 0, 0)))).toBeLessThan(0.2);
    for (const { time, style } of painted) expect(time + style.span).toBeLessThan(1.1);
  });

  it.each([1.2, 2, 5])('leave a target %f away in sight', async (far) => {
    const { attacks, effects, painted, wait } = await watch();
    const target = new THREE.Vector3(far, 0, 0);
    attacks.taiko(effects, shotAt([target]));
    wait(1);
    for (const { path, style } of painted) expect(target.x - Math.max(...path.map(({ x }) => x)) - style.width / 2).toBeGreaterThan(0.1);
  });

  it('paint a flying enemy at its own height', async () => {
    const { attacks, effects, marks, wait } = await watch();
    attacks.taiko(effects, shotAt([TARGET.clone().setY(1.55)]));
    wait(1);
    expect(middle(marks[0]!.path).y).toBeGreaterThan(2);
  });
});

describe('the roll of Taiko', () => {
  it.each([1, 2])('paints five different commas that leave together at speed %i', async (speed) => {
    const { painted, roll, burst, orbit } = await watch();
    roll(speed);
    expect(painted).toHaveLength(5);
    const places = painted.map(({ path }) => middle(path));
    for (const [i, a] of places.entries()) for (const b of places.slice(i + 1)) expect(flat(a, b)).toBeGreaterThan(1.2);
    const end = 3 / speed + 0.5;
    for (const { time, style } of painted) expect(Math.abs(time + style.span - end)).toBeLessThan(0.05);
    expect(new Set(painted.map(({ style }) => style.fade)).size).toBe(1);
    expect(burst).not.toHaveBeenCalled();
    expect(orbit).not.toHaveBeenCalled();
  });

  it('keeps the heads off the road, and the whole stroke in reach', async () => {
    const { painted, roll } = await watch();
    roll(1);
    for (const { path } of painted) {
      expect(Math.abs(path[0]!.z - 2)).toBeGreaterThan(0.7);
      for (const at of path) expect(Math.hypot(at.x, at.z)).toBeLessThanOrEqual(REACH + 0.01);
    }
    expect(new Set(painted.map(({ path }) => Math.sign(path[0]!.z - 2))).size).toBe(2);
  });

  it('follows the bends of the road', async () => {
    const { painted, roll } = await watch();
    const bend = Array.from({ length: 21 }, (_, order) => ({ at: order < 10 ? new THREE.Vector3(order - 10, 0, 2) : new THREE.Vector3((order - 10) * 0.5, 0, 2 - (order - 10) * 0.87), order }));
    roll(1, bend);
    for (const { path } of painted) expect(Math.min(...bend.map(({ at }) => flat(at, middle(path))))).toBeLessThan(1.5);
  });

  it('keeps its commas with reduced motion, without anything flying', async () => {
    calm = true;
    const { painted, roll, flying } = await watch();
    roll(1);
    expect(painted).toHaveLength(5);
    expect(flying).toEqual([]);
  });

  it.each([5, 10, 11, 13, 26])('still paints when Kagami prolongs it, with %i beats left', async (left) => {
    const { painted, drum, wait } = await watch();
    drum([TARGET], { left, seconds: 1 });
    wait(0.5);
    expect(painted).toHaveLength(1);
  });

  it('paints beside the enemies when the road is unknown', async () => {
    const { painted, drum, wait } = await watch();
    drum([TARGET, new THREE.Vector3(-3, 0, 2)], { left: 4, seconds: 1 }, []);
    wait(0.5);
    expect(painted).toHaveLength(1);
    expect(painted[0]!.path.every((at) => at.toArray().every(Number.isFinite))).toBe(true);
  });
});

describe('the drum of the allies', () => {
  it('paints one comma, gone in 0.7 s', async () => {
    const { painted, drum, wait } = await watch();
    drum([TARGET]);
    wait(1);
    expect(painted).toHaveLength(1);
    const [{ time, style }] = painted as [Stroke];
    expect(time + style.span).toBeLessThanOrEqual(0.72);
  });

  it('marks every enemy it hits with paint, for a short time', async () => {
    const { marks, drum, wait } = await watch();
    const enemies = crowdOf(30);
    drum(enemies);
    wait(1);
    expect(marks).toHaveLength(30);
    for (const [i, enemy] of enemies.entries()) expect(flat(middle(marks[i]!.path), enemy)).toBeLessThan(0.3);
    for (const { time, style } of marks) expect(time + style.span).toBeLessThan(0.7);
  });
});

it('has no gold and no sun left', async () => {
  const stage = await openStage();
  const { attackOf, powerOf } = stage;
  for (const { sparks, rings } of [attackOf('taiko', shotAt([TARGET])), powerOf('taiko', castAt(crowdOf(5)))]) {
    expect(sparks).not.toContain('sun');
    expect(rings).toEqual([]);
  }
});
