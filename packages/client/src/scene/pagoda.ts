import { floorsOf, lands } from '@ryujin/sim';
import * as THREE from 'three';
import type { Piece } from './stands.ts';

export type PagodaPart = 'pagoda-foot' | 'pagoda-lit' | 'pagoda-dark' | 'pagoda-crown-lit' | 'pagoda-crown-dark';

export const PAGODA = { foot: 0.288, storey: 0.316, narrowing: 0.87, size: 0.74, behind: 1, lean: 0.16 };
const HALF = { foot: { x: 0.42, z: 0.39 }, storey: { x: 0.39, z: 0.34 } };
const GLOW = '#ffb648';

const storeys = lands.map((_, i) => {
  const width = PAGODA.narrowing ** i;
  const at = lands.slice(0, i).reduce((sum, _land, below) => sum + PAGODA.storey * PAGODA.narrowing ** below, PAGODA.foot);
  return { at, width, height: PAGODA.storey * width };
});

export const litRoofs = (climbed: readonly number[]): boolean[] => lands.map((biome) => climbed.includes(floorsOf(biome).at(-1)!));

export function pagodaPieces(climbed: readonly number[]): Piece[] {
  const leaning = new THREE.Matrix4()
    .makeTranslation(0, 0, -PAGODA.behind)
    .multiply(new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, 0, 0, 0, -PAGODA.lean, 1, 0, 0, 0, 0, 1))
    .scale(new THREE.Vector3(PAGODA.size, PAGODA.size, PAGODA.size));
  const place = (part: PagodaPart, at: number, width: number): Piece => ({
    part,
    glow: GLOW,
    matrix: leaning.clone().multiply(new THREE.Matrix4().makeTranslation(0, at, 0)).scale(new THREE.Vector3(width, width, width)),
  });
  const floors = litRoofs(climbed).map((isLit, i) => {
    const { at, width } = storeys[i]!;
    const kind = i === lands.length - 1 ? 'pagoda-crown' : 'pagoda';
    return place(`${kind}-${isLit ? 'lit' : 'dark'}`, at, width);
  });
  return [place('pagoda-foot', 0, 1), ...floors];
}

function boxOf(at: number, height: number, half: { x: number; z: number }, width = 1): THREE.Box3 {
  const { size, behind, lean } = PAGODA;
  const middle = at + height / 2;
  const centre = new THREE.Vector3(0, size * middle, -behind - size * lean * middle);
  return new THREE.Box3().setFromCenterAndSize(centre, new THREE.Vector3(2 * half.x * width, height, 2 * half.z * width).multiplyScalar(size));
}

export const pagodaBoxes: readonly THREE.Box3[] = [boxOf(0, PAGODA.foot, HALF.foot), ...storeys.map(({ at, width, height }) => boxOf(at, height, HALF.storey, width))];
