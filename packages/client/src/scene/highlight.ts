import type { Hex } from '@ryujin/sim';
import * as THREE from 'three';
import { hexToWorld } from './units.ts';

function hexagon(size: number): THREE.BufferGeometry {
  const rings: [number, number][] = [[0, 0.3], [size - 0.1, 0.42], [size - 0.055, 0.5], [size - 0.045, 1], [size, 1]];
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  rings.forEach(([radius, alpha], ring) => {
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      position.push(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
      color.push(1, 1, 1, alpha);
      if (ring === 0) continue;
      const [a, b] = [ring * 6 + i, ring * 6 + ((i + 1) % 6)];
      index.push(a - 6, a, b, a - 6, b, b - 6);
    }
  });
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3)).setAttribute('color', new THREE.Float32BufferAttribute(color, 4)).setIndex(index);
}

export class HexHighlight {
  readonly object: THREE.InstancedMesh;
  private readonly height: number;

  constructor(color: THREE.ColorRepresentation, opacity: number, size: number, height: number) {
    this.height = height;
    const material = new THREE.MeshBasicMaterial({ color, vertexColors: true, transparent: true, opacity, depthWrite: false });
    this.object = new THREE.InstancedMesh(hexagon(size), material, 160);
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
