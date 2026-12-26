import { buildableCells, CELL_LENGTH, enemyPosition, forestEdge, hexKey, isMuddy, marsh, parseTerrain, routeLength, TERRAIN_COLUMNS, TERRAIN_ROWS } from '@ryujin/sim';
import type { Level } from '@ryujin/sim';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { biomes } from '../src/scene/biomes.ts';
import { discard } from '../src/scene/decor.ts';
import { createGround, PATH_LEVEL } from '../src/scene/ground.ts';
import { wetnessOf } from '../src/scene/marsh.ts';
import { createTerrain } from '../src/scene/terrain.ts';
import { hexToWorld, toWorld, worldToHex } from '../src/scene/units.ts';

const BLUR = 0.2;
const levels: Level[] = marsh.map(({ rows }, i) => ({ ...forestEdge, id: `marsh-${i}`, biome: 'marsh', columns: TERRAIN_COLUMNS, rows: TERRAIN_ROWS, ...parseTerrain(rows) }));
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

  it('floods some obstacles and draws water lilies there', () => {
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
    expect(lilies).toEqual(new Set(flooded.map(hexKey)));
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
