import { seatOf } from '@ryujin/sim';
import type { Battle, Hex } from '@ryujin/sim';
import * as THREE from 'three';
import { COLORS } from '../live/colors.ts';
import { ringed } from './highlight.ts';
import type { Ring } from './highlight.ts';
import { hexToWorld } from './units.ts';

const HEIGHT = 0.05;
const ROOM = 20;
const DARK = 0.03;
const rings: readonly Ring[] = [[0.58, 0, DARK], [0.6, 0.85, DARK], [0.64, 0.95], [0.75, 0.95], [0.79, 0.85, DARK], [0.82, 0, DARK]];
const colors = COLORS.map((color) => new THREE.Color(color));

export class SeatRings {
  readonly object = new THREE.InstancedMesh(ringed(rings, 32), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }), ROOM);

  constructor() {
    this.object.setColorAt(0, colors[0]!);
    this.object.count = 0;
    this.object.frustumCulled = false;
  }

  show({ energy, dragons }: Battle, rise: (hex: Hex) => number): void {
    const { object } = this;
    const matrix = new THREE.Matrix4();
    object.count = 0;
    if (energy.length === 1) return;
    for (const { id, hex } of dragons) {
      object.setColorAt(object.count, colors[seatOf(id)]!);
      object.setMatrixAt(object.count++, matrix.makeTranslation(hexToWorld(hex, HEIGHT + rise(hex))));
    }
    object.instanceMatrix.needsUpdate = object.instanceColor!.needsUpdate = object.count > 0;
  }
}
