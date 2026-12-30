import { createBattle, forestEdge, sameRank } from '@ryujin/sim';
import type { Battle, Hex } from '@ryujin/sim';
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PieceStyle } from '../src/scene/pieces.ts';
import type { Spark } from '../src/scene/sparks.ts';
import { castAt, openStage, roadAt, shotAt } from './casts.ts';

const FRAME = 1 / 60;
const FLIGHT = 0.4;
const STEP = 0.11;
const TARGET = new THREE.Vector3(3, 0.4, 2);
const cells = roadAt(2).slice(4, 14).map(({ at }) => at);

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
});

afterEach(() => vi.restoreAllMocks());

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

async function watch(run: (stage: Awaited<ReturnType<typeof openStage>>) => void, seconds = 3) {
  const stage = await openStage();
  const foxes: { at: THREE.Vector3; style: PieceStyle; time: number; lands: number }[] = [];
  const sparks: (Spark & { time: number })[] = [];
  const flames: { at: THREE.Vector3; time: number; span: number }[] = [];
  const dims: number[][] = [];
  let time = 0;
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((shape, at, style) => {
    expect(shape).toBe('foxfire');
    foxes.push({ at, style, time, lands: time + style.span * style.rise! });
  });
  vi.spyOn(stage.effects.sparks, 'emit').mockImplementation((spark) => void sparks.push({ ...spark, at: spark.at.clone(), time }));
  vi.spyOn(stage.effects.ribbons, 'flame').mockImplementation((at, _, __, ___, span) => void flames.push({ at: at.clone(), time, span }));
  vi.spyOn(stage.effects.ribbons, 'trail').mockImplementation((_, from, __, ___, ____, span) => void flames.push({ at: from.clone(), time, span }));
  stage.effects.onDim = (...dim) => dims.push(dim);
  run(stage);
  for (; time < seconds; time += FRAME) stage.effects.update(FRAME);
  const ends = [...foxes.map((fox) => fox.time + fox.style.span), ...[...sparks, ...flames].map((one) => one.time + one.span)];
  return { foxes, sparks, flames, dims, end: Math.max(...ends) };
}

describe('the fox fire', () => {
  it.each([
    ['Kitsunebi', new THREE.Vector3()],
    ['Kagami, who copies it', new THREE.Vector3(6, 0, -3)],
  ])('leaps from behind %s and lands on the cell when the fire is born', async (_, center) => {
    const { foxes } = await watch(({ attacks, effects }) => attacks.kitsunebi(effects, shotAt([TARGET], { center })));
    expect(foxes).toHaveLength(1);
    const [{ at, style, lands }] = foxes as [(typeof foxes)[0]];
    expect(flat(at, TARGET)).toBeLessThan(0.01);
    expect(lands).toBeCloseTo(FLIGHT);
    const ahead = TARGET.clone().sub(center).setY(0).normalize();
    expect(style.from!.clone().sub(center).dot(ahead)).toBeLessThan(-0.5);
    expect(flat(style.from!, center)).toBeLessThan(2.5);
    const snout = new THREE.Vector3(Math.sin(style.turn!), 0, Math.cos(style.turn!));
    expect(snout.dot(at.clone().sub(style.from!).setY(0).normalize())).toBeCloseTo(1);
  });
});

describe('the procession', () => {
  it('leaps from cell to cell in the order of the road, in the dark, and ends in time', async () => {
    const { foxes, dims, end } = await watch(({ powers, effects }) => powers.kitsunebi(effects, castAt(cells)));
    expect(foxes).toHaveLength(10);
    foxes.forEach(({ at, style, lands }, i) => {
      expect(flat(at, cells[i]!)).toBeLessThan(0.01);
      expect(Math.abs(lands - FLIGHT - i * STEP)).toBeLessThan(0.05);
      if (i > 0) expect(flat(style.from!, cells[i - 1]!)).toBeLessThan(0.01);
    });
    expect(dims).toHaveLength(1);
    expect(dims[0]![0]).toBeCloseTo(0.33);
    expect(dims[0]![1]).toBeLessThanOrEqual(2.5);
    expect(end).toBeLessThanOrEqual(2.5);
  });

  it('stays calm without a dark cell', async () => {
    expect((await watch(({ powers, effects }) => powers.kitsunebi(effects, castAt([])))).foxes).toEqual([]);
  });
});

it('explodes in soft flames around its cell, without a star', async () => {
  const { burstFire } = await import('../src/scene/casts/kitsunebi.ts');
  const { sparks, flames, end } = await watch(({ effects }) => burstFire(effects, TARGET));
  expect(flames.length).toBeGreaterThan(6);
  for (const { at } of [...flames, ...sparks]) expect(flat(at, TARGET)).toBeLessThan(1);
  expect(sparks.map(({ look }) => look)).not.toContain('sun');
  expect(end).toBeLessThan(1.3);
});

describe('the fires that stay', () => {
  function litBattle(hexes: readonly Hex[]): Battle {
    const battle = createBattle(forestEdge, 1, sameRank(['kitsunebi'], 1));
    battle.wisps = hexes.map((hex, i) => ({ id: i + 1, dragon: 'kitsunebi', hex, isStrewn: false, damage: 86, radius: 1800 }));
    return battle;
  }

  async function light(hexes: readonly Hex[]) {
    const { Foxfires } = await import('../src/scene/foxfires.ts');
    const fires = new Foxfires();
    const battle = litBattle(hexes);
    return { fires, flames: fires.object.children[1] as THREE.InstancedMesh, show: (time: number) => fires.update(battle, time, () => 0) };
  }

  it('are eighty at most', async () => {
    const { flames, show } = await light(Array.from({ length: 100 }, (_, i) => forestEdge.path[i % forestEdge.path.length]!));
    show(0);
    expect(flames.count).toBe(80);
  });

  it('take the shape of the fox without changing the piece', async () => {
    const { fires, flames } = await light([]);
    const cones = flames.geometry;
    fires.dress(new Map());
    expect(flames.geometry).toBe(cones);
    const shape = new THREE.BoxGeometry();
    const width = shape.getAttribute('position').getX(0);
    fires.dress(new Map([['foxfire', shape]]));
    expect(flames.geometry).not.toBe(cones);
    expect(flames.geometry.getAttribute('position').count).toBe(24);
    expect(shape.getAttribute('position').getX(0)).toBe(width);
  });

  it('never turn their back on those who come', async () => {
    const { hexToWorld } = await import('../src/scene/units.ts');
    const { path } = forestEdge;
    const { flames, show } = await light(path);
    show(0);
    show(20);
    const placed = new THREE.Matrix4();
    for (let i = 1; i < path.length; i++) {
      flames.getMatrixAt(i, placed);
      const snout = new THREE.Vector3(0, 0, 1).transformDirection(placed);
      expect(snout.dot(hexToWorld(path[i - 1]!).sub(hexToWorld(path[i]!)).normalize())).toBeGreaterThan(0);
    }
  });
});
