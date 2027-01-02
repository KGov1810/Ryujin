import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SIGHT } from '../src/scene/casts/ground.ts';
import type { PieceShape, PieceStyle } from '../src/scene/pieces.ts';
import { castAt, crowdOf, openStage, shotAt } from './casts.ts';

vi.mock('../src/scene/models.ts', () => ({ modelOf: () => null, readyModel: () => null }));

const FRAME = 1 / 60;
const UP = new THREE.Vector3(0, 1, 0);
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

async function watch() {
  const stage = await openStage();
  const pieces: Shown[] = [];
  const sparks: { time: number; span: number }[] = [];
  const rings = vi.spyOn(stage.effects.rings, 'burst');
  const orbit = vi.spyOn(stage.effects.ribbons, 'orbit');
  const run = vi.spyOn(stage.effects.streams, 'run');
  let time = 0;
  vi.spyOn(stage.effects.pieces, 'show').mockImplementation((shape, at, style) => void pieces.push({ shape, at: at.clone(), style, time }));
  vi.spyOn(stage.effects.sparks, 'emit').mockImplementation(({ span }) => void sparks.push({ time, span }));
  const wait = (seconds: number): void => {
    for (const end = time + seconds; time < end; ) {
      time += FRAME;
      stage.effects.update(FRAME);
    }
  };
  const last = (): number => Math.max(...[...sparks, ...pieces.map(({ time, style }) => ({ time, span: style.span }))].map(({ time, span }) => time + span));
  const drawsCircle = (): boolean => rings.mock.calls.length + orbit.mock.calls.length > 0;
  return { ...stage, pieces, run, wait, last, drawsCircle };
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const arrival = ({ style, time }: Shown): number => time + style.span * style.rise!;
const tailOf = ({ style }: Shown): THREE.Vector3 => UP.clone().applyAxisAngle(new THREE.Vector3(1, 0, 0), style.tilt!.to!).applyQuaternion(style.way!);

describe('the clock hand thrown by Toki', () => {
  it('leaves the clock point first, hits in a quarter of a second, then comes home', async () => {
    const { attacks, effects, pieces, wait, last, drawsCircle } = await watch();
    const target = new THREE.Vector3(3, 0.4, 2);
    attacks.toki(effects, shotAt([target]));
    wait(2);
    const [dart] = pieces;
    expect(pieces.every(({ shape }) => shape === 'clockhand')).toBe(true);
    expect(flat(dart!.style.from!, new THREE.Vector3())).toBeLessThan(1.5);
    expect(arrival(dart!)).toBeLessThanOrEqual(0.25);
    expect(new THREE.Ray(target, SIGHT.clone().normalize()).distanceToPoint(dart!.at)).toBeLessThan(0.3);
    expect(tailOf(dart!).dot(dart!.at.clone().sub(dart!.style.from!))).toBeLessThan(0);
    const home = pieces.at(-1)!;
    expect(flat(home.at, new THREE.Vector3())).toBeLessThan(0.5);
    expect(tailOf(home).dot(home.at.clone().sub(home.style.from!))).toBeLessThan(0);
    expect(pieces.length).toBeLessThanOrEqual(16);
    expect(drawsCircle()).toBe(false);
    expect(last()).toBeLessThan(1);
  });

  it('is never lost between two parts of its flight', async () => {
    const { attacks, effects, pieces, wait } = await watch();
    attacks.toki(effects, shotAt([new THREE.Vector3(-3, 0.4, 2)]));
    wait(2);
    pieces.slice(1).forEach((next, i) => {
      const before = pieces[i]!;
      expect(next.style.from!.distanceTo(before.at)).toBeLessThan(0.01);
      expect(before.time + before.style.span).toBeGreaterThan(next.time);
    });
  });
});

describe('the Temps figé of Toki', () => {
  it.each([1, 5, 40])('plants one needle beside each of %i enemies, where the stop holds it', async (count) => {
    const { STRIKE, standOf } = await import('../src/scene/casts/toki.ts');
    const { plantedAt } = await import('../src/scene/holds.ts');
    const { powers, effects, pieces, wait, last, drawsCircle } = await watch();
    const cast = castAt(Array.from({ length: count }, (_, i) => new THREE.Vector3(i * 0.3 - 6, 0, 2)), { ids: Array.from({ length: count }, (_, i) => 100 + i) });
    powers.toki(effects, cast);
    wait(3);
    const landed = pieces.filter((piece) => piece.time + piece.style.span > STRIKE);
    expect(landed).toHaveLength(count);
    cast.points.forEach((at, i) => {
      const { foot, way, length } = plantedAt(100 + i, standOf(100 + i, at, new THREE.Vector3(-1, 0, 0)), 1);
      const needle = landed.find((piece) => piece.at.distanceTo(foot) < 0.01)!;
      expect(needle.style.size).toBe(length);
      expect(tailOf(needle).angleTo(way)).toBeLessThan(0.01);
      expect(needle.style.way!.angleTo(new THREE.Quaternion().setFromUnitVectors(UP, way))).toBeLessThan(0.01);
      expect(Math.abs(arrival(needle) - STRIKE)).toBeLessThan(0.04);
    });
    expect(pieces.length).toBeLessThanOrEqual(160);
    expect(drawsCircle()).toBe(false);
    expect(last()).toBeLessThanOrEqual(2.5);
  });

  it('stands where the crowd draws the enemy, on a bend too', async () => {
    const { EnemyCrowd } = await import('../src/scene/enemies.ts');
    const { STRIKE } = await import('../src/scene/casts/toki.ts');
    const { plantedAt } = await import('../src/scene/holds.ts');
    const { hexToWorld, toWorld } = await import('../src/scene/units.ts');
    const { createBattle, enemyPosition, forestEdge, step } = await import('@ryujin/sim');
    const battle = createBattle(forestEdge, 1);
    while (battle.enemies.length === 0) step(battle, []);
    const [model] = battle.enemies;
    battle.enemies = [2300, 4700, 6400, 8800].map((progress, i) => ({ ...model!, id: 20 + i, progress, stunTicks: 80 }));
    const crowd = new EnemyCrowd();
    crowd.remember(battle);
    crowd.update(battle, 1, FRAME, 0, new THREE.PerspectiveCamera());
    const road = forestEdge.path.map((hex, i) => ({ at: hexToWorld(hex), order: forestEdge.path.length - 1 - i }));
    const { powers, effects, pieces, wait } = await watch();
    powers.toki(effects, castAt(battle.enemies.map(({ progress }) => toWorld(enemyPosition(forestEdge, progress))), { road, ids: battle.enemies.map(({ id }) => id) }));
    wait(1);
    const landed = pieces.filter((piece) => piece.time + piece.style.span > STRIKE);
    for (const { id } of battle.enemies) {
      const { foot } = plantedAt(id, crowd.placeOf(id)!, 1);
      expect(Math.min(...landed.map(({ at }) => at.distanceTo(foot)))).toBeLessThan(0.1);
    }
  });

  it('plants a needle as long as the enemy is wide', async () => {
    const { plantedAt } = await import('../src/scene/holds.ts');
    const { powers, effects, pieces, wait } = await watch();
    powers.toki(effects, castAt([new THREE.Vector3(3, 0, 2)], { ids: [7], girths: [2.3] }));
    wait(1);
    expect(new Set(pieces.filter(({ time }) => time > 0.1).map(({ style }) => style.size))).toEqual(new Set([plantedAt(7, new THREE.Vector3(), 2.3).length]));
  });

  it('throws nothing at an enemy it does not stop', async () => {
    const { powers, effects, pieces, wait } = await watch();
    const points = crowdOf(2);
    powers.toki(effects, castAt(points, { walks: [() => points[0]!.clone(), (seconds) => points[1]!.clone().add(new THREE.Vector3(seconds, 0, 0))] }));
    wait(0.2);
    expect(pieces).toHaveLength(1);
  });
});

describe('the time turned back by Toki', () => {
  const [FROM, TO] = [new THREE.Vector3(3, 0, 2), new THREE.Vector3(-1, 0, 2)];

  it('takes six wheels out of the clock, turns them and takes them back in 1.3 seconds', async () => {
    const { rewind } = await import('../src/scene/tricks.ts');
    const { effects, pieces, run, wait, last, drawsCircle } = await watch();
    rewind(effects, new THREE.Vector3(), [FROM], [TO]);
    wait(3);
    const out = pieces.slice(0, 6);
    expect(pieces).toHaveLength(12);
    for (const { shape, at, style } of out) {
      expect(shape).toBe('gear');
      expect(at.y).toBeGreaterThan(0.5);
      expect(Math.abs(style.sway!)).toBeGreaterThan(3);
      expect(pieces.slice(6).some((back) => back.style.from!.equals(at))).toBe(true);
    }
    expect(run.mock.calls.map(([look, path]) => [look, path[0]!.x, path.at(-1)!.x])).toEqual([['footprint', FROM.x, TO.x]]);
    expect(drawsCircle()).toBe(false);
    expect(last()).toBeLessThanOrEqual(1.5);
  });

  it('keeps the footprints on the road in a bend, and gives none to a glider', async () => {
    const { rewind } = await import('../src/scene/tricks.ts');
    const { effects, run } = await watch();
    const road = [[3, 2], [1.5, 2], [0, 2], [-0.75, 3.3], [-1.5, 4.6]].map(([x, z], order) => ({ at: new THREE.Vector3(x, 0, z), order }));
    const [start, end] = [road[0]!.at, road[4]!.at];
    const high = new THREE.Vector3(0, 1.15, 0);
    rewind(effects, new THREE.Vector3(), [start, start.clone().add(high)], [end, end.clone().add(high)], road);
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0]![1].map(({ x }) => x)).toEqual([3, 1.5, 0, -0.75, -1.5]);
  });
});

it('keeps the needle and the wheels with reduced motion, without any flight', async () => {
  calm = true;
  const { attacks, powers, effects, play } = await openStage();
  attacks.toki(effects, shotAt([new THREE.Vector3(3, 0.4, 2)]));
  powers.toki(effects, castAt(crowdOf(5)));
  (await import('../src/scene/tricks.ts')).rewind(effects, new THREE.Vector3(), [], []);
  play(0.3);
  const [needles, wheels] = ['clockhand', 'gear'].map((shape) => effects.pieces.object.children.find(({ name }) => name === shape) as THREE.InstancedMesh);
  expect([needles!.count, wheels!.count]).toEqual([1, 6]);
  for (const mesh of [needles!, wheels!]) for (const name of ['aPath', 'aSway']) expect([...mesh.geometry.getAttribute(name).array].every((value) => value === 0)).toBe(true);
});
