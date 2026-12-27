import { readFileSync } from 'node:fs';
import { enemies } from '@ryujin/sim';
import type { EnemyKind } from '@ryujin/sim';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Rig } from '../src/scene/joints.ts';
import type { Walker } from '../src/scene/kinds.ts';

vi.mock('../src/scene/models.ts', () => ({ modelOf: () => null, readyModel: () => null }));
vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });

const { CAPTIVE, rigs, joint, weigh } = await import('../src/scene/joints.ts');
const { gaits } = await import('../src/scene/hunters.ts');

type At = [number, number, number];

const walkers = Object.keys(rigs) as Walker[];
const sculpted = walkers.filter((kind) => rigs[kind].sculpted);
const order = Object.keys(enemies) as EnemyKind[];
const shapes = new Map<string, THREE.BufferGeometry>();

async function sculpture(kind: Walker): Promise<THREE.BufferGeometry> {
  const bytes = readFileSync(new URL(`../public/models/${kind}.glb`, import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, '');
  let geometry: THREE.BufferGeometry | undefined;
  scene.traverse((node) => {
    if (node instanceof THREE.Mesh) geometry ??= node.geometry as THREE.BufferGeometry;
  });
  return geometry!;
}

function jointed(source: THREE.BufferGeometry, rig: Rig): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry().setAttribute('position', source.getAttribute('position')).setIndex(source.getIndex());
  joint(geometry, rig);
  return geometry;
}

beforeAll(async () => {
  const { EnemyCrowd } = await import('../src/scene/enemies.ts');
  const meshes = new EnemyCrowd().object.children as THREE.InstancedMesh[];
  for (const kind of walkers) shapes.set(`built ${kind}`, jointed(meshes[order.indexOf(kind)]!.geometry, rigs[kind].built));
  for (const kind of sculpted) shapes.set(`sculpted ${kind}`, jointed(await sculpture(kind), rigs[kind].sculpted!));
});

const names = ['legs', 'arms', 'body'] as const;

function weightsAt(shape: string, i: number): { legs: number[]; arms: number[]; body: number[] } {
  const [legs, arms, body] = names.map((name) => {
    const values = shapes.get(shape)!.getAttribute(name);
    return [values.getX(i), values.getY(i), values.getZ(i), values.getW(i)];
  });
  return { legs: legs!, arms: arms!, body: body! };
}

function nearest(shape: string, at: At): number {
  const position = shapes.get(shape)!.getAttribute('position');
  const [spot, target] = [new THREE.Vector3(), new THREE.Vector3(...at)];
  const away = Array.from({ length: position.count }, (_, i) => spot.fromBufferAttribute(position, i).distanceTo(target));
  return away.indexOf(Math.min(...away));
}

const all = [...walkers.map((kind) => `built ${kind}`), ...sculpted.map((kind) => `sculpted ${kind}`)];

const rigOf = (shape: string): Rig => {
  const [source, kind] = shape.split(' ') as ['built' | 'sculpted', Walker];
  return rigs[kind][source]!;
};

it.each(all)('%s: every weight stays between 0 and 1', (shape) => {
  const position = shapes.get(shape)!.getAttribute('position');
  const rig = rigOf(shape);
  const outside: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const weights = weigh(new THREE.Vector3().fromBufferAttribute(position, i), rig);
    expect(weights).toHaveLength(12);
    outside.push(...weights.filter((weight) => !(weight >= 0 && weight <= 1)));
  }
  expect(outside).toEqual([]);
});

const RIGHT = [1, 0, 1, 1];
const LEFT = [0, 1, 1, 1];
const held: [string, string, At, number[]][] = [
  ['sculpted soldier', 'tip of the spear', [0.4, 0.45, 0.65], RIGHT],
  ['sculpted soldier', 'butt of the spear', [-0.54, 0.67, -0.46], RIGHT],
  ['sculpted soldier', 'rim of the shield', [0.54, 0.6, -0.3], LEFT],
  ['sculpted runner', 'tip of the left dagger', [0.27, 0.38, 0.5], LEFT],
  ['sculpted runner', 'tip of the right dagger', [-0.42, 0.43, -0.21], RIGHT],
  ['sculpted bearer', 'foot of the shield', [0.3, 0.2, 0.28], LEFT],
  ['sculpted bearer', 'top of the shield', [0.2, 0.95, 0.13], LEFT],
  ['sculpted healer', 'foot of the staff', [-0.21, 0, 0.1], RIGHT],
  ['sculpted healer', 'orb of the staff', [-0.26, 1.24, 0.14], RIGHT],
  ['sculpted colossus', 'top of the club', [-0.2, 1.4, 0.68], RIGHT],
  ['sculpted colossus', 'butt of the club', [-1.04, 0.36, -0.2], RIGHT],
  ['sculpted huntsman', 'tip of the spear', [0.8, 3.24, 0.59], LEFT],
  ['sculpted huntsman', 'net', [-1.08, 0.76, 0.42], RIGHT],
  ['sculpted apothecary', 'hanging cauldron', [1.45, 2.3, 0.42], LEFT],
  ['sculpted apothecary', 'cork of the vial', [-0.78, 1.67, 0.57], RIGHT],
  ['sculpted harpooner', 'tip of the harpoon', [-0.84, 1.36, 1.82], RIGHT],
  ['sculpted harpooner', 'coil of rope', [1.11, 0.93, 0.4], LEFT],
  ['sculpted smith', 'face of the hammer', [-0.9, 1.72, 1.3], RIGHT],
  ['sculpted smith', 'end of the handle', [-0.9, 1, -0.5], RIGHT],
  ['sculpted smith', 'red-hot iron', [0.92, 1.41, 1.2], LEFT],
  ['built soldier', 'tip of the spear', [0.24, 1.35, 0.08], LEFT],
  ['built soldier', 'rim of the shield', [-0.33, 0.44, 0.2], RIGHT],
  ['built bearer', 'top of the shield', [0, 1.03, 0.44], LEFT],
  ['built healer', 'orb of the staff', [0.3, 1.43, 0.1], LEFT],
  ['built colossus', 'top of the club', [0.78, 1.47, 0.97], LEFT],
  ['built huntsman', 'tip of the spear', [0.8, 2.88, 0.55], LEFT],
  ['built huntsman', 'net', [-1.1, 0.86, 0.42], RIGHT],
  ['built cager', 'head of the stick', [0.37, 1.2, 0.48], LEFT],
  ['built apothecary', 'foot of the staff', [0.87, -0.04, 0.42], LEFT],
  ['built apothecary', 'crook of the staff', [1.02, 2.86, 0.42], LEFT],
  ['built apothecary', 'hanging cauldron', [1.35, 1.98, 0.42], LEFT],
  ['built apothecary', 'cork of the vial', [-0.76, 1.62, 0.5], RIGHT],
];

it.each(held)('%s: the %s follows its hand entirely', (shape, _, at, arms) => {
  expect(weightsAt(shape, nearest(shape, at)).arms).toEqual(arms);
});

const weapons: [string, At, At, number, number[]][] = [
  ['sculpted soldier', [-0.13, 0.57, 0.02], [0.4, 0.45, 0.65], 0.04, RIGHT],
  ['sculpted healer', [-0.21, 0, 0.1], [-0.24, 0.6, 0.12], 0.035, RIGHT],
  ['sculpted colossus', [-0.5, 1.02, 0.37], [-0.2, 1.36, 0.68], 0.17, RIGHT],
  ['built soldier', [0.24, 0.02, 0.08], [0.24, 1.35, 0.08], 0.06, LEFT],
  ['built huntsman', [0.8, 1.2, 0.36], [0.8, 2.88, 0.55], 0.12, LEFT],
  ['built huntsman', [-0.8, 0.56, 0.42], [-0.8, 0.9, 0.42], 0.31, RIGHT],
  ['built apothecary', [0.82, 1.4, 0.42], [0.82, 2.64, 0.42], 0.06, LEFT],
  ['built apothecary', [1.22, 1.98, 0.42], [1.22, 2.6, 0.42], 0.23, LEFT],
];

it.each(weapons)('%s: a weapon is moved as one rigid piece', (shape, from, to, radius, arms) => {
  const position = shapes.get(shape)!.getAttribute('position');
  const axis = new THREE.Line3(new THREE.Vector3(...from), new THREE.Vector3(...to));
  const spot = new THREE.Vector3();
  let points = 0;
  for (let i = 0; i < position.count; i++) {
    spot.fromBufferAttribute(position, i);
    const along = axis.closestPointToPointParameter(spot, false);
    if (along < 0 || along > 1 || axis.at(along, new THREE.Vector3()).distanceTo(spot) > radius) continue;
    expect(weightsAt(shape, i).arms).toEqual(arms);
    points += 1;
  }
  expect(points).toBeGreaterThan(5);
});

const chests: [string, At][] = [
  ['sculpted soldier', [0, 0.72, -0.1]],
  ['sculpted runner', [0.1, 0.65, -0.1]],
  ['sculpted bearer', [-0.02, 0.75, -0.25]],
  ['sculpted healer', [0.06, 0.85, -0.12]],
  ['sculpted colossus', [0, 1.3, -0.75]],
  ['sculpted huntsman', [0, 1.36, -0.77]],
  ['sculpted huntsman', [0.5, 2.4, -0.5]],
  ['sculpted apothecary', [0, 1.32, -0.56]],
  ['sculpted harpooner', [0.91, 1.7, 0]],
  ['sculpted smith', [0, 2.2, -1]],
  ['built soldier', [0.065, 0.62, -0.135]],
  ['built huntsman', [0, 1.5, -0.46]],
  ['built cager', [0, 0.6, -0.15]],
  ['built apothecary', [0, 1.7, -0.35]],
];

it.each(chests)('%s: the chest follows neither arm nor leg', (shape, at) => {
  const { legs, arms, body } = weightsAt(shape, nearest(shape, at));
  expect([legs, arms]).toEqual([[0, 0, 0, 0], [0, 0, 0, 0]]);
  expect(body[0]).toBe(1);
  expect(body[1]).toBe(0);
});

it('carries the cage on the back in one piece, and lets the hounds move inside', () => {
  const position = shapes.get('built cager')!.getAttribute('position');
  const spot = new THREE.Vector3();
  const loose = new Set<number>();
  for (let i = 0; i < position.count; i++) {
    spot.fromBufferAttribute(position, i);
    if (spot.y < 0.68 || spot.z > -0.18) continue;
    const { legs, arms, body } = weightsAt('built cager', i);
    expect([...legs, ...arms, body[0], body[1]]).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 1, 0]);
    loose.add(Math.round(body[2]! * 100) / 100);
  }
  expect([...loose].sort()).toEqual([CAPTIVE, 1]);
});

it('carries the rack of vials above the coat, apart from the head', () => {
  const { legs, arms, body } = weightsAt('built apothecary', nearest('built apothecary', [0.68, 2.72, -0.56]));
  expect([...legs, ...arms, ...body]).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0]);
});

const heads: [string, string, At][] = [
  ['sculpted huntsman', 'muzzle', [0, 2, 0.85]],
  ['sculpted huntsman', 'tip of the horn', [0.86, 3.4, -0.5]],
  ['sculpted huntsman', 'beard', [0, 1.33, 0.66]],
  ['sculpted apothecary', 'tip of the hat', [0.35, 2.81, -0.45]],
  ['sculpted apothecary', 'tip of the beak', [0, 1.66, 1.13]],
  ['sculpted harpooner', 'rim of the hat', [0, 2.1, 0.55]],
  ['sculpted harpooner', 'beard', [0, 1.35, 0.7]],
  ['sculpted smith', 'top of the bun', [0, 2.75, 0.1]],
  ['sculpted smith', 'beard', [0, 1.14, 0.9]],
  ['built apothecary', 'tip of the hat', [0.15, 3.05, -0.4]],
  ['built apothecary', 'tip of the beak', [0, 1.5, 1.13]],
  ['built cager', 'rim of the hat', [0, 0.87, 0.75]],
  ['built cager', 'beard', [0, 0.55, 0.48]],
];

it.each(heads)('%s: the %s follows the head, even below the shoulders', (shape, _, at) => {
  expect(weightsAt(shape, nearest(shape, at)).body[1]).toBe(1);
});

const bosses = ['huntsman', 'apothecary', 'harpooner', 'smith'] as const;

it.each(bosses)('sculpted %s: no joint tears the clothes nor any other piece', async (kind) => {
  const whole = (await sculpture(kind)).getIndex()!.count;
  expect(shapes.get(`sculpted ${kind}`)!.getIndex()!.count).toBe(whole);
});

it.each(bosses)('sculpted %s: the robe hangs from the body in one piece', (kind) => {
  const position = shapes.get(`sculpted ${kind}`)!.getAttribute('position');
  let hem = 0;
  for (let i = 0; i < position.count; i++) {
    if (Math.hypot(position.getX(i), position.getZ(i)) < 0.72 || position.getY(i) > 0.2) continue;
    const { legs, arms } = weightsAt(`sculpted ${kind}`, i);
    if (arms[3] === 1) continue;
    expect([...legs, ...arms]).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    hem += 1;
  }
  expect(hem).toBeGreaterThan(20);
});

const footed = all.filter((shape) => shape !== 'built healer');

it.each(footed)('%s: each foot follows its own leg entirely', (shape) => {
  const position = shapes.get(shape)!.getAttribute('position');
  let planted = 0;
  for (let i = 0; i < position.count; i++) {
    const { legs, arms } = weightsAt(shape, i);
    if (position.getY(i) > 0.02 || arms[2]! > 0) continue;
    expect([[1, 0], [0, 1]]).toContainEqual(legs.slice(0, 2));
    expect(legs[2]).toBe(1);
    planted += 1;
  }
  expect(planted).toBeGreaterThan(0);
  rigOf(shape).legs.forEach(({ toe }, leg) => {
    const { legs } = weightsAt(shape, nearest(shape, [...toe]));
    expect(legs.slice(0, 3), `leg ${leg}`).toEqual(leg % 2 === 0 ? [1, 0, 1] : [0, 1, 1]);
  });
});

describe.each(walkers)('%s', (kind) => {
  it('can reach the ground at both ends of its step', () => {
    const { reach, crouch } = gaits[kind];
    for (const rig of [rigs[kind].built, rigs[kind].sculpted]) {
      for (const { hip, knee, ankle, toe, sole } of rig?.legs ?? []) {
        const length = Math.hypot(hip[1] - knee[1], hip[2] - knee[2]) + Math.hypot(knee[1] - ankle[1], knee[2] - ankle[2]);
        const foot = Math.hypot(toe[1] - ankle[1], toe[2] - ankle[2]);
        const height = hip[1] - crouch - toe[1] - sole;
        const ahead = reach + rig!.home - Math.sqrt(Math.max(0, foot ** 2 - sole ** 2));
        expect(Math.hypot(height, ahead)).toBeLessThan(length * 1.02);
      }
    }
  });
});
