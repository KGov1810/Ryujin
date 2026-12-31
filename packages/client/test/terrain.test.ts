import { biomeRules, buildableCells, forest, forestEdge, groundOf, parseTerrain, TERRAIN_COLUMNS, TERRAIN_ROWS } from '@ryujin/sim';
import type { Level, TerrainDefinition } from '@ryujin/sim';
import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { biomeOf } from '../src/scene/biomes.ts';
import { buildingOf, discard, hunterGate, sanctuary, stoneCircle } from '../src/scene/decor.ts';
import { createTerrain } from '../src/scene/terrain.ts';
import { hexToWorld } from '../src/scene/units.ts';

const biome = biomeOf(forestEdge);
const levelsOf = (kind: Level['biome'], terrains: readonly TerrainDefinition[]): Level[] => terrains.map(({ rows }, i) => ({ ...forestEdge, id: `${kind}-${i}`, biome: kind, columns: TERRAIN_COLUMNS, rows: TERRAIN_ROWS, ...groundOf(kind, parseTerrain(rows), true) }));
const wetlands = (['marsh', 'reef', 'volcano', 'storm'] as const).flatMap((kind) => levelsOf(kind, biomeRules[kind].terrains));
const levels: Level[] = [forestEdge, ...levelsOf('forest', forest), ...wetlands];

function placesOf(root: THREE.Object3D, wanted: (geometry: THREE.BufferGeometry) => boolean): THREE.Vector3[] {
  const places: THREE.Vector3[] = [];
  const matrix = new THREE.Matrix4();
  root.traverse((node) => {
    if (!(node instanceof THREE.InstancedMesh) || !wanted(node.geometry)) return;
    for (let i = 0; i < node.count; i++) {
      node.getMatrixAt(i, matrix);
      places.push(new THREE.Vector3().setFromMatrixPosition(matrix));
    }
  });
  return places;
}

it.each(levels.map((level): [string, Level] => [level.id, level]))('the scenery of %s shows the level and leaves room for the dragons', (_, level) => {
  const biome = biomeOf(level);
  const { object } = createTerrain(level, biome);
  const count = (build: Parameters<typeof buildingOf>[0]): number => placesOf(object, (geometry) => geometry === buildingOf(build, biome)).length;
  expect(count(sanctuary)).toBe(1);
  expect(count(hunterGate)).toBe(level.detour ? 2 : 1);
  expect(count(stoneCircle)).toBe(level.circles?.length ?? 0);
  const solid = new Set([...biome.plants(), ...biome.shrubs(), ...biome.rocks()].map(({ geometry }) => geometry).concat(biome.soil?.pond() ?? []));
  const obstacles = placesOf(object, (geometry) => solid.has(geometry));
  expect(obstacles.length).toBeGreaterThan(100);
  const cramped = buildableCells(level).filter((hex) => {
    const { x, z } = hexToWorld(hex);
    return obstacles.some((at) => Math.hypot(at.x - x, at.z - z) <= 0.6);
  });
  expect(cramped).toEqual([]);
  discard(object);
});

it('frees the textures and the ground of an old terrain, and keeps the shared models', () => {
  const { object } = createTerrain(forestEdge, biome);
  const freed: string[] = [];
  const ground = object.children[0] as THREE.Mesh;
  ground.geometry.addEventListener('dispose', () => freed.push('ground'));
  const tree = vi.fn();
  biome.plants()[0]!.geometry.addEventListener('dispose', tree);
  const texture = vi.spyOn(THREE.Texture.prototype, 'dispose');
  discard(object);
  expect(freed).toEqual(['ground']);
  expect(texture).toHaveBeenCalled();
  expect(tree).not.toHaveBeenCalled();
});

it.each([forestEdge, wetlands[0]!])('cuts out only the leaves, so that trunks, rocks and buildings stay cheap to draw ($id)', (level) => {
  const biome = biomeOf(level);
  const { object } = createTerrain(level, biome);
  const materialsOf = (wanted: THREE.BufferGeometry): THREE.Material[] => {
    const found: THREE.Material[] = [];
    object.traverse((node) => {
      if (node instanceof THREE.InstancedMesh && node.geometry === wanted) found.push(...wanted.groups.map(({ materialIndex }) => (node.material as unknown as THREE.Material[])[materialIndex!]!));
    });
    return found;
  };
  const isCut = ({ alphaTest }: THREE.Material): boolean => alphaTest > 0;
  for (const geometry of [buildingOf(sanctuary, biome), buildingOf(hunterGate, biome), ...biome.rocks().map((rock) => rock.geometry)]) {
    expect(materialsOf(geometry).length).toBeGreaterThan(0);
    expect(materialsOf(geometry).some(isCut)).toBe(false);
  }
  const leafy = biome.plants().filter(({ geometry }) => geometry.groups.length === 2);
  expect(leafy).toHaveLength(level.biome === 'forest' ? 3 : 2);
  for (const { geometry } of leafy) {
    expect(geometry.groups[1]!.start + geometry.groups[1]!.count).toBe(geometry.getIndex()!.count);
    expect(new Set(materialsOf(geometry).map(isCut))).toEqual(new Set([false, true]));
  }
  discard(object);
});

function costOf(level: Level): { calls: number; triangles: number } {
  const { object } = createTerrain(level, biomeOf(level));
  const cost = { calls: 0, triangles: 0 };
  object.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const { index, groups, instanceCount = 1 } = node.geometry as THREE.InstancedBufferGeometry;
    cost.calls += Array.isArray(node.material) ? groups.length : 1;
    cost.triangles += (index!.count / 3) * (node instanceof THREE.InstancedMesh ? node.count : instanceCount);
  });
  discard(object);
  return cost;
}

it.each(wetlands)('draws the marsh for no more than the forest on the same terrain ($id)', (level) => {
  const [wet, dry] = [costOf(level), costOf({ ...level, biome: 'forest' })];
  expect(wet.calls).toBeLessThanOrEqual(dry.calls);
  expect(wet.triangles).toBeLessThanOrEqual(dry.triangles);
});
