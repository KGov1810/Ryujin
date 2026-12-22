import type { Hex } from '@ryujin/sim';
import * as THREE from 'three';
import { hexToWorld } from './units.ts';

export class HexHighlight {
  readonly object: THREE.InstancedMesh;
  private readonly height: number;

  constructor(color: THREE.ColorRepresentation, opacity: number, size: number, height: number) {
    this.height = height;
    const shape = new THREE.CircleGeometry(size, 6, Math.PI / 6).rotateX(-Math.PI / 2);
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
    this.object = new THREE.InstancedMesh(shape, material, 160);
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
