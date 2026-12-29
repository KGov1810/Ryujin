import type { Enemy } from '@ryujin/sim';
import * as THREE from 'three';
import { isCalm } from './motion.ts';

const EACH = 4;
const FULL_TURN = Math.PI * 2;
const SPEED = 2.6;
const ORBIT = 0.46;
const DROP = 0.62;
const WAVE = 0.24;
const SIZE = 0.1;
const LEAVING = 10;
const placed = new THREE.Matrix4();

export class Fireflies {
  readonly object: THREE.InstancedMesh;
  private readonly room: number;
  private shown = 0;

  constructor(enemies: number) {
    this.room = enemies * EACH;
    this.object = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(SIZE, 1), new THREE.MeshBasicMaterial({ color: '#dcff4a', fog: false }), this.room);
  }

  hold({ id, markTicks }: Pick<Enemy, 'id' | 'markTicks'>, above: THREE.Vector3, width: number, time: number): void {
    if (markTicks <= 0) return;
    const size = Math.min(1, markTicks / LEAVING);
    for (let i = 0; i < EACH && this.shown < this.room; i++) {
      const angle = (i / EACH) * FULL_TURN + id + (isCalm() ? 0 : time * SPEED);
      placed.makeScale(size, size, size).setPosition(above.x + Math.cos(angle) * ORBIT * width, above.y + Math.sin(angle * 2 + i) * WAVE - DROP, above.z + Math.sin(angle) * ORBIT * width);
      this.object.setMatrixAt(this.shown++, placed);
    }
  }

  count(): number {
    const { shown } = this;
    this.shown = 0;
    return shown;
  }
}
