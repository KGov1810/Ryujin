import { buildableCells, createBattle, enemies, forestEdge, fromOffset, groundOf, hexKey, isStruck, LIGHTNING, parseTerrain, sameRank, step, storm as terrains, TERRAIN_COLUMNS, TERRAIN_ROWS, TICKS_PER_SECOND } from '@ryujin/sim';
import type { Battle, BattleEvent, DragonId, Hex, Level } from '@ryujin/sim';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { balloon } from '../src/scene/balloon.ts';
import { cloudSea, skyOf } from '../src/scene/clouds.ts';
import { BLADE, commodore, PROPELLERS } from '../src/scene/commodore.ts';
import { createGround } from '../src/scene/ground.ts';
import { hexToWorld, worldToHex } from '../src/scene/units.ts';
import { openStage } from './casts.ts';

vi.mock('../src/scene/models.ts', () => ({ modelOf: () => null, readyModel: () => null }));

const FRAME = 1 / 30;
const CYCLE = 4 * LIGHTNING.every;
const camera = new THREE.PerspectiveCamera();
const levels: Level[] = terrains.map(({ rows }, i) => ({ ...forestEdge, id: `storm-${i}`, biome: 'storm', columns: TERRAIN_COLUMNS, rows: TERRAIN_ROWS, ...groundOf('storm', parseTerrain(rows), true) }));
const level = levels[4]!;
const around = (radius: number): [number, number][] => Array.from({ length: 12 }, (_, i) => [Math.sin((i / 6) * Math.PI) * radius, Math.cos((i / 6) * Math.PI) * radius]);
let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

const trianglesOf = ({ index, attributes }: THREE.BufferGeometry): number => (index ? index.count : attributes['position']!.count) / 3;

function placed(id: DragonId, hex: Hex): Battle['dragons'][number] {
  return { id, hex, cooldown: 0, held: 0, dulled: 0, attacks: 0, fury: 0, focus: 0, since: 0, lead: 0, arrived: 0, felled: 0, molting: 0, trick: 0, beats: 0, rolling: 0 };
}

async function openWeather(over: Level = level) {
  const { effects, trace } = await openStage();
  const { EnemyCrowd } = await import('../src/scene/enemies.ts');
  const { storm } = await import('../src/scene/storm.ts');
  const crowd = new EnemyCrowd();
  const weather = storm.weather!({ level: over, effects, crowd, rise: () => 0 });
  const meshes: THREE.Mesh<THREE.BufferGeometry, THREE.Material>[] = [];
  weather.object.traverse((node) => node instanceof THREE.Mesh && meshes.push(node as never));
  const sparks = meshes.find(({ geometry }) => geometry.hasAttribute('charge')) as THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  const canopies = meshes.at(-1) as THREE.InstancedMesh;
  const battle = createBattle(over, 1, sameRank(['okibi'], 1));
  const rodsAt = (tick: number, alpha = 0) => {
    battle.tick = tick;
    weather.update(battle, alpha, FRAME, tick * 0.05);
    const [place, charge] = [sparks.geometry.getAttribute('place'), sparks.geometry.getAttribute('charge')];
    return Array.from({ length: sparks.geometry.instanceCount }, (_, i) => ({ hex: hexKey(worldToHex(place.getX(i), place.getZ(i))), age: charge.getX(i), left: charge.getY(i), warning: charge.getZ(i), isManned: charge.getW(i) === 1 }));
  };
  return { battle, canopies, crowd, effects, meshes, rodsAt, sparks, trace, weather };
}

describe.each(levels)('the plateau of $id', (terrain) => {
  const land = createGround(terrain, 0);
  const sky = skyOf(terrain, land);
  const cells = Array.from({ length: terrain.rows * terrain.columns }, (_, i) => hexToWorld(fromOffset(i % terrain.columns, Math.trunc(i / terrain.columns))));

  it('carries every cell, the road that comes from the clouds and the sanctuary', () => {
    for (const { x, z } of cells) for (const [dx, dz] of [[0, 0], ...around(0.85)] as const) expect(sky(x + dx, z + dz)).toBeLessThan(0.5);
    const start = hexToWorld(terrain.path[0]!);
    for (let z = -12; z < 0; z += 0.5) for (let x = start.x - 3; x < start.x + 3; x += 0.25) if (land.pathDistance(x, z) < 0.7) expect(sky(x, z)).toBeLessThan(0.5);
    const { x, z } = hexToWorld(terrain.path.at(-1)!);
    for (const [dx, dz] of around(1.6)) expect(sky(x + dx, z + 0.5 + dz)).toBeLessThan(0.5);
  });

  it('is covered with grass where a dragon can stand', () => {
    for (const hex of buildableCells(terrain)) {
      const { x, z } = hexToWorld(hex);
      for (const [dx, dz] of [[0, 0], ...around(0.5)] as const) expect(sky(x + dx, z + dz)).toBeLessThan(0.25);
    }
  });

  it('floats among clouds that never roll over a cell nor over the road', () => {
    const clouds = cloudSea(terrain);
    clouds.geometry.computeBoundingBox();
    const { min, max } = clouds.geometry.boundingBox!;
    const girth = Math.max(-min.x, max.x, -min.z, max.z);
    const matrix = new THREE.Matrix4();
    expect(clouds.count).toBeGreaterThan(80);
    for (let i = 0; i < clouds.count; i++) {
      clouds.getMatrixAt(i, matrix);
      const at = new THREE.Vector3().setFromMatrixPosition(matrix);
      const size = girth * Math.hypot(matrix.elements[0]!, matrix.elements[2]!);
      expect(sky(at.x, at.z)).toBe(1);
      for (const cell of cells) expect(Math.hypot(at.x - cell.x, at.z - cell.z) - size).toBeGreaterThan(0.86);
      expect(land.pathDistance(at.x, at.z) - size).toBeGreaterThan(0.6);
    }
  });
});

it('plants the rods at the back of their cells, and leaves the middle to the dragon', async () => {
  const { meshes } = await openWeather();
  const poles = meshes.find((mesh) => mesh instanceof THREE.InstancedMesh && mesh.castShadow) as THREE.InstancedMesh;
  const matrix = new THREE.Matrix4();
  const planted = Array.from({ length: poles.count }, (_, i) => {
    poles.getMatrixAt(i, matrix);
    const { x, z } = new THREE.Vector3().setFromMatrixPosition(matrix);
    return hexKey(worldToHex(x, z));
  });
  expect(planted).toEqual(level.rods!.map(hexKey));
  const position = poles.geometry.getAttribute('position');
  let tallest = 0;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    tallest = Math.max(tallest, y);
    if (y > 0.06) expect([Math.abs(x) < 0.3, z < -0.5]).toEqual([true, true]);
  }
  expect(tallest).toBeGreaterThan(2);
});

it('charges exactly the cells that the rules charge, at every tick', async () => {
  const { rodsAt } = await openWeather();
  for (let tick = 0; tick <= LIGHTNING.first + 2 * CYCLE; tick++) {
    const struck = level.rods!.filter((hex) => isStruck(level, hex, tick)).map(hexKey);
    expect(rodsAt(tick).filter(({ age }) => age >= 0).map(({ hex }) => hex)).toEqual(struck);
  }
});

it('strikes at the very tick, then empties the gauge of the cell until the charge ends', async () => {
  const { rodsAt } = await openWeather();
  const [first] = level.rods!.map(hexKey);
  const chargeAt = (tick: number, alpha = 0) => rodsAt(tick, alpha).find(({ hex, age }) => hex === first && age >= 0);
  expect(chargeAt(LIGHTNING.first - 1, 1)).toBeUndefined();
  expect(chargeAt(LIGHTNING.first)).toMatchObject({ age: 0, left: 1 });
  expect(chargeAt(LIGHTNING.first + TICKS_PER_SECOND)!.age).toBeCloseTo(1);
  const gauge = Array.from({ length: LIGHTNING.ticks }, (_, i) => chargeAt(LIGHTNING.first + i)!.left);
  for (let i = 1; i < gauge.length; i++) expect(gauge[i]).toBeLessThan(gauge[i - 1]!);
  expect(gauge.at(-1)).toBeLessThan(0.02);
  expect(chargeAt(LIGHTNING.first + CYCLE)).toMatchObject({ age: 0, left: 1 });
});

it('announces every strike, on the next rod only, for two seconds', async () => {
  const { rodsAt } = await openWeather();
  for (let strike = 0; strike < 8; strike++) {
    const at = LIGHTNING.first + strike * LIGHTNING.every;
    const next = hexKey(level.rods![strike % 4]!);
    const seen = Array.from({ length: 2 * TICKS_PER_SECOND - 1 }, (_, i) => rodsAt(at - 2 * TICKS_PER_SECOND + 1 + i).filter(({ warning }) => warning > 0));
    for (const warned of seen) expect(warned.map(({ hex }) => hex)).toEqual([next]);
    const glow = seen.map(([warned]) => warned!.warning);
    expect(glow[0]).toBeLessThan(0.1);
    expect(glow.at(-1)).toBeGreaterThan(0.9);
    expect(glow).toEqual([...glow].sort((a, b) => a - b));
    expect(rodsAt(at - 45).every(({ warning }) => warning === 0)).toBe(true);
  }
});

it('wraps in lightning the dragon that stands on a charged cell, and no other cell', async () => {
  const { battle, rodsAt } = await openWeather();
  const tick = LIGHTNING.first + LIGHTNING.every + 5;
  battle.dragons = [placed('okibi', level.rods![1]!)];
  expect(rodsAt(tick).map(({ isManned }) => isManned)).toEqual([false, true]);
  battle.dragons = [];
  expect(rodsAt(tick + 1).map(({ isManned }) => isManned)).toEqual([false, false]);
});

it('throws splinters once for each strike, even when the picture skips ticks', async () => {
  const { effects, rodsAt } = await openWeather();
  const emit = vi.spyOn(effects.sparks, 'emit');
  const seenAt = (ticks: number[]): number => {
    emit.mockClear();
    for (const tick of ticks) for (const alpha of [0, 0.5]) rodsAt(tick, alpha);
    return emit.mock.calls.length;
  };
  const once = seenAt([LIGHTNING.first - 1, LIGHTNING.first, LIGHTNING.first + 1]);
  expect(once).toBeGreaterThan(0);
  expect(seenAt([LIGHTNING.first + 2, LIGHTNING.first + 30])).toBe(0);
  expect(seenAt([LIGHTNING.first + LIGHTNING.every + 2])).toBe(once);
});

it('stays still but clear when animations are reduced', async () => {
  const usual = await openWeather();
  usual.rodsAt(LIGHTNING.first + 30);
  expect(usual.sparks.material.uniforms['uTime']!.value).toBeGreaterThan(0);
  calm = true;
  const { rodsAt, sparks } = await openWeather();
  for (const tick of [LIGHTNING.first - 10, LIGHTNING.first, LIGHTNING.first + 130]) {
    expect(rodsAt(tick)).toEqual(usual.rodsAt(tick));
    expect(sparks.material.uniforms['uTime']!.value).toBe(0);
  }
});

async function floatBalloon() {
  const stage = await openWeather();
  const { battle, canopies, crowd, weather } = stage;
  const spawn = battle.spawns.find(({ kind }) => kind !== 'balloon')!;
  battle.spawns = [{ ...spawn, tick: 1, kind: 'balloon', route: 'air', progress: 0 }];
  const matrix = new THREE.Matrix4();
  const advance = (): BattleEvent[] => {
    crowd.remember(battle);
    const events = step(battle, []);
    crowd.follow(battle, events);
    for (const event of events) weather.play!(event, battle);
    show(0.05);
    return events;
  };
  const show = (elapsed: number): void => {
    crowd.update(battle, 1, elapsed, 1, camera);
    weather.update(battle, 1, elapsed, 1);
  };
  const canopy = (): THREE.Vector3 | null => {
    if (canopies.count === 0) return null;
    canopies.getMatrixAt(0, matrix);
    return new THREE.Vector3().setFromMatrixPosition(matrix);
  };
  let dropped: Extract<BattleEvent, { type: 'drop' }> | undefined;
  while (!dropped) dropped = advance().find((event) => event.type === 'drop');
  return { ...stage, advance, canopy, soldier: dropped.enemy };
}

it('brings the soldier of a balloon down to the road under a parachute', async () => {
  const { advance, battle, canopy, crowd, soldier } = await floatBalloon();
  const heights = [canopy()!.y];
  const above = canopy()!.sub(crowd.fallOf(soldier)!);
  expect(above.y).toBeGreaterThan(0.5);
  while (crowd.fallOf(soldier)) {
    advance();
    if (crowd.fallOf(soldier)) heights.push(canopy()!.y);
  }
  expect(heights.length).toBeGreaterThan(10);
  expect(heights).toEqual([...heights].sort((a, b) => b - a));
  expect(heights[0]! - heights.at(-1)!).toBeGreaterThan(0.8);
  for (let i = 0; i < 12; i++) advance();
  expect(canopy()).toBeNull();
  expect(battle.enemies.some(({ id }) => id === soldier)).toBe(true);
});

it('shows a still parachute over the landed soldier when animations are reduced', async () => {
  calm = true;
  const { advance, canopy, crowd, soldier } = await floatBalloon();
  expect(crowd.fallOf(soldier)).toBeUndefined();
  const [above, at] = [canopy()!, crowd.placeOf(soldier)!];
  expect(Math.hypot(above.x - at.x, above.z - at.z)).toBeLessThan(0.6);
  for (let i = 0; i < 30; i++) advance();
  expect(canopy()).toBeNull();
});

it('leaves nothing behind when the battle restarts', async () => {
  const { canopy, sparks, weather, battle } = await floatBalloon();
  battle.tick = LIGHTNING.first + 1;
  weather.update(battle, 1, FRAME, 1);
  expect([canopy() === null, sparks.geometry.instanceCount]).toEqual([false, 1]);
  weather.clear!();
  expect([canopy(), sparks.geometry.instanceCount]).toEqual([null, 0]);
  battle.tick = 1;
  weather.update(battle, 1, FRAME, 1);
  expect([canopy(), sparks.geometry.instanceCount]).toEqual([null, 0]);
});

it('draws the whole weather in few calls, with its materials ready before the first strike', async () => {
  const { battle, meshes, weather } = await openWeather();
  expect(meshes.length).toBeLessThanOrEqual(4);
  const most = meshes.reduce((sum, mesh) => sum + trianglesOf(mesh.geometry) * (mesh instanceof THREE.InstancedMesh ? mesh.instanceMatrix.count : mesh.geometry.getAttribute('place').count), 0);
  expect(most).toBeLessThanOrEqual(6000);
  const materials = meshes.map(({ material }) => material);
  battle.tick = LIGHTNING.first + 200;
  weather.update(battle, 0, FRAME, 1);
  expect(meshes.map(({ material }) => material)).toEqual(materials);
});

describe('the flying hunters', () => {
  const sizeOf = (geometry: THREE.BufferGeometry): THREE.Vector3 => {
    geometry.computeBoundingBox();
    return geometry.boundingBox!.getSize(new THREE.Vector3());
  };

  const sculptedShip = async (): Promise<THREE.BufferGeometry> => {
    const bytes = readFileSync(new URL('../public/models/commodore.glb', import.meta.url));
    const { scene } = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '');
    let geometry: THREE.BufferGeometry | undefined;
    scene.traverse((node) => {
      if (node instanceof THREE.Mesh) geometry ??= node.geometry as THREE.BufferGeometry;
    });
    return geometry!;
  };

  const expectWholePropellers = (geometry: THREE.BufferGeometry): void => {
    const position = (geometry.index ? geometry.toNonIndexed() : geometry).getAttribute('position');
    const isTurned = (i: number, [x, y, z]: readonly [number, number, number]): boolean => Math.abs(position.getZ(i) - z) <= 0.05 && Math.hypot(position.getX(i) - x, position.getY(i) - y) <= BLADE;
    for (const hub of PROPELLERS) {
      let widest = 0;
      for (let i = 0; i < position.count; i += 3) {
        const corners = [i, i + 1, i + 2].filter((corner) => isTurned(corner, hub));
        expect(corners.length % 3).toBe(0);
        for (const corner of corners) widest = Math.max(widest, Math.hypot(position.getX(corner) - hub[0], position.getY(corner) - hub[1]));
      }
      expect(widest).toBeGreaterThan(0.3);
    }
  };

  it('stay light, and Raiko towers over a balloon', () => {
    const [small, big] = [balloon(), commodore()];
    expect(trianglesOf(small)).toBeLessThanOrEqual(1400);
    expect(trianglesOf(big)).toBeLessThanOrEqual(3500);
    expect(sizeOf(big).x).toBeGreaterThan(sizeOf(small).x * 2);
    expect(sizeOf(big).z).toBeGreaterThan(sizeOf(small).z * 2);
  });

  it('turn whole propellers, without tearing the ship apart', () => {
    expectWholePropellers(commodore());
  });

  it('turn whole propellers on the sculpted ship too', async () => {
    const ship = await sculptedShip();
    expectWholePropellers(ship);
    expect(sizeOf(ship).x).toBeCloseTo(3.02, 1);
    expect(sizeOf(ship).z).toBeCloseTo(4.6, 1);
  });

  it('draws the simple ship at the size and place of the sculpted one', async () => {
    const boxOf = (geometry: THREE.BufferGeometry): number[] => {
      geometry.computeBoundingBox();
      return [...geometry.boundingBox!.min.toArray(), ...geometry.boundingBox!.max.toArray()];
    };
    const [simple, sculpted] = [boxOf(commodore()), boxOf(await sculptedShip())];
    simple.forEach((edge, i) => expect(Math.abs(edge - sculpted[i]!)).toBeLessThan(0.25));
  });

  it('cast a shadow on the ground, much bigger under Raiko', async () => {
    const { battle, crowd } = await openWeather();
    battle.spawns = (['balloon', 'commodore'] as const).map((kind) => ({ ...battle.spawns[0]!, tick: 1, kind, route: 'air', progress: 2000, health: enemies[kind].health * 100 }));
    step(battle, []);
    crowd.update(battle, 1, FRAME, 1, camera);
    const shadows = crowd.object.children.at(-5) as THREE.InstancedMesh;
    const matrix = new THREE.Matrix4();
    const areas = battle.enemies.map((_, i) => {
      shadows.getMatrixAt(i, matrix);
      expect(matrix.elements[13]).toBeLessThan(0.4);
      return matrix.determinant();
    });
    expect(areas[1]).toBeGreaterThan(areas[0]! * 4);
  });
});

it('carves whole props whose faces look the way their light falls', async () => {
  const { carved } = await import('../src/scene/props.ts');
  const { stormProps } = await import('../src/scene/storm-props.ts');
  for (const [name, carving] of Object.entries(stormProps)) {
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
    expect(geometry.boundingSphere!.radius, name).toBeLessThan(2.7);
  }
});
