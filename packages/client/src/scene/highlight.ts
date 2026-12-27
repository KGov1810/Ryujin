import type { Hex } from '@ryujin/sim';
import * as THREE from 'three';
import { hexToWorld } from './units.ts';

export type Ring = readonly [radius: number, alpha: number, light?: number];

const DARK = 0.03;

export function ringed(rings: readonly Ring[], sides: number): THREE.BufferGeometry {
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  rings.forEach(([radius, alpha, light = 1], ring) => {
    for (let i = 0; i < sides; i++) {
      const angle = (i / sides) * Math.PI * 2;
      position.push(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
      color.push(light, light, light, alpha);
      if (ring === 0) continue;
      const [a, b] = [ring * sides + i, ring * sides + ((i + 1) % sides)];
      index.push(a - sides, a, b, a - sides, b, b - sides);
    }
  });
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3)).setAttribute('color', new THREE.Float32BufferAttribute(color, 4)).setIndex(index);
}

function hexagon(size: number, outline: number): THREE.BufferGeometry {
  const rings: Ring[] = [[0, 0.3], [size - 0.1, 0.42], [size - 0.055, 0.5], [size - 0.045, 1], [size, 1]];
  if (outline > 0) rings.push([size + 0.01, 1, DARK], [size + outline, 1, DARK]);
  return ringed(rings, 6);
}

export const looks = {
  free: ['#ffffff', 0.62, 0.86, 0.03],
  reach: ['#ffd84a', 0.92, 0.93, 0.045, 0.07],
  cursor: ['#ffffff', 1, 0.95, 0.06],
} as const satisfies Record<string, ConstructorParameters<typeof HexHighlight>>;

export class HexHighlight {
  readonly object: THREE.InstancedMesh;
  private readonly height: number;

  constructor(color: THREE.ColorRepresentation, opacity: number, size: number, height: number, outline = 0) {
    this.height = height;
    const material = new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, opacity, depthWrite: false });
    this.object = new THREE.InstancedMesh(hexagon(size, outline), material, 160);
    this.object.count = 0;
    this.object.frustumCulled = false;
  }

  show(cells: Hex[], rise: (hex: Hex) => number = () => 0): void {
    const matrix = new THREE.Matrix4();
    cells.forEach((hex, i) => this.object.setMatrixAt(i, matrix.makeTranslation(hexToWorld(hex, this.height + rise(hex)))));
    this.object.count = cells.length;
    this.object.instanceMatrix.needsUpdate = true;
  }

  tint(color: THREE.ColorRepresentation): void {
    (this.object.material as THREE.MeshBasicMaterial).color.set(color);
  }
}
