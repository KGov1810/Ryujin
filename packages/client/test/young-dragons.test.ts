import { breedOf, createBattle, dragonIds, enemies, forestEdge, isSummonable, roadCells, sameRank } from '@ryujin/sim';
import type { Battle, Enemy, EnemyKind, Fighter, Hex } from '@ryujin/sim';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { depthOf, Dives } from '../src/scene/diver.ts';
import { EnemyCrowd } from '../src/scene/enemies.ts';
import { Fireflies } from '../src/scene/fireflies.ts';
import { Foxfires } from '../src/scene/foxfires.ts';
import { tellCalm } from '../src/scene/motion.ts';
import { shelves } from '../src/ui/collection-texts.ts';
import { rehearseCrew } from '../src/live/extras.ts';

vi.mock('../src/scene/models.ts', () => ({ modelOf: () => null, readyModel: () => null }));

const FRAME = 1 / 30;
const road = roadCells(forestEdge);
const flat = (): number => 0;
const waiting = dragonIds.filter((id) => !isSummonable(id));
const placed = new THREE.Matrix4();
const { dive } = enemies.diver;

afterEach(() => tellCalm(false));

function sizeAt(instances: THREE.InstancedMesh, index: number): number {
  instances.getMatrixAt(index, placed);
  return new THREE.Vector3().setFromMatrixScale(placed).x;
}

function litBattle(cells: readonly Hex[]): Battle {
  const battle = createBattle(forestEdge, 1, sameRank(['kitsunebi'], 1));
  battle.wisps = cells.map((hex, i) => ({ id: i + 1, dragon: 'kitsunebi', hex, isStrewn: false, damage: 86, radius: 1800 }));
  return battle;
}

const hunterOf = (kind: EnemyKind, change: Partial<Enemy> = {}): Enemy => ({ id: 7, kind, progress: 3000, health: 50, maxHealth: 100, burnTicks: 0, burnDamage: 0, burnedBy: null, slowTicks: 0, slowPercent: 0, poisonTicks: 0, poisonDamage: 0, poisonStacks: 0, poisonedBy: null, rust: 0, bareTicks: 0, markTicks: 0, markPercent: 0, stunTicks: 0, swayed: 0, barred: 0, wall: 0, shell: 0, dropped: 0, heldBy: null, born: 0, route: 'path', ...change });

describe('the fires of Kitsunebi on the road', () => {
  it('light up once thrown, and go out with the battle', () => {
    const fires = new Foxfires();
    const [flames, lights] = [fires.object.children[1], fires.object.children[0]] as [THREE.InstancedMesh, THREE.InstancedMesh];
    const battle = litBattle(road.slice(0, 3));
    fires.update(battle, 10, flat);
    expect([flames.count, lights.count, sizeAt(flames, 0)]).toEqual([3, 3, 0]);
    fires.update(battle, 10.61, flat);
    expect(sizeAt(flames, 0)).toBeCloseTo(1);
    expect(sizeAt(flames, 2)).toBeLessThan(0.2);
    fires.update(battle, 11, flat);
    expect(sizeAt(flames, 0)).toBeCloseTo(1);
    battle.wisps.shift();
    fires.update(battle, 11.1, flat);
    expect([flames.count, sizeAt(flames, 0)]).toEqual([2, 1]);
    battle.wisps = [];
    fires.update(battle, 11.2, flat);
    expect([flames.count, lights.count]).toEqual([0, 0]);
  });

  it('stay side by side when they share a cell, and stay still with reduced motion', () => {
    const fires = new Foxfires();
    const flames = fires.object.children[1] as THREE.InstancedMesh;
    const battle = litBattle([road[4]!, road[4]!]);
    const placeOf = (index: number): THREE.Vector3 => {
      flames.getMatrixAt(index, placed);
      return new THREE.Vector3().setFromMatrixPosition(placed);
    };
    fires.update(battle, 0, flat);
    expect(placeOf(0).distanceTo(placeOf(1))).toBeGreaterThan(0.4);
    tellCalm(true);
    fires.update(battle, 5, flat);
    const before = placeOf(0);
    fires.update(battle, 5.4, flat);
    expect(placeOf(0).distanceTo(before)).toBe(0);
  });
});

describe('an enemy marked by Hotaru', () => {
  it('has fireflies around it until the mark ends', () => {
    const swarm = new Fireflies(3);
    const above = new THREE.Vector3(1, 2, 3);
    swarm.hold({ id: 1, markTicks: 0 }, above, 1, 0);
    expect(swarm.count()).toBe(0);
    swarm.hold({ id: 1, markTicks: 60 }, above, 1, 0);
    expect(sizeAt(swarm.object, 0)).toBeCloseTo(1);
    expect(swarm.count()).toBe(4);
    swarm.hold({ id: 1, markTicks: 5 }, above, 1, 0);
    expect(sizeAt(swarm.object, 0)).toBeCloseTo(0.5);
    for (let id = 0; id < 5; id++) swarm.hold({ id, markTicks: 60 }, above, 1, 0);
    expect(swarm.count()).toBe(12);
  });

  it('comes back above the water smoothly, then dives again', () => {
    const under = dive!.every - dive!.ticks / 2;
    const dives = new Dives();
    expect(depthOf({ kind: 'diver', born: 0 }, under)).toBe(1);
    expect(depthOf({ kind: 'diver', born: 0, markTicks: 60 }, under)).toBe(0);
    expect(dives.depthOf(hunterOf('diver'), under, FRAME)).toBe(1);
    const rising = Array.from({ length: 12 }, () => dives.depthOf(hunterOf('diver', { markTicks: 60 }), under, FRAME));
    expect(rising[0]).toBeGreaterThan(0.8);
    expect(rising.at(-1)).toBe(0);
    expect(rising.every((depth, i) => i === 0 || depth <= rising[i - 1]!)).toBe(true);
    const sinking = [6, 4, 2, 1].map((markTicks) => dives.depthOf(hunterOf('diver', { markTicks }), under, FRAME));
    expect(sinking[0]).toBe(0);
    expect(sinking.every((depth, i) => i === 0 || depth > sinking[i - 1]!)).toBe(true);
  });
});

it('gives a rusty colour to an enemy that Sabi has bitten', () => {
  const crowd = new EnemyCrowd();
  const colorOf = (rust: number): number[] => {
    const battle = createBattle(forestEdge, 1, {});
    battle.enemies = [hunterOf('soldier', { rust })];
    crowd.update(battle, 0, FRAME, 0, new THREE.PerspectiveCamera());
    const body = crowd.object.children.find((child): child is THREE.InstancedMesh => child instanceof THREE.InstancedMesh && child.count === 1 && child.instanceColor !== null)!;
    const color = new THREE.Color();
    body.getColorAt(0, color);
    return color.toArray();
  };
  expect(colorOf(0)).toEqual([1, 1, 1]);
  const [red, green, blue] = colorOf(10);
  expect(red! > green! && green! > blue!).toBe(true);
});

it('keeps the dragons still in training out of the collection and of the trial of Tenkaku', () => {
  expect(waiting.length).toBeGreaterThan(0);
  const shown = [...shelves.flatMap(({ ids }) => ids), ...Object.keys(rehearseCrew().crew.ranks).map((fighter) => breedOf(fighter as Fighter))];
  expect(shown.filter((id) => (waiting as string[]).includes(id!))).toEqual([]);
});
