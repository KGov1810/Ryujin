import { readFileSync } from 'node:fs';
import { buildableCells, createBattle, dragonIds, sameRank, trainingLevel } from '@ryujin/sim';
import type { Battle, Biome as BiomeId, DragonId, Hex } from '@ryujin/sim';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { biomes } from '../src/scene/biomes.ts';
import { Glows, glows } from '../src/scene/glows.ts';
import { HexHighlight, looks } from '../src/scene/highlight.ts';
import { hexToWorld } from '../src/scene/units.ts';
import { contrast } from './drawings.ts';

const SUN_HEIGHT = 0.85;
const VISIBLE = 3;
const PAINT = /vec3\((\d\.\d{4}), (\d\.\d{4}), (\d\.\d{4})\)/g;
const ids = Object.keys(biomes) as BiomeId[];
const byte = (value: number): number => Math.round(Math.min(1, Math.max(0, value)) * 255);
const written = (color: THREE.Color): string => `#${color.getHexString()}`;

function lit(id: BiomeId, color: THREE.Color): string {
  const { sun, shade } = biomes[id];
  const light = new THREE.Color(sun.color).multiplyScalar(sun.intensity * SUN_HEIGHT).add(new THREE.Color(shade.sky).multiplyScalar(shade.intensity)).multiplyScalar(1 / Math.PI);
  return written(color.clone().multiply(light));
}

function soilsOf(id: BiomeId): string[] {
  const { ground, wild, path, soil } = biomes[id];
  const painted = [...(soil?.color ?? '').matchAll(PAINT)].map(([, r, g, b]) => new THREE.Color(Number(r), Number(g), Number(b)));
  return [...new Set([...[...ground, wild, path].map((color) => new THREE.Color(color)), ...painted].map((color) => lit(id, color)))];
}

function over(ground: string, color: THREE.Color, alpha: number): string {
  const [above, below] = [color, new THREE.Color(ground)].map((each) => each.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace));
  const mixed = (['r', 'g', 'b'] as const).map((part) => byte(above![part] * alpha + below![part] * (1 - alpha)));
  return `#${mixed.map((part) => part.toString(16).padStart(2, '0')).join('')}`;
}

interface Band {
  radius: number;
  on(ground: string): string;
}

function bandsOf({ geometry, material }: THREE.InstancedMesh, tint = new THREE.Color(1, 1, 1)): Band[] {
  const { color, opacity } = material as THREE.MeshBasicMaterial;
  const [position, shade] = [geometry.getAttribute('position'), geometry.getAttribute('color')];
  return Array.from({ length: position.count }, (_, i) => ({
    radius: Math.hypot(position.getX(i), position.getZ(i)),
    on: (ground: string) => over(ground, new THREE.Color(shade.getX(i), shade.getY(i), shade.getZ(i)).multiply(color).multiply(tint), shade.getW(i) * opacity),
  }));
}

const layerOf = (look: Readonly<ConstructorParameters<typeof HexHighlight>>): Band[] => bandsOf(new HexHighlight(...look).object);
const best = (bands: readonly Band[], ground: string, other = ground): number => Math.max(...bands.map((band) => contrast(band.on(ground), other)));

describe.each(ids)('the range on the %s', (id) => {
  const [free, reach, cursor] = [looks.free, looks.reach, looks.cursor].map(layerOf);
  const edgeOf = (bands: readonly Band[]): Band => bands.at(-1)!;

  it.each(soilsOf(id))('stands out on %s', (ground) => {
    expect(best(reach!, ground)).toBeGreaterThanOrEqual(VISIBLE);
  });

  it.each(soilsOf(id))('is not taken for a free cell or for the cursor on %s', (ground) => {
    for (const other of [free!, cursor!]) expect(contrast(edgeOf(reach!).on(ground), edgeOf(other).on(ground))).toBeGreaterThanOrEqual(VISIBLE);
  });
});

it('keeps the border of the range within its cell', () => {
  expect(Math.max(...layerOf(looks.reach).map(({ radius }) => radius))).toBeLessThanOrEqual(1);
});

describe('the light around the dark dragons', () => {
  const rise = (): number => 0;

  function shownOn(biome: BiomeId): { layer: Glows; battle: Battle; cells: Map<DragonId, Hex> } {
    const level = trainingLevel('siege', 8, 1, biome);
    const battle = createBattle(level, 1, sameRank(dragonIds, 1));
    const cells = new Map(dragonIds.map((id, i) => [id, buildableCells(level)[i % buildableCells(level).length]!]));
    battle.dragons = dragonIds.map((id) => ({ id, hex: cells.get(id)!, cooldown: 0, held: 0, dulled: 0, attacks: 0, fury: 0, focus: 0, since: 0, lead: 0, arrived: 0, felled: 0, molting: 0, trick: 0, beats: 0, rolling: 0 }));
    const layer = new Glows();
    layer.show(battle, rise);
    return { layer, battle, cells };
  }

  const middleOf = (biome: BiomeId, id: DragonId): Band[] => bandsOf(new Glows().object, glows[biome]![id]).filter(({ radius }) => radius < 0.8);

  it.each([['volcano', ['shikkoku', 'ishigaki']], ['storm', ['shikkoku', 'kurayami']]] as const)('surrounds each of them on the %s, where it stands', (biome, darkest) => {
    const { layer, cells } = shownOn(biome);
    const lit = dragonIds.filter((id) => glows[biome]![id]);
    expect(lit).toEqual(expect.arrayContaining([...darkest]));
    expect(layer.object.count).toBe(lit.length);
    lit.forEach((id, i) => {
      const matrix = new THREE.Matrix4();
      layer.object.getMatrixAt(i, matrix);
      const { x, z } = new THREE.Vector3().setFromMatrixPosition(matrix).sub(hexToWorld(cells.get(id)!));
      expect(Math.hypot(x, z)).toBeLessThan(0.5);
    });
  });

  it('goes out when they leave', () => {
    const { layer, battle } = shownOn('volcano');
    battle.dragons = [];
    layer.show(battle, rise);
    expect(layer.object.count).toBe(0);
  });

  it.each(['forest', 'marsh', 'reef'] as const)('stays out on the %s', (id) => {
    expect(shownOn(id).layer.object.count).toBe(0);
  });

  const strengthOf = (biome: 'volcano' | 'storm'): number[] => biomes[biome].ground.map((ground) => best(middleOf(biome, 'shikkoku'), lit(biome, new THREE.Color(ground))));

  it('stands out on the ash under Shikkoku', () => {
    expect(Math.min(...strengthOf('volcano'))).toBeGreaterThanOrEqual(VISIBLE);
  });

  it('stays softer in the storm, where it was too bright', () => {
    expect(Math.min(...strengthOf('storm'))).toBeGreaterThanOrEqual(2);
    expect(Math.max(...strengthOf('storm'))).toBeLessThan(3.5);
  });

  it('stands out on the road under Ishigaki', () => {
    expect(best(middleOf('volcano', 'ishigaki'), lit('volcano', new THREE.Color(biomes.volcano.path)))).toBeGreaterThanOrEqual(VISIBLE);
  });
});

it.each(ids)('gives the edges of the phone the colour of the mist of the %s', (id) => {
  const sheet = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  const mist = sheet.match(new RegExp(`\\[data-land='${id}'\\] { --mist: (#\\w{6}); }`))?.[1] ?? sheet.match(/^ {2}--mist: (#\w{6});/m)![1];
  expect(mist).toBe(biomes[id].sky);
});
