import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { wildModels } from '../src/models/wild.ts';
import { checkShapes, pointsOf } from './shapes.ts';

vi.hoisted(() => vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) }));
vi.mock('../src/scene/models.ts', () => ({ modelOf: () => null, readyModel: () => null }));

describe('the shapes of the wild dragons', () => checkShapes(wildModels));

it('stands Kumo on eight separate feet', () => {
  const feet: THREE.Vector3[] = [];
  for (const point of pointsOf(wildModels, 'kumo')) if (point.y < 0.05 && feet.every((foot) => foot.distanceTo(point) > 0.2)) feet.push(point);
  expect(feet).toHaveLength(8);
  expect(feet.filter(({ x }) => x > 0)).toHaveLength(4);
});

it('puts a cap above the head of Kinoko, tilted to leave its face in sight', () => {
  const points = pointsOf(wildModels, 'kinoko');
  const top = points.reduce((highest, point) => (point.y > highest.y ? point : highest));
  const ahead = Math.max(...points.map(({ z }) => z));
  expect(top.y).toBeGreaterThan(2.4);
  expect(ahead - Math.max(...points.filter(({ y }) => y > 2).map(({ z }) => z))).toBeGreaterThan(0.2);
});
