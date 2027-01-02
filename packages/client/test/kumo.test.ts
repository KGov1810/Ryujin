import { createBattle, enemyPosition, forestEdge, sameRank, step } from '@ryujin/sim';
import type { Battle, Wisp } from '@ryujin/sim';
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { castAt, openStage, shotAt } from './casts.ts';

const FRAME = 1 / 60;
const ROAD_EDGE = 0.7;
const HALF_CELL = 500;
const CUT = 5;
const LANDING = 1 / 3.5;
let calm = false;

beforeEach(() => {
  vi.resetModules();
  vi.restoreAllMocks();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

interface Band {
  path: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  span: number;
  time: number;
}

async function watch() {
  const stage = await openStage();
  const { Ribbons } = await import('../src/scene/ribbons.ts');
  const bands: Band[] = [];
  const sparks: { time: number; span: number }[] = [];
  let time = 0;
  vi.spyOn(Ribbons.prototype, 'add').mockImplementation((span, values) => void bands.push({ path: values['aShape']![0]!, from: new THREE.Vector3(...values['aFrom']!), to: new THREE.Vector3(...values['aTo']!), span, time }));
  vi.spyOn(stage.effects.sparks, 'emit').mockImplementation(({ span }) => void sparks.push({ time, span }));
  const burst = vi.spyOn(stage.effects.rings, 'burst');
  const orbit = vi.spyOn(stage.effects.ribbons, 'orbit');
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end; ) {
      time += FRAME;
      stage.effects.update(FRAME);
    }
  };
  return { ...stage, bands, sparks, burst, orbit, wait };
}

describe('the silk bands of Kumo', () => {
  it.each([['walking', 0.4], ['flying', 1.95]])('a thread touches a %s enemy within a quarter of a second, then bands follow it and tighten', async (_, height) => {
    const { attacks, effects, bands, burst, orbit, wait } = await watch();
    const walk = (seconds: number): THREE.Vector3 => new THREE.Vector3(3 - 1.5 * seconds, height, 2);
    const from = new THREE.Vector3(0, 1.2, 0);
    attacks.kumo(effects, shotAt([walk(0)], { from, walks: [walk] }));
    wait(1.5);
    const [thread, ...others] = bands;
    expect(thread!.path).toBe(CUT);
    expect(thread!.from.toArray()).toEqual(from.toArray());
    expect(thread!.time + thread!.span * LANDING).toBeLessThanOrEqual(0.25);
    expect(flat(thread!.to, walk(0.2))).toBeLessThan(0.5);
    expect(others.length).toBeGreaterThanOrEqual(6);
    for (const band of others) {
      expect(band.path).not.toBe(CUT);
      expect(band.time).toBeGreaterThanOrEqual(0.2);
      expect(flat(band.from, walk(band.time))).toBeLessThan(1.4);
      expect(band.time + band.span).toBeLessThan(1.2);
    }
    expect(burst).not.toHaveBeenCalled();
    expect(orbit).not.toHaveBeenCalled();
  });
});

const wayOf = (progress: number): number => {
  const [before, after] = [-HALF_CELL, HALF_CELL].map((shift) => enemyPosition(forestEdge, Math.max(0, progress + shift)));
  return Math.atan2(after!.z - before!.z, after!.x - before!.x);
};
const wayAt = ({ q, r }: Wisp['hex']): number => wayOf(forestEdge.path.findIndex((cell) => cell.q === q && cell.r === r) * 2 * HALF_CELL);

describe('the Nest of Kumo', () => {
  const nest = async () => {
    const { hexToWorld } = await import('../src/scene/units.ts');
    const cells = Array.from({ length: 6 }, (_, i) => forestEdge.path[2 + i * 3]!);
    const road = forestEdge.path.map((hex, i) => ({ at: hexToWorld(hex), order: forestEdge.path.length - i }));
    const points = cells.map((hex) => hexToWorld(hex));
    return { cells, points, cast: castAt(points, { road, center: new THREE.Vector3(points[0]!.x + 2, 0, points[0]!.z) }) };
  };

  it('runs one thread from web to web in the order of the road, and crosses it each time', async () => {
    const { powers, effects, bands, sparks, burst, orbit, wait } = await watch();
    const { points, cast } = await nest();
    powers.kumo(effects, cast);
    wait(3);
    expect(bands).toHaveLength(12);
    bands.slice(1).forEach((band, i) => expect(flat(band.from, bands[i]!.to)).toBeLessThan(0.01));
    points.forEach((point, i) => {
      const crossing = bands[i * 2 + 1]!;
      expect(flat(crossing.from.clone().lerp(crossing.to, 0.5), point)).toBeLessThan(0.3);
      expect(flat(crossing.from, crossing.to)).toBeGreaterThan(2 * ROAD_EDGE);
    });
    for (const { time, span } of [...bands, ...sparks]) expect(time + span).toBeLessThanOrEqual(2.5);
    expect(burst).not.toHaveBeenCalled();
    expect(orbit).not.toHaveBeenCalled();
  });

  it('opens each web when the thread has crossed there, all six before 2.5 seconds', async () => {
    const { FLIGHT, STEP } = await import('../src/scene/casts/kumo.ts');
    const { powers, effects, bands, wait } = await watch();
    const { cast } = await nest();
    powers.kumo(effects, cast);
    wait(3);
    for (let i = 0; i < 6; i++) expect(bands[i * 2 + 1]!.time + bands[i * 2 + 1]!.span * LANDING).toBeCloseTo(FLIGHT + i * STEP, 1);
    expect(FLIGHT + 5 * STEP + 0.5).toBeLessThanOrEqual(2.5);
  });
});

describe('the webs on the road', () => {
  const webOn = (index: number, change: Partial<Wisp> = {}): Wisp => ({ id: index + 1, dragon: 'kumo', hex: forestEdge.path[index]!, isStrewn: false, damage: 0, radius: 800, hold: 30, ...change });

  async function hang(wisps: Wisp[]) {
    const { Webs } = await import('../src/scene/webs.ts');
    const webs = new Webs();
    const battle: Battle = createBattle(forestEdge, 1, sameRank(['kumo'], 1));
    while (battle.enemies.length === 0) step(battle, []);
    battle.wisps = wisps;
    Object.assign(battle, { dragons: [{ id: 'kumo' }] });
    const show = (time: number): void => webs.update(battle, time, () => 0, wayAt);
    const placed = (index: number): THREE.Matrix4 => {
      const matrix = new THREE.Matrix4();
      webs.object.getMatrixAt(index, matrix);
      return matrix;
    };
    const pull = (index: number): number[] => {
      const field = webs.object.geometry.getAttribute('aPull');
      return [field.getX(index), field.getY(index), field.getZ(index), field.getW(index)];
    };
    const anchors = (): THREE.Vector3[] => {
      const field = webs.object.geometry.getAttribute('aAnchor');
      const found = new Map<string, THREE.Vector3>();
      for (let i = 0; i < field.count; i++) if (field.getZ(i) > 0) found.set(`${field.getX(i)} ${field.getY(i)}`, new THREE.Vector3(field.getX(i), 0, field.getY(i)));
      return [...found.values()];
    };
    const [first] = battle.enemies;
    battle.enemies = [first!];
    return { webs, battle, enemy: first!, show, placed, pull, anchors };
  }

  it('are tied in the grass on both sides of the road, in the bends too', async () => {
    const { createGround } = await import('../src/scene/ground.ts');
    const { hexToWorld } = await import('../src/scene/units.ts');
    const land = createGround(forestEdge);
    const cells = forestEdge.path.map((_, i) => i).slice(1, -3);
    const { webs, show, placed, anchors } = await hang(cells.map((index) => webOn(index)));
    show(0);
    show(20);
    expect(anchors()).toHaveLength(6);
    const bends = cells.filter((index) => Math.abs(Math.sin(wayOf(index * 1000 - 400) - wayOf(index * 1000 + 400))) > 0.1);
    expect(bends.length).toBeGreaterThan(0);
    const folds = webs.object.geometry.getAttribute('aFold');
    cells.forEach((index, i) => {
      const center = hexToWorld(forestEdge.path[index]!);
      const way = wayAt(forestEdge.path[index]!);
      const [side, reach] = [folds.getX(i), folds.getY(i)];
      const ties = anchors().map(({ x, z }) => (side * z > 0 ? new THREE.Vector3(x * (1 - Math.abs(side)), 0, z * (1 + reach)) : new THREE.Vector3(x, 0, z)).applyMatrix4(placed(i)));
      for (const tie of ties) expect(land.pathDistance(tie.x, tie.z), `cell ${index}`).toBeGreaterThan(ROAD_EDGE);
      const sides = ties.map(({ x, z }) => Math.sign((z - center.z) * Math.cos(way) - (x - center.x) * Math.sin(way)));
      expect(sides.filter((side) => side > 0)).toHaveLength(3);
    });
  });

  it('are pulled onto the enemy they caught as long as it is stopped, then tear', async () => {
    const { battle, webs, enemy, show, placed, pull } = await hang([webOn(4)]);
    enemy.progress = 3600;
    show(0);
    show(2);
    expect(pull(0)).toEqual([0, 0, 0, 0]);
    battle.wisps = [];
    enemy.stunTicks = 30;
    show(2.1);
    show(2.6);
    const [x, z, shut, torn] = pull(0);
    const at = new THREE.Vector3(x, 0, z).applyMatrix4(placed(0));
    const spot = enemyPosition(forestEdge, 3600);
    expect(flat(at, new THREE.Vector3(spot.x / 1000, 0, spot.z / 1000))).toBeLessThan(0.01);
    expect([shut, torn]).toEqual([1, 0]);
    show(9);
    expect(webs.object.count).toBe(1);
    enemy.stunTicks = 0;
    show(9.1);
    show(9.3);
    expect(pull(0)[3]).toBeGreaterThan(0);
    show(9.7);
    expect(webs.object.count).toBe(0);
  });

  it('leave with Kumo, without catching an enemy another dragon has stunned', async () => {
    const { battle, webs, enemy, show } = await hang([webOn(4)]);
    enemy.progress = 3600;
    show(0);
    Object.assign(battle, { wisps: [], dragons: [] });
    enemy.stunTicks = 30;
    show(1);
    expect(webs.object.count).toBe(0);
  });

  it('leave with an enemy that dies', async () => {
    const { battle, webs, enemy, show } = await hang([webOn(4)]);
    enemy.progress = 3600;
    show(0);
    battle.wisps = [];
    enemy.stunTicks = 30;
    show(1);
    battle.enemies = [];
    show(1.1);
    show(2);
    expect(webs.object.count).toBe(0);
  });

  it('open and close at once with reduced motion', async () => {
    calm = true;
    const { battle, enemy, show, placed, pull } = await hang([webOn(4)]);
    enemy.progress = 3600;
    show(0);
    for (const time of [0.42, 0.5, 0.7]) {
      show(time);
      expect(new THREE.Vector3().setFromMatrixScale(placed(0)).x).toBeCloseTo(1);
    }
    battle.wisps = [];
    enemy.stunTicks = 30;
    show(1);
    expect(pull(0)[2]).toBe(1);
  });
});
