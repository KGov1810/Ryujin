import { buildableCells, forest, forestEdge, parseTerrain, TERRAIN_COLUMNS, TERRAIN_ROWS } from '@ryujin/sim';
import type { Level } from '@ryujin/sim';
import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { biomeOf } from '../src/scene/biomes.ts';
import { buildingOf, discard, hunterGate, sanctuary, stoneCircle } from '../src/scene/decor.ts';
import { createTerrain } from '../src/scene/terrain.ts';
import { hexToWorld } from '../src/scene/units.ts';

const biome = biomeOf(forestEdge);
const levels: Level[] = [forestEdge, ...forest.map(({ rows }, i) => ({ ...forestEdge, id: `terrain-${i}`, columns: TERRAIN_COLUMNS, rows: TERRAIN_ROWS, ...parseTerrain(rows) }))];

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
  const { object } = createTerrain(level, biome);
  const count = (build: Parameters<typeof buildingOf>[0]): number => placesOf(object, (geometry) => geometry === buildingOf(build, biome)).length;
  expect(count(sanctuary)).toBe(1);
  expect(count(hunterGate)).toBe(level.detour ? 2 : 1);
  expect(count(stoneCircle)).toBe(level.circles?.length ?? 0);
  const solid = new Set([...biome.plants(), ...biome.shrubs(), ...biome.rocks()].map(({ geometry }) => geometry));
  const obstacles = placesOf(object, (geometry) => solid.has(geometry));
  expect(obstacles.length).toBeGreaterThan(100);
  for (const hex of buildableCells(level)) {
    const { x, z } = hexToWorld(hex);
    for (const at of obstacles) expect(Math.hypot(at.x - x, at.z - z)).toBeGreaterThan(0.6);
  }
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

it('cuts out only the leaves, so that trunks, rocks and buildings stay cheap to draw', () => {
  const { object } = createTerrain(forestEdge, biome);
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
  for (const { geometry } of biome.plants()) {
    expect(geometry.groups).toHaveLength(2);
    expect(geometry.groups[1]!.start + geometry.groups[1]!.count).toBe(geometry.getIndex()!.count);
    expect(new Set(materialsOf(geometry).map(isCut))).toEqual(new Set([false, true]));
  }
  discard(object);
});
