import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { castAt, crowdOf, openStage, roadAt, shotAt } from './casts.ts';
import type { Cast } from '../src/scene/spells.ts';

let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

const TALL = 1;
const BURIED = 0.3;
const FRAME = 1 / 30;
const ROAD_LINE = 2;
const gap = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const onRoad = (...places: number[]): THREE.Vector3[] => places.map((x, i) => new THREE.Vector3(x, 0, ROAD_LINE + (i % 3) * 0.25 - 0.25));

const scenes: Record<string, Cast> = {
  'spread over the map': castAt(onRoad(-10, -8, -7.4, -3, 0, 1.5, 7, 10)),
  'clumped together': castAt(onRoad(0, 0.3, 0.5, 0.8, 1, 1.2, 1.5, 1.7)),
  'in a file': castAt(onRoad(-6.5, -4.7, -2.5, -0.8, 1.1, 3, 4.6, 5.9)),
  'only one': castAt(onRoad(2)),
  'around the dragon': castAt(crowdOf(8), { road: roadAt(20) }),
};

interface Bolt {
  from: THREE.Vector3;
  to: THREE.Vector3;
  start: number;
  end: number;
}

async function watch(act: 'attack' | 'power', scene: Cast | Parameters<typeof shotAt>[0]) {
  const { effects, play, attacks, powers } = await openStage();
  const bolts: Bolt[] = [];
  const gems: { foot: THREE.Vector3; tip: THREE.Vector3; start: number; end: number; fall: number }[] = [];
  const shards: { at: THREE.Vector3; start: number; end: number }[] = [];
  let now = 0;
  let joint: THREE.Vector3 | null = null;
  vi.spyOn(effects.crystals, 'link').mockImplementation((_, from, to, __, span) => {
    const last = bolts.at(-1);
    if (last && last.start === now && from === joint) last.to = to.clone();
    else bolts.push({ from: from.clone(), to: to.clone(), start: now, end: now + span });
    joint = to;
  });
  vi.spyOn(effects.crystals, 'sprout').mockImplementation((_, from, to, __, span, fall = 0) => void gems.push({ foot: from.clone(), tip: to.clone(), start: now, end: now + span, fall }));
  vi.spyOn(effects.crystals, 'toss').mockImplementation((_, at, __, ___, span) => void shards.push({ at: at.clone(), start: now, end: now + span }));
  const quake = vi.spyOn(effects, 'onQuake');
  const dim = vi.spyOn(effects, 'onDim');
  if (act === 'attack') attacks.hibana(effects, shotAt(scene as Parameters<typeof shotAt>[0]));
  else powers.hibana(effects, scene as Cast);
  for (; now < 3; now += FRAME) play(1 / 60);
  return { bolts, gems, shards, quake, dim, big: gems.filter(({ foot, tip }) => tip.y - foot.y > TALL) };
}

describe('Éclair ricochet', () => {
  const targets: [THREE.Vector3, THREE.Vector3] = [new THREE.Vector3(3, 0.4, 2), new THREE.Vector3(1, 0.4, 2.2)];

  it('goes from the mouth to the first enemy, then bounces to the second, within 0.26 s', async () => {
    const { bolts } = await watch('attack', targets);
    expect(bolts[0]!.from.toArray()).toEqual([0, 2, 0]);
    expect(bolts[0]!.to.toArray()).toEqual([3, 0.4, 2]);
    const bounce = bolts.find(({ from, to }) => from.distanceTo(targets[0]) < 0.01 && to.distanceTo(targets[1]) < 0.01);
    expect(bounce!.start).toBeLessThanOrEqual(0.26);
  });

  it('bursts a small cluster beside each enemy, then shatters it before the attack after next', async () => {
    const { gems, shards } = await watch('attack', targets);
    for (const target of targets) {
      const mine = gems.filter(({ foot }) => gap(foot, target) < 1.2);
      expect(mine.length).toBeGreaterThanOrEqual(3);
      for (const { foot, tip } of mine) {
        expect(gap(foot, target)).toBeGreaterThan(0.4);
        expect(tip.y).toBeLessThan(1.1);
      }
      expect(shards.some(({ at }) => gap(at, target) < 1.3)).toBe(true);
    }
    const broken = Math.min(...shards.map(({ start }) => start));
    for (const { end } of gems) expect(end).toBeGreaterThanOrEqual(broken - 0.01);
    expect(Math.max(...shards.map(({ end }) => end))).toBeLessThan(0.9);
  });
});

describe.each(Object.entries(scenes))('Orage on enemies %s', (name, cast) => {
  it('plants its crystals beside the enemies, away from the dragons and off the road', async () => {
    const { big } = await watch('power', cast);
    expect(big.length).toBeGreaterThanOrEqual(Math.min(3, cast.points.length));
    expect(big.length).toBeLessThanOrEqual(8);
    for (const { foot } of big) {
      for (const enemy of cast.points) expect(gap(foot, enemy)).toBeGreaterThan(0.8);
      for (const dragon of cast.dragons) expect(gap(foot, dragon)).toBeGreaterThan(1.2);
      if (name !== 'around the dragon') expect(Math.abs(foot.z - ROAD_LINE)).toBeGreaterThan(0.9);
      expect(Math.min(...cast.points.map((enemy) => gap(foot, enemy)))).toBeLessThan(4);
    }
    const stands = big.map(({ foot, tip }) => foot.clone().addScaledVector(tip.clone().sub(foot).normalize(), BURIED));
    stands.forEach((one, i) => stands.slice(i + 1).forEach((other) => expect(gap(one, other)).toBeGreaterThan(1.19)));
  });

  it('never draws a bolt longer than 4, nor more than 10 at once', async () => {
    const { bolts } = await watch('power', cast);
    expect(bolts.length).toBeGreaterThan(0);
    for (const { from, to } of bolts) expect(from.distanceTo(to)).toBeLessThanOrEqual(4);
    for (const { start } of bolts) expect(bolts.filter((bolt) => bolt.start <= start && bolt.end > start).length).toBeLessThanOrEqual(10);
  });

  it('shatters every crystal, all together, before 2.5 s', async () => {
    const { big, gems, shards, bolts } = await watch('power', cast);
    for (const { foot, tip, end } of big) expect(shards.some(({ at, start }) => gap(at, foot) < gap(tip, foot) + 0.5 && Math.abs(start - end) <= 2 * FRAME)).toBe(true);
    const ends = big.map(({ end }) => end);
    expect(Math.max(...ends) - Math.min(...ends)).toBeLessThan(0.4);
    for (const { end } of [...gems, ...shards, ...bolts]) expect(end).toBeLessThanOrEqual(2.5);
  });
});

it('stays under 200 crystals whatever its luck', async () => {
  const { powerOf } = await openStage();
  const counts = Array.from({ length: 300 }, () => powerOf('hibana', castAt(crowdOf(40))).crystals.length);
  expect(Math.max(...counts)).toBeLessThanOrEqual(200);
});

it('drops the crystals from the sky one after the other', async () => {
  const { big } = await watch('power', scenes['in a file']!);
  expect(big).toHaveLength(8);
  expect(big.every(({ fall }) => fall > 0)).toBe(true);
  expect(new Set(big.map(({ start }) => start)).size).toBeGreaterThanOrEqual(6);
});

it('plants the same crystals without a fall, a tremor or a dark sky when animations are reduced', async () => {
  calm = true;
  const { big, quake, dim, bolts } = await watch('power', scenes['in a file']!);
  expect(big).toHaveLength(8);
  expect(big.every(({ fall }) => fall === 0)).toBe(true);
  expect(quake).not.toHaveBeenCalled();
  expect(dim).not.toHaveBeenCalled();
  const pairs = bolts.map(({ from, to }) => [from, to].map((at) => at.toArray().map((part) => part.toFixed(1))).join());
  expect(new Set(pairs).size).toBe(pairs.length);
});
