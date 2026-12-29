import { SANCTUARY } from '@ryujin/sim';
import { readFileSync, statSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { MapSight, PLATE, plateSpot } from '../src/scene/map-sight.ts';
import { litRoofs, PAGODA, pagodaPieces } from '../src/scene/pagoda.ts';
import { plateHeight } from '../src/scene/plates.ts';

const folder = new URL('../public/towers/', import.meta.url);
const upTo = (floor: number): number[] => Array.from({ length: floor }, (_, i) => i + 1);

it.each([
  ['no boss', [], [false, false, false, false, false]],
  ['floors 1 to 9', upTo(9), [true, true, false, false, false]],
  ['floor 8 without floor 4', [1, 2, 3, 8], [false, true, false, false, false]],
  ['every floor', upTo(20), [true, true, true, true, true]],
])('lights one roof for each boss: %s', (_, climbed, roofs) => {
  expect(litRoofs(climbed)).toEqual(roofs);
});

it('stacks the storeys from the forest up', () => {
  expect(pagodaPieces(upTo(9)).map(({ part }) => part)).toEqual(['pagoda-foot', 'pagoda-lit', 'pagoda-lit', 'pagoda-dark', 'pagoda-dark', 'pagoda-crown-dark']);
  expect(pagodaPieces(upTo(20)).at(-1)!.part).toBe('pagoda-crown-lit');
});

describe('the files and the picture of the pagoda', () => {
  it('the model has the heights the page counts on', () => {
    const bytes = readFileSync(new URL('pagoda.glb', folder));
    const { images, meshes, nodes } = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString()) as {
      images?: unknown[];
      meshes: { primitives: { attributes: Record<string, number> }[] }[];
      nodes: { name: string; extras?: { rise: number } }[];
    };
    expect(nodes.map(({ name }) => name).sort()).toEqual(['pagoda-crown-dark', 'pagoda-crown-lit', 'pagoda-dark', 'pagoda-foot', 'pagoda-lit']);
    const riseOf = (part: string): number | undefined => nodes.find(({ name }) => name === part)!.extras?.rise;
    expect(['pagoda-foot', 'pagoda-lit', 'pagoda-dark'].map(riseOf)).toEqual([PAGODA.foot, PAGODA.storey, PAGODA.storey]);
    for (const { primitives } of meshes) expect(primitives.map(({ attributes }) => Object.keys(attributes))).toEqual([['POSITION', 'TEXCOORD_0']]);
    expect(images ?? []).toEqual([]);
  });

  it('the three files weigh 180 KB at most', () => {
    const weight = ['pagoda.glb', 'pagoda.webp', 'pagoda-light.webp'].reduce((sum, file) => sum + statSync(new URL(file, folder)).size, 0);
    expect(weight / 1024).toBeLessThanOrEqual(180);
  });

  it.each([[320, 568], [393, 852]])('the five roofs show between the gate and the plate behind, at %i by %i', (width, height) => {
    const sight = new MapSight();
    sight.resize(width, height, 0);
    sight.glideTo(SANCTUARY, true);
    sight.glide(0);
    const downTo = (point: THREE.Vector3): number => ((1 - point.project(sight.camera).y) / 2) * height;
    const eaveOf = (roof: number): number => {
      let foot: number = PAGODA.foot;
      for (let below = 0; below < roof; below++) foot += PAGODA.storey * PAGODA.narrowing ** below;
      const k = PAGODA.narrowing ** roof;
      const [up, ahead] = [foot + 0.232 * k, 0.336 * k];
      return downTo(new THREE.Vector3(0, PAGODA.size * up, -PAGODA.behind + PAGODA.size * (ahead - PAGODA.lean * up)));
    };
    expect(eaveOf(0)).toBeLessThan(downTo(new THREE.Vector3(0, 0.88, -0.25)));
    expect(eaveOf(4)).toBeGreaterThan(downTo(plateSpot({ q: 1, r: -2 })) + plateHeight(sight.reach, height) * PLATE.anchor);
  });
});
