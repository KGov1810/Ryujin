import { buildableCells, CELL_LENGTH, createBattle, enemies, enemyPosition, forestEdge, groundOf as rulesOf, hexDistance, hexKey, isMuddy, marsh, parseTerrain, routeLength, sameHex, step, TERRAIN_COLUMNS, TERRAIN_ROWS, TICKS_PER_SECOND } from '@ryujin/sim';
import type { Battle, Command, Level, Wave } from '@ryujin/sim';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { biomes } from '../src/scene/biomes.ts';
import { discard } from '../src/scene/decor.ts';
import { Effects } from '../src/scene/effects.ts';
import { EnemyCrowd } from '../src/scene/enemies.ts';
import { createGround, PATH_LEVEL } from '../src/scene/ground.ts';
import { wetnessOf } from '../src/scene/marsh.ts';
import { tellCalm } from '../src/scene/motion.ts';
import { createTerrain } from '../src/scene/terrain.ts';
import { hexToWorld, toWorld, worldToHex } from '../src/scene/units.ts';

vi.mock('../src/scene/models.ts', () => ({ modelOf: () => null, readyModel: () => null }));

afterEach(() => tellCalm(false));

const BLUR = 0.2;
const levels: Level[] = marsh.map(({ rows }, i) => ({ ...forestEdge, id: `marsh-${i}`, biome: 'marsh', columns: TERRAIN_COLUMNS, rows: TERRAIN_ROWS, ...rulesOf('marsh', parseTerrain(rows), true) }));
const around = (radius: number): [number, number][] => Array.from({ length: 12 }, (_, i) => [Math.sin((i / 6) * Math.PI) * radius, Math.cos((i / 6) * Math.PI) * radius]);
const groundOf = (level: Level): THREE.Mesh<THREE.BufferGeometry, THREE.Material> => createTerrain(level, biomes[level.biome]).object.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;

function stirred(level: Level): { place: THREE.BufferAttribute; seed: THREE.BufferAttribute } {
  const { geometry } = biomes.marsh.soil!.stir(level) as THREE.Mesh;
  return { place: geometry.getAttribute('place') as THREE.BufferAttribute, seed: geometry.getAttribute('seed') as THREE.BufferAttribute };
}

describe.each(levels)('the mud of $id', (level) => {
  const land = createGround(level, 0);
  const wetness = wetnessOf(level, land);

  it('covers the road exactly where the walkers slow down', () => {
    for (const route of ['path', 'detour'] as const) {
      for (let progress = 0; progress <= routeLength(level, route); progress += CELL_LENGTH / 20) {
        const cells = progress / CELL_LENGTH + 0.5;
        if (Math.abs(cells - Math.round(cells)) < BLUR) continue;
        const { x, z } = toWorld(enemyPosition(level, progress, route));
        if (isMuddy(level, progress, route)) expect(wetness(x, z)).toBeGreaterThan(0.6);
        else expect(wetness(x, z)).toBeLessThan(0.4);
      }
    }
  });

  it('leaves dry every cell where a dragon can stand', () => {
    for (const hex of buildableCells(level)) {
      const { x, z } = hexToWorld(hex);
      for (const [dx, dz] of [[0, 0], ...around(0.35), ...around(0.6)] as const) expect(wetness(x + dx, z + dz)).toBeLessThan(0.4);
    }
  });

  it('draws deep water on every cell where the rules put water', () => {
    expect(level.water!.length).toBeGreaterThan(buildableCells(level).length);
    for (const hex of level.water!) {
      const { x, z } = hexToWorld(hex);
      expect(wetness(x, z)).toBe(1);
      for (const [dx, dz] of around(0.35)) expect(wetness(x + dx, z + dz)).toBeGreaterThan(0.85);
    }
  });

  it('draws one clear shore, close to the edge of the cell, between a free cell and the water beside it', () => {
    let shores = 0;
    for (const island of buildableCells(level)) {
      for (const hex of level.water!.filter((other) => hexDistance(other, island) === 1)) {
        const [from, to] = [hexToWorld(island), hexToWorld(hex)];
        const depths = Array.from({ length: 21 }, (_, i) => new THREE.Vector3().lerpVectors(from, to, i / 20)).map(({ x, z }) => wetness(x, z));
        const crossings = depths.flatMap((depth, i) => (i > 0 && depths[i - 1]! <= 0.5 && depth > 0.5 ? [i / 20] : []));
        expect(crossings).toHaveLength(1);
        expect(Math.abs(crossings[0]! - 0.5)).toBeLessThan(0.12);
        shores += 1;
      }
    }
    expect(shores).toBeGreaterThan(0);
  });

  it('stands the trees on a bank of mud that cannot be taken for a free cell', () => {
    const trees = level.obstacles.filter((_, i) => i % 3 > 0);
    const driest = Math.max(...buildableCells(level).map((hex) => wetness(hexToWorld(hex).x, hexToWorld(hex).z)));
    for (const hex of trees) {
      const { x, z } = hexToWorld(hex);
      expect(wetness(x, z)).toBeLessThan(0.5);
      expect(wetness(x, z)).toBeGreaterThan(driest + 0.3);
    }
  });

  it('plants reeds along the shores, behind the free cells and never on them nor on the road', () => {
    const reeds = biomes.marsh.soil!.dress!(level, land).filter(({ geometry }) => geometry !== biomes.marsh.soil!.pond());
    expect(reeds.length).toBeGreaterThan(5);
    const free = buildableCells(level).map((hex) => hexToWorld(hex));
    for (const { x, z } of reeds) {
      const nearest = free.reduce((least, at) => (Math.hypot(at.x - x, at.z - z) < Math.hypot(least.x - x, least.z - z) ? at : least));
      expect(Math.hypot(nearest.x - x, nearest.z - z)).toBeGreaterThan(0.8);
      expect(Math.abs(wetness(x, z) - 0.5)).toBeLessThan(0.3);
      expect(land.pathDistance(x, z)).toBeGreaterThan(0.9);
    }
  });

  it('floods some obstacles and draws water lilies there, and elsewhere only on the water', () => {
    const { object } = createTerrain(level, biomes.marsh);
    const lilies = new Set<string>();
    object.traverse((node) => {
      if (!(node instanceof THREE.InstancedMesh) || node.geometry !== biomes.marsh.soil!.pond()) return;
      const matrix = new THREE.Matrix4();
      for (let i = 0; i < node.count; i++) {
        node.getMatrixAt(i, matrix);
        const { x, z } = new THREE.Vector3().setFromMatrixPosition(matrix);
        if (land.isInside(x, z)) lilies.add(hexKey(worldToHex(x, z)));
      }
    });
    const flooded = level.obstacles.filter((hex) => wetness(hexToWorld(hex).x, hexToWorld(hex).z) === 1);
    expect(flooded.length).toBeGreaterThan(1);
    expect(flooded.length).toBeLessThan(level.obstacles.length / 2);
    for (const hex of flooded) expect(lilies).toContain(hexKey(hex));
    const watery = new Set([...flooded, ...level.water!].map(hexKey));
    expect([...lilies].filter((key) => !watery.has(key))).toEqual([]);
    expect(lilies.size).toBeGreaterThan(flooded.length);
    for (const hex of flooded) for (const [dx, dz] of around(0.25)) expect(wetness(hexToWorld(hex).x + dx, hexToWorld(hex).z + dz)).toBe(1);
    discard(object);
  });

  it('lets bubbles out of the mud and nowhere else', () => {
    const { place, seed } = stirred(level);
    const muddy = new Set(level.mud!.map(hexKey));
    const bubbling = new Set<string>();
    for (let i = 0; i < place.count; i++) {
      if (seed.getW(i) === 0) continue;
      const [x, y, z] = [place.getX(i), place.getY(i), place.getZ(i)];
      expect(y).toBeGreaterThan(PATH_LEVEL);
      expect(y).toBeLessThan(PATH_LEVEL + 0.05);
      expect(land.pathDistance(x, z)).toBeLessThan(0.5);
      bubbling.add(hexKey(worldToHex(x, z)));
    }
    expect(bubbling).toEqual(muddy);
  });
});

it('keeps dry the road of a level without mud', () => {
  const level = { ...levels[0]!, mud: [] };
  const wetness = wetnessOf(level, createGround(level, 0));
  for (const hex of level.path) expect(wetness(hexToWorld(hex).x, hexToWorld(hex).z)).toBe(0);
  const { seed } = stirred(level);
  expect(Array.from({ length: seed.count }, (_, i) => seed.getW(i))).not.toContain(1);
});

it('gives the marsh a ground of its own and leaves the ground of the forest alone', () => {
  const level = levels[0]!;
  const marksOf = ({ material }: ReturnType<typeof groundOf>): { code: string; marks: Uint8Array } => {
    const shader = { ...THREE.ShaderLib.lambert, uniforms: {} as Record<string, THREE.IUniform> };
    material.onBeforeCompile(shader as never, null as never);
    return { code: shader.fragmentShader, marks: (shader.uniforms['uMarks']!.value as THREE.DataTexture).image.data as Uint8Array };
  };
  const [wet, muddyForest, forest] = [level, { ...level, biome: 'forest' as const }, { ...level, biome: 'forest' as const, mud: [] }].map(groundOf);
  expect([wet, forest].map((ground) => ground!.material.customProgramCacheKey())).toEqual(['ground-marsh', 'ground']);
  expect(marksOf(wet!).code).toContain('float mud');
  expect(marksOf(forest!).code).not.toContain('float mud');
  expect(marksOf(muddyForest!)).toEqual(marksOf(forest!));
  for (const ground of [wet, muddyForest, forest]) discard(ground!.parent!);
});

it('moves less in the marsh than the petals of the forest', () => {
  const trianglesOf = (object: THREE.Object3D): number => {
    const { index, instanceCount } = (object as THREE.Mesh<THREE.InstancedBufferGeometry>).geometry;
    return (index!.count / 3) * instanceCount;
  };
  const { object } = createTerrain(forestEdge, biomes.forest);
  const petals = object.children.find((child) => (child as THREE.Mesh).geometry instanceof THREE.InstancedBufferGeometry && !(child instanceof THREE.InstancedMesh))!;
  for (const level of levels) expect(trianglesOf(biomes.marsh.soil!.stir(level))).toBeLessThan(trianglesOf(petals));
  discard(object);
});

it('keeps violet for the vial', () => {
  const { plants, shrubs, rocks, tufts, soil } = biomes.marsh;
  for (const geometry of [...[plants, shrubs, rocks, tufts].flatMap((kind) => kind().map((plant) => plant.geometry)), soil!.pond()]) {
    const color = geometry.getAttribute('color');
    for (let i = 0; i < color.count; i++) expect(Math.min(color.getX(i), color.getZ(i)) - color.getY(i)).toBeLessThan(0.02);
  }
});

it('keeps the road far lighter than the ground around it', () => {
  const lightOf = (value: string): number => new THREE.Color(value).toArray().reduce((sum, part, i) => sum + part * [0.2126, 0.7152, 0.0722][i]!, 0);
  const { ground, wild, rock, path } = biomes.marsh;
  for (const other of [...ground, wild, rock]) expect(lightOf(other)).toBeLessThan(lightOf(path) * 0.5);
});

const ambushed: Wave[] = [
  { delay: 160, groups: [{ enemy: 'soldier', count: 3, every: 30 }, { enemy: 'swarm', count: 3, every: 12, ambush: true }] },
  { delay: 400, groups: [{ enemy: 'soldier', count: 4, every: 20 }] },
];
const camera = new THREE.PerspectiveCamera();
const isAmbusher = (battle: Battle, id: number): boolean => battle.spawns[id - 1]!.progress > 0;

function openSurge(waves = ambushed, level = levels[0]!) {
  const effects = new Effects();
  const crowd = new EnemyCrowd();
  const several = vi.spyOn(effects, 'several');
  const battle = createBattle({ ...level, waves }, 1);
  const weather = biomes.marsh.weather!({ level: battle.level, effects, crowd, rise: () => 0 });
  const [whirl, crowns] = weather.object.children as [THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>, THREE.InstancedMesh];
  const stateOf = (name: 'uPower' | 'uTurn'): number => whirl.material.uniforms[name]!.value as number;
  const show = (played: Battle, elapsed = 1 / TICKS_PER_SECOND): void => weather.update(played, 1, elapsed, played.tick / TICKS_PER_SECOND);
  const advance = (played = battle, commands: Command[] = []): void => {
    crowd.remember(played);
    crowd.follow(played, step(played, commands));
    crowd.update(played, 1, 1 / TICKS_PER_SECOND, 1, camera);
    show(played);
  };
  const reach = (tick: number, played = battle): void => {
    while (played.tick < tick) advance(played);
  };
  const matrix = new THREE.Matrix4();
  const placesOf = (mesh: THREE.InstancedMesh): THREE.Vector3[] => Array.from({ length: mesh.count }, (_, i) => (mesh.getMatrixAt(i, matrix), new THREE.Vector3().setFromMatrixPosition(matrix)));
  const bodies = (kind: keyof typeof enemies): THREE.Vector3[] => placesOf(crowd.object.children[Object.keys(enemies).indexOf(kind)] as THREE.InstancedMesh);
  const [first, last] = [0, -1].map((at) => battle.spawns.filter(({ progress }) => progress > 0).at(at)?.tick ?? Infinity);
  return { battle, weather, whirl, crowns, several, stateOf, show, advance, reach, placesOf, bodies, first: first!, last: last! };
}

describe('the whirlpool', () => {
  it.each(levels)('turns on the cell of $id from which the rules let enemies out, and hugs its ground', (level) => {
    const { whirl } = openSurge(ambushed, level);
    const at = hexToWorld(level.spring!);
    const land = createGround(level, 0);
    expect(level.path.some((hex) => sameHex(hex, level.spring!))).toBe(true);
    expect([whirl.visible, whirl.position.x, whirl.position.z]).toEqual([true, at.x, at.z]);
    const [position, bubble] = [whirl.geometry.getAttribute('position'), whirl.geometry.getAttribute('aBubble')];
    const water = Array.from({ length: position.count }, (_, i) => i).filter((i) => bubble.getX(i) <= 0).map((i) => new THREE.Vector3().fromBufferAttribute(position, i));
    const depths = water.map(({ x, y, z }) => y - land.height(at.x + x, at.z + z));
    expect(Math.max(...water.map(({ x, z }) => Math.hypot(x, z)))).toBeLessThan(1);
    expect(Math.min(...depths)).toBeGreaterThan(0);
    expect(Math.max(...depths)).toBeLessThan(0.1);
  });

  it('wakes up in the last seconds before an ambush, and falls asleep after it', () => {
    const { stateOf, reach, first, last } = openSurge();
    reach(first - 5 * TICKS_PER_SECOND);
    expect(stateOf('uPower')).toBe(0);
    reach(first - 2 * TICKS_PER_SECOND);
    expect(stateOf('uPower')).toBeGreaterThan(0.4);
    reach(first - 0.5 * TICKS_PER_SECOND);
    expect(stateOf('uPower')).toBe(1);
    reach(last - 1);
    expect(stateOf('uPower')).toBe(1);
    reach(last + 2 * TICKS_PER_SECOND);
    expect(stateOf('uPower')).toBe(0);
  });

  it('stays asleep during the waves that all come through the gate', () => {
    const { battle, crowns, several, stateOf, advance } = openSurge(ambushed.slice(1));
    while (battle.spawned < battle.spawns.length) {
      advance();
      expect([stateOf('uPower'), crowns.count]).toEqual([0, 0]);
    }
    expect(several).not.toHaveBeenCalled();
  });

  it('wakes up at once when the player calls the ambush early', () => {
    const { battle, stateOf, advance, reach } = openSurge();
    reach(10);
    advance(battle, [{ type: 'call' }]);
    for (let i = 0; i < TICKS_PER_SECOND / 2; i++) advance();
    expect(stateOf('uPower')).toBe(1);
  });

  it('splashes once for each enemy that comes out, on the spot, and never for the others', () => {
    const { battle, crowns, several, advance, placesOf } = openSurge();
    const spring = hexToWorld(battle.level.spring!, PATH_LEVEL);
    let highest = 0;
    while (battle.spawned < battle.spawns.length) {
      advance();
      highest = Math.max(highest, crowns.count);
      for (const at of placesOf(crowns)) expect(at.distanceTo(spring)).toBeLessThan(0.3);
      expect(several).toHaveBeenCalledTimes(Array.from({ length: battle.spawned }, (_, i) => i + 1).filter((id) => isAmbusher(battle, id)).length);
    }
    expect(highest).toBeGreaterThan(0);
    expect(several).toHaveBeenCalledTimes(3);
    for (let i = 0; i < TICKS_PER_SECOND; i++) advance();
    expect(crowns.count).toBe(0);
  });

  it('lifts the bodies out of the mud, while the others walk in through the gate', () => {
    const { battle, first, reach, advance, bodies } = openSurge();
    reach(first - 1);
    while (bodies('swarm').length === 0) advance();
    const [spring, heights] = [hexToWorld(battle.level.spring!), [bodies('swarm')[0]!.y]];
    expect(Math.hypot(bodies('swarm')[0]!.x - spring.x, bodies('swarm')[0]!.z - spring.z)).toBeLessThan(0.4);
    for (let i = 0; i < TICKS_PER_SECOND / 2; i++) {
      advance();
      heights.push(bodies('swarm')[0]!.y);
    }
    expect(heights[0]).toBeLessThan(PATH_LEVEL - 0.5);
    expect(Math.max(...heights)).toBeGreaterThan(PATH_LEVEL + 0.1);
    expect(heights.at(-1)).toBeCloseTo(PATH_LEVEL);
    for (const { y } of bodies('soldier')) expect(y).toBeCloseTo(PATH_LEVEL);
  });

  it('stands still while the game is paused', () => {
    const { battle, crowns, stateOf, show, reach, first } = openSurge();
    reach(first + 2);
    const before = [stateOf('uPower'), stateOf('uTurn'), crowns.geometry.getAttribute('aCrown').getX(0)];
    for (let i = 0; i < 20; i++) show(battle, 0);
    expect([stateOf('uPower'), stateOf('uTurn'), crowns.geometry.getAttribute('aCrown').getX(0)]).toEqual(before);
  });

  it('leaves nothing behind when the battle restarts, and splashes again in the next one', () => {
    const { battle, weather, crowns, several, stateOf, show, reach, first } = openSurge();
    reach(first + 2);
    expect([stateOf('uPower'), crowns.count]).toEqual([1, 1]);
    weather.clear!();
    expect([stateOf('uPower'), crowns.count]).toEqual([0, 0]);
    several.mockClear();
    const next = createBattle(battle.level, 1);
    show(next);
    expect([stateOf('uPower'), crowns.count]).toEqual([0, 0]);
    reach(first + 2, next);
    expect(several).toHaveBeenCalledOnce();
  });

  it('warns with a still picture when animations are reduced', () => {
    tellCalm(true);
    const { crowns, several, stateOf, reach, bodies, first } = openSurge();
    reach(first - 5 * TICKS_PER_SECOND);
    expect([stateOf('uPower'), stateOf('uTurn')]).toEqual([0, 0]);
    reach(first - 1);
    expect([stateOf('uPower'), stateOf('uTurn')]).toEqual([1, 0]);
    reach(first + 2);
    expect([crowns.count, several.mock.calls.length]).toEqual([0, 0]);
    expect(bodies('swarm')).toHaveLength(1);
    expect(bodies('swarm')[0]!.y).toBeCloseTo(PATH_LEVEL);
  });

  it('is ready before the battle and stays cheap', () => {
    const { weather, whirl, crowns, reach, last } = openSurge();
    const materials = [whirl.material, crowns.material];
    reach(last + 5);
    expect(weather.object.children).toEqual([whirl, crowns]);
    expect([whirl.material, crowns.material]).toEqual(materials);
    const triangles = (whirl.geometry.index!.count + crowns.geometry.index!.count * crowns.instanceMatrix.count) / 3;
    expect(weather.object.children.length).toBeLessThanOrEqual(4);
    expect(triangles).toBeLessThan(6000);
  });

  it('is absent from a level without a spring', () => {
    const { spring, ...level } = levels[0]!;
    expect(spring).toBeDefined();
    expect(biomes.marsh.weather!({ level, effects: new Effects(), crowd: new EnemyCrowd(), rise: () => 0 }).object.children).toEqual([]);
  });
});
