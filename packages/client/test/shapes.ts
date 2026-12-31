import { statSync } from 'node:fs';
import { dragonIds } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { bake } from '../src/scene/bake.ts';
import { DragonView } from '../src/scene/dragons.ts';

const KB = 1024;
const SCALE = 0.8;
const MOST_TRIANGLES = 8000;
const TALLEST = 4.5;
const WIDEST = 5.5;
const LONGEST = 4.5;
const FOOTPRINT = 1.5;
const portraits = new URL('../public/portraits/', import.meta.url);

export type Models = Partial<Record<DragonId, () => THREE.Group>>;

export function pointsOf(models: Models, id: DragonId): THREE.Vector3[] {
  const { lit, glow } = bake(models[id]!());
  return [lit, ...(glow ? [glow] : [])].flatMap((shape) => {
    const position = shape.getAttribute('position');
    return Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i));
  });
}

export function checkShapes(models: Models): void {
  const ids = Object.keys(models) as DragonId[];

  it('belong to dragons of the game', () => {
    expect(dragonIds).toEqual(expect.arrayContaining(ids));
  });

  it.each(ids)('%s is light enough for a team of twenty', (id) => {
    const triangles = pointsOf(models, id).length / 3;
    expect(triangles).toBeGreaterThan(MOST_TRIANGLES / 2);
    expect(triangles).toBeLessThanOrEqual(MOST_TRIANGLES);
  });

  it.each(ids)('%s stands on its own cell, and is no larger than the other dragons', (id) => {
    const points = pointsOf(models, id);
    const box = new THREE.Box3().setFromPoints(points);
    const { x: width, y: height, z: depth } = box.getSize(new THREE.Vector3());
    expect(box.min.y).toBeGreaterThan(-0.12);
    expect(box.min.y).toBeLessThan(0.02);
    expect(width).toBeLessThan(WIDEST);
    expect(height).toBeLessThan(TALLEST);
    expect(depth).toBeLessThan(LONGEST);
    for (const { x, y, z } of points) if (y < 0.2) expect(Math.hypot(x, z)).toBeLessThan(FOOTPRINT);
  });

  it.each(ids)('%s attacks from its mouth', (id) => {
    const view = new DragonView(id);
    view.face(new THREE.Vector3(0, 0, 5));
    view.update(1, 0);
    view.update(1, 0);
    const mouth = view.mouth().divideScalar(SCALE);
    expect(Math.min(...pointsOf(models, id).map((point) => point.distanceTo(mouth)))).toBeLessThan(0.15);
  });

  it.each(ids)('%s has a light portrait', (id) => {
    const { size } = statSync(new URL(`${id}.webp`, portraits));
    expect(size).toBeGreaterThan(4 * KB);
    expect(size).toBeLessThan(30 * KB);
  });
}
