import { biomeRules, buildableCells, createBattle, enemies, forestEdge, groundOf, hexDistance, hexKey, isDiving, isFlooded, parseTerrain, sameRank, step, TERRAIN_COLUMNS, TERRAIN_ROWS, TICKS_PER_SECOND, TIDE } from '@ryujin/sim';
import type { Battle, BattleEvent, DragonId, Enemy, EnemyKind, Hex, Level } from '@ryujin/sim';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bake } from '../src/scene/bake.ts';
import { biomes } from '../src/scene/biomes.ts';
import type { Weather } from '../src/scene/biomes.ts';
import { discard } from '../src/scene/decor.ts';
import { depthOf, diver } from '../src/scene/diver.ts';
import { Effects } from '../src/scene/effects.ts';
import { EnemyCrowd } from '../src/scene/enemies.ts';
import { createGround, PATH_LEVEL } from '../src/scene/ground.ts';
import { harpooner } from '../src/scene/harpooner.ts';
import { tellCalm } from '../src/scene/motion.ts';
import { wetnessOf } from '../src/scene/reef.ts';
import { createTerrain } from '../src/scene/terrain.ts';
import { hexToWorld, toWorld, worldToHex } from '../src/scene/units.ts';

vi.mock('../src/scene/models.ts', () => ({ modelOf: () => null, readyModel: () => null }));

const FRAME = 1 / 30;
const DAMP = 0.32;
const CRISP = 0.2;
const camera = new THREE.PerspectiveCamera();
const crowd = new EnemyCrowd();
const levels: Level[] = biomeRules.reef.terrains.map(({ rows }, i) => ({ ...forestEdge, id: `reef-${i}`, biome: 'reef', columns: TERRAIN_COLUMNS, rows: TERRAIN_ROWS, ...groundOf('reef', parseTerrain(rows), true) }));
const level = levels[4]!;
const shoals = new Set(level.shoals!.map(hexKey));
const dryCells = buildableCells(level).filter((hex) => !shoals.has(hexKey(hex)));
const around = (radius: number): [number, number][] => Array.from({ length: 12 }, (_, i) => [Math.sin((i / 6) * Math.PI) * radius, Math.cos((i / 6) * Math.PI) * radius]);

afterEach(() => tellCalm(false));

function battleOf(places: [DragonId, Hex][] = [], hunters: [EnemyKind, number][] = []): Battle {
  const battle = createBattle(level, 1, sameRank(places.map(([id]) => id), 1));
  battle.dragons = places.map(([id, hex]) => ({ id, hex, cooldown: 0, held: 0, dulled: 0, attacks: 0, fury: 0, focus: 0, since: 0, lead: 0, arrived: 0, felled: 0, molting: 0, trick: 0, beats: 0, rolling: 0 }));
  battle.enemies = hunters.map(([kind, progress], i): Enemy => ({ id: 1000 + i, kind, progress, health: 90000, maxHealth: 100000, burnTicks: 0, burnDamage: 0, burnedBy: null, slowTicks: 0, slowPercent: 0, poisonTicks: 0, poisonDamage: 0, poisonStacks: 0, poisonedBy: null, rust: 0, bareTicks: 0, markTicks: 0, markPercent: 0, spores: null, trail: [], stunTicks: 0, swayed: 0, barred: 0, wall: 0, shell: 0, dropped: 0, heldBy: null, born: 0, route: 'path' }));
  return battle;
}

type Drawn = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

function openReef(on = level) {
  const effects = new Effects();
  crowd.clear();
  const weather: Weather = biomes.reef.weather!({ level: on, effects, crowd, rise: () => 0 });
  const [tide, wakes, harpoons] = weather.object.children as [Drawn, THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>, Drawn];
  let time = 0;
  const show = (battle: Battle, alpha = 0, elapsed = FRAME): void => {
    time += elapsed;
    crowd.remember(battle);
    crowd.update(battle, alpha, elapsed, time, camera);
    weather.update(battle, alpha, elapsed, time);
  };
  const advance = (battle: Battle): BattleEvent[] => {
    const events = step(battle, []);
    for (const event of events) weather.play!(event, battle);
    return events;
  };
  const drawnOf = ({ geometry }: Drawn): number => geometry.drawRange.count;
  const isEmpty = (): boolean => drawnOf(tide) + wakes.count + drawnOf(harpoons) === 0;
  const uniform = <T,>(mesh: Drawn, name: string): T => mesh.material.uniforms[name]!.value as T;
  return { effects, weather, tide, wakes, harpoons, show, advance, drawnOf, isEmpty, uniform };
}

describe.each(levels)('the wet sand of $id', (reef) => {
  const wetness = wetnessOf(reef, createGround(reef, 0));
  const flooded = new Set(reef.shoals!.map(hexKey));

  it('tells the cells that the tide will flood from the safe ones, up to their borders', () => {
    for (const hex of buildableCells(reef)) {
      const { x, z } = hexToWorld(hex);
      for (const [dx, dz] of [[0, 0], ...around(0.35), ...around(0.6)] as const) {
        if (flooded.has(hexKey(hex))) expect(wetness(x + dx, z + dz)).toBeGreaterThan(DAMP);
        else expect(wetness(x + dx, z + dz)).toBeLessThan(CRISP);
      }
    }
  });

  it('is where the water spreads, and nowhere else', () => {
    const { tide } = openReef(reef);
    const [position, sea] = [tide.geometry.getAttribute('position'), tide.geometry.getAttribute('aSea')];
    const land = createGround(reef, 0);
    const covered = new Map<string, number>();
    for (let i = 0; i < position.count; i++) {
      const [x, z] = [position.getX(i), position.getZ(i)];
      if (sea.getX(i) <= 0.01 || !land.isInside(x, z)) continue;
      const key = hexKey(worldToHex(x, z));
      covered.set(key, (covered.get(key) ?? 0) + 1);
      expect(sea.getY(i)).toBeLessThanOrEqual(1);
    }
    expect(new Set(covered.keys())).toEqual(flooded);
    expect(Math.min(...covered.values())).toBeGreaterThan(25);
  });
});

describe('the tide', () => {
  const [shoal] = level.shoals!;
  const waterAt = (reef: ReturnType<typeof openReef>, tick: number, alpha = 0): number => {
    const battle = battleOf();
    battle.tick = tick;
    reef.show(battle, alpha);
    return reef.drawnOf(reef.tide) > 0 ? reef.uniform<number>(reef.tide, 'uTide') : 0;
  };

  it.each([false, true])('is full exactly while the rules stop the dragons (reduced motion: %s)', (calm) => {
    tellCalm(calm);
    const reef = openReef();
    for (let tick = 0; tick < TIDE.first + TIDE.every * 2; tick++) {
      for (const alpha of [0, 0.5, 1]) expect(waterAt(reef, tick, alpha) === 1).toBe(isFlooded(level, shoal!, tick));
    }
  });

  it.each([false, true])('comes in before it stops anyone, long enough to react (reduced motion: %s)', (calm) => {
    tellCalm(calm);
    const reef = openReef();
    for (const flood of [TIDE.first, TIDE.first + TIDE.every]) {
      let warning = 0;
      while (waterAt(reef, flood - warning - 1) > 0) warning += 1;
      expect(warning / TICKS_PER_SECOND).toBeGreaterThanOrEqual(0.5);
      expect(warning / TICKS_PER_SECOND).toBeLessThanOrEqual(3);
      expect(waterAt(reef, flood - Math.trunc(warning / 2))).toBeGreaterThan(0.4);
    }
  });

  it('withdraws after the flood and leaves the sand free until the next one', () => {
    const reef = openReef();
    const ebb = Array.from({ length: 60 }, (_, i) => waterAt(reef, TIDE.first + TIDE.ticks + i));
    expect(ebb[1]).toBeGreaterThan(0.8);
    expect(ebb).toEqual([...ebb].sort((a, b) => b - a));
    expect(ebb.at(-1)).toBe(0);
    expect(reef.isEmpty()).toBe(true);
  });

  it('ripples around the dragons it reaches, and around them only', () => {
    const reef = openReef();
    const besides = (): Set<string> => {
      const [position, beside] = [reef.tide.geometry.getAttribute('position'), reef.tide.geometry.getAttribute('aBeside')];
      const centers = new Set<string>();
      for (let i = 0; i < position.count; i++) if (Math.hypot(beside.getX(i), beside.getY(i)) < 1) centers.add(hexKey(worldToHex(position.getX(i) - beside.getX(i), position.getZ(i) - beside.getY(i))));
      return centers;
    };
    const battle = battleOf([['okibi', shoal!], ['shizuku', dryCells[0]!]]);
    battle.tick = TIDE.first + 10;
    reef.show(battle);
    expect(besides()).toEqual(new Set([hexKey(shoal!)]));
    battle.dragons.shift();
    reef.show(battle);
    expect(besides()).toEqual(new Set());
  });
});

describe('the diver', () => {
  const DIVE = enemies.diver.dive!;
  const isSettled = (tick: number): boolean => [-7, 7].every((shift) => tick + shift < 0 || isDiving({ kind: 'diver', born: 0 }, tick + shift) === isDiving({ kind: 'diver', born: 0 }, tick));

  function dive() {
    const reef = openReef();
    const bars = (crowd.object.children as THREE.InstancedMesh[]).find(({ renderOrder }) => renderOrder === 5)!;
    const battle = battleOf([], [['diver', 3000]]);
    const see = (tick: number) => {
      battle.tick = tick;
      reef.show(battle);
      return { helmet: crowd.originOf(1000)!, patches: reef.wakes.count, bars: bars.count };
    };
    return { reef, see };
  }

  it.each([false, true])('is under the road when nobody can touch him, and stands on it otherwise (reduced motion: %s)', (calm) => {
    tellCalm(calm);
    const { see } = dive();
    const standing = see(0).helmet.y;
    for (let tick = 0; tick < DIVE.every * 3; tick++) {
      const { helmet, patches, bars } = see(tick);
      if (!isSettled(tick)) continue;
      const isUnder = isDiving({ kind: 'diver', born: 0 }, tick);
      if (isUnder) expect(helmet.y).toBeLessThan(PATH_LEVEL + 0.15);
      else expect(helmet.y).toBeCloseTo(standing);
      expect([patches, bars]).toEqual(isUnder ? [1, 0] : [0, 1]);
    }
  });

  it('goes down and comes back up smoothly', () => {
    const depths = Array.from({ length: DIVE.every * 6 }, (_, i) => depthOf({ kind: 'diver', born: 0 }, i / 2));
    depths.slice(1).forEach((depth, i) => expect(Math.abs(depth - depths[i]!)).toBeLessThan(0.2));
    expect([Math.min(...depths), Math.max(...depths)]).toEqual([0, 1]);
  });

  it('leaves the walkers who cannot dive on the road', () => {
    for (let tick = 0; tick < DIVE.every * 2; tick++) expect(depthOf({ kind: 'soldier', born: 0 }, tick)).toBe(0);
  });

  it('keeps the water around his helmet', () => {
    const { reef, see } = dive();
    const { helmet } = see(DIVE.every - 20);
    const matrix = new THREE.Matrix4();
    reef.wakes.getMatrixAt(0, matrix);
    const { x, y, z } = new THREE.Vector3().setFromMatrixPosition(matrix);
    expect([x, z]).toEqual([expect.closeTo(helmet.x), expect.closeTo(helmet.z)]);
    expect(y).toBeGreaterThan(PATH_LEVEL);
  });
});

describe('the harpooner', () => {
  const places: [DragonId, Hex][] = [['okibi', dryCells[3]!], ['shizuku', dryCells[8]!], ['hibana', dryCells[14]!]];

  function hunt(calm = false, team = places) {
    tellCalm(calm);
    const reef = openReef();
    const battle = battleOf(team, [['harpooner', 2000]]);
    Object.assign(battle.enemies[0]!, { health: 1_000_000, maxHealth: 1_000_000 });
    battle.spawned = battle.spawns.length;
    const seen: { marked: string | null; isFlying: boolean }[] = [];
    for (;;) {
      reef.show(battle);
      const shown = reef.uniform<THREE.Vector4>(reef.harpoons, 'uShown');
      const mark = reef.uniform<THREE.Vector3>(reef.harpoons, 'uMark');
      seen.push({ marked: reef.drawnOf(reef.harpoons) > 0 && shown.w > 0 ? hexKey(worldToHex(mark.x, mark.z)) : null, isFlying: shown.x > 0 });
      const event = reef.advance(battle).find(({ type }) => type === 'harpoon');
      if (event?.type === 'harpoon') return { ...reef, battle, seen, event };
    }
  }

  it.each([false, true])('shows which dragon he aims at, before he throws and in time to react (reduced motion: %s)', (calm) => {
    const { seen, event } = hunt(calm);
    const warned = seen.filter(({ marked }) => marked !== null);
    expect(warned.length / TICKS_PER_SECOND).toBeGreaterThanOrEqual(0.5);
    expect(warned.length / TICKS_PER_SECOND).toBeLessThanOrEqual(3);
    expect(seen.slice(-warned.length)).toEqual(warned);
    expect(warned.at(-1)!.marked).toBe(hexKey(event.hex));
    expect(warned.some(({ isFlying }) => isFlying)).toBe(!calm);
  });

  it('aims past the dragons that Mamori protects', () => {
    const { event: thrown } = hunt();
    const [far, near, hunter] = [dryCells[14]!, thrown.hex, toWorld(thrown.from)];
    const awayFromHunter = (hex: Hex): number => hexToWorld(hex).distanceTo(hunter);
    const beside = dryCells.filter((hex) => hexDistance(hex, near) === 1).toSorted((a, b) => awayFromHunter(b) - awayFromHunter(a))[0]!;
    const { seen, event } = hunt(false, [['okibi', near], ['mamori', beside], ['hibana', far]]);
    expect(event.dragon).not.toBe('okibi');
    expect(seen.at(-1)!.marked).toBe(hexKey(event.hex));
    expect(seen.map(({ marked }) => marked)).not.toContain(hexKey(near));
  });

  it('aims at nobody while every dragon is protected', () => {
    const { show, isEmpty } = openReef();
    const battle = battleOf(places, [['harpooner', 2000]]);
    battle.shelter = 1;
    for (; battle.tick < 100; battle.tick++) {
      show(battle);
      expect(isEmpty()).toBe(true);
    }
  });

  it('strikes the cell of the dragon, then drags it to the hunter and leaves nothing', () => {
    const { show, battle, uniform, harpoons, drawnOf, event } = hunt();
    const place = hexToWorld(event.hex);
    const away = (): number => uniform<THREE.Vector3>(harpoons, 'uTip').clone().setY(0).distanceTo(place);
    show(battle);
    expect(away()).toBeLessThan(0.1);
    expect(uniform<THREE.Vector4>(harpoons, 'uShown').z).toBeGreaterThan(1);
    const distances: number[] = [];
    for (let i = 0; i < 60 && drawnOf(harpoons) > 0; i++) {
      distances.push(away());
      show(battle);
    }
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
    expect(distances.at(-1)!).toBeGreaterThan(crowd.originOf(1000)!.clone().setY(0).distanceTo(place) * 0.6);
    expect(drawnOf(harpoons)).toBe(0);
  });

  it('splashes where the dragon stood', () => {
    const { effects, weather, battle, event } = hunt();
    const emit = vi.spyOn(effects.sparks, 'emit');
    weather.play!(event, battle);
    const place = hexToWorld(event.hex);
    const drops = emit.mock.calls.filter(([{ look }]) => look === 'drop');
    expect(drops.length).toBeGreaterThan(10);
    for (const [{ at }] of drops) expect(Math.hypot(at.x - place.x, at.z - place.z)).toBeLessThan(0.5);
  });

  it('holds a still harpoon in the empty place when animations are reduced', () => {
    const { show, battle, uniform, harpoons, drawnOf, event } = hunt(true);
    const tips: number[][] = [];
    show(battle);
    for (let i = 0; i < 90 && drawnOf(harpoons) > 0; i++) {
      tips.push(uniform<THREE.Vector3>(harpoons, 'uTip').toArray());
      show(battle);
    }
    expect(tips.length * FRAME).toBeGreaterThan(0.8);
    expect(new Set(tips.map((tip) => tip.map((value) => value.toFixed(3)).join())).size).toBe(1);
    expect(hexKey(worldToHex(tips[0]![0]!, tips[0]![2]!))).toBe(hexKey(event.hex));
    expect(drawnOf(harpoons)).toBe(0);
  });

  it('aims at nobody on an empty field', () => {
    const { show, isEmpty } = openReef();
    const battle = battleOf([], [['harpooner', 2000]]);
    for (; battle.tick < 100; battle.tick++) {
      show(battle);
      expect(isEmpty()).toBe(true);
    }
  });
});

it('leaves nothing behind when the battle restarts', () => {
  const { weather, show, isEmpty } = openReef();
  const battle = battleOf([['okibi', level.shoals![0]!]], [['harpooner', 2000], ['diver', 3000]]);
  battle.tick = TIDE.first + 5;
  battle.enemies[1]!.born = battle.tick - 100;
  show(battle);
  weather.play!({ type: 'harpoon', dragon: 'okibi', from: { x: 0, z: 0 }, hex: level.shoals![0]! }, battle);
  show(battle);
  expect(isEmpty()).toBe(false);
  weather.clear!();
  expect(isEmpty()).toBe(true);
  show(battleOf());
  expect(isEmpty()).toBe(true);
});

it('freezes the ripples when animations are reduced', () => {
  const { tide, wakes, show, uniform } = openReef();
  const battle = battleOf([], [['diver', 3000]]);
  battle.tick = TIDE.first + 5;
  const times = (): number[] => [uniform(tide, 'uTime'), uniform(wakes, 'uTime')];
  show(battle);
  expect(Math.min(...times())).toBeGreaterThan(0);
  tellCalm(true);
  show(battle);
  show(battle);
  expect(times()).toEqual([0, 0]);
});

it('draws the whole tide, the wakes and the harpoon within the budget of a phone in low power mode', () => {
  for (const reef of levels) {
    const { weather } = openReef(reef);
    const meshes: THREE.Mesh[] = [];
    weather.object.traverse((node) => node instanceof THREE.Mesh && meshes.push(node));
    const triangles = meshes.reduce((sum, { geometry, ...mesh }) => sum + ((geometry.index?.count ?? geometry.getAttribute('position').count) / 3) * ((mesh as THREE.InstancedMesh).instanceMatrix?.count ?? 1), 0);
    expect(meshes.length).toBeLessThanOrEqual(4);
    expect(triangles).toBeLessThanOrEqual(6000);
  }
});

it('prepares every material before the battle, so that nothing is compiled during it', () => {
  const { weather, show } = openReef();
  const looks = (): unknown[] => {
    const found: unknown[] = [];
    weather.object.traverse((node) => node instanceof THREE.Mesh && found.push(node.material, node.geometry, node.visible));
    return found;
  };
  const before = looks();
  const battle = battleOf([['okibi', level.shoals![0]!]], [['harpooner', 2000], ['diver', 3000]]);
  battle.tick = TIDE.first;
  weather.play!({ type: 'harpoon', dragon: 'okibi', from: { x: 0, z: 0 }, hex: level.shoals![0]! }, battle);
  show(battle);
  expect(looks()).toEqual(before);
  expect(before.filter((value) => value === false)).toEqual([]);
});

it.each([['diver', diver, 1400, 1.1, 1.6], ['harpooner', harpooner, 3500, 2.6, 3.2]] as const)('models the %s at the size of the other hunters, in one light mesh', (_, build, most, low, high) => {
  const { lit, glow } = bake(build());
  lit.computeBoundingBox();
  expect(glow).toBeNull();
  expect(lit.getAttribute('position').count / 3).toBeLessThanOrEqual(most);
  expect(lit.boundingBox!.max.y).toBeGreaterThan(low);
  expect(lit.boundingBox!.max.y).toBeLessThan(high);
});

it('moves less in the lagoon than the petals of the forest', () => {
  const trianglesOf = (object: THREE.Object3D): number => {
    const { index, instanceCount } = (object as THREE.Mesh<THREE.InstancedBufferGeometry>).geometry;
    return (index!.count / 3) * instanceCount;
  };
  const { object } = createTerrain(forestEdge, biomes.forest);
  const petals = object.children.find((child) => (child as THREE.Mesh).geometry instanceof THREE.InstancedBufferGeometry && !(child instanceof THREE.InstancedMesh))!;
  for (const reef of levels) expect(trianglesOf(biomes.reef.soil!.stir(reef))).toBeLessThan(trianglesOf(petals));
  discard(object);
});

it('carves whole props whose faces look the way their light falls', async () => {
  const { carved } = await import('../src/scene/props.ts');
  const { reefProps } = await import('../src/scene/reef-props.ts');
  for (const [name, carving] of Object.entries(reefProps)) {
    const geometry = carved(carving);
    const [position, normal, index] = [geometry.getAttribute('position'), geometry.getAttribute('normal'), geometry.index!];
    expect(Math.max(...index.array), name).toBeLessThan(position.count);
    let [agree, area] = [0, 0];
    for (let i = 0; i < index.count; i += 3) {
      const corners = [0, 1, 2].map((k) => index.getX(i + k));
      const [a, b, c] = corners.map((corner) => new THREE.Vector3().fromBufferAttribute(position, corner)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
      const face = b.sub(a).cross(c.sub(a));
      const light = corners.reduce((sum, corner) => sum.add(new THREE.Vector3().fromBufferAttribute(normal, corner)), new THREE.Vector3());
      area += face.length();
      if (face.dot(light) > 0) agree += face.length();
    }
    expect(agree / area, name).toBeGreaterThan(0.95);
    expect(geometry.boundingSphere!.radius, name).toBeLessThan(1.7);
  }
});
