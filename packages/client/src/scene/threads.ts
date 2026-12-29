import type { Battle } from '@ryujin/sim';
import * as THREE from 'three';
import { isCalm } from './motion.ts';

const WIDTH = 0.045;
const CHEST = 0.75;
const PULSE = 7;
const FADING = 6;
const up = new THREE.Vector3(0, 1, 0);
const placed = new THREE.Matrix4();
const turn = new THREE.Quaternion();
const size = new THREE.Vector3();

export class Threads {
  readonly object: THREE.InstancedMesh;
  private readonly room: number;
  private readonly hearts = new Map<number, THREE.Vector3>();
  private shown = 0;

  constructor(room: number) {
    this.room = room;
    this.object = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5, 1, true), new THREE.MeshBasicMaterial({ color: '#ff2f4a', fog: false }), room);
  }

  hold(id: number, above: THREE.Vector3): void {
    this.hearts.set(id, above.clone().setY(above.y - CHEST));
  }

  weave({ webs }: Pick<Battle, 'webs'>, time: number): void {
    for (const { enemies, left, rest } of webs) {
      const knots = enemies.flatMap((id) => this.hearts.get(id) ?? []);
      const beat = isCalm() ? 0 : Math.sin(time * PULSE) * 0.15;
      const width = WIDTH * Math.min(1, left / FADING) * (1 + beat + (rest > 0 ? rest / 10 : 0));
      for (let i = 1; i < knots.length && this.shown < this.room; i++) this.stretch(knots[i - 1]!, knots[i]!, width);
    }
    this.hearts.clear();
  }

  private stretch(from: THREE.Vector3, to: THREE.Vector3, width: number): void {
    const along = to.clone().sub(from);
    const length = along.length();
    if (length < 0.01) return;
    turn.setFromUnitVectors(up, along.divideScalar(length));
    this.object.setMatrixAt(this.shown++, placed.compose(from.clone().lerp(to, 0.5), turn, size.set(width, length, width)));
  }

  count(): number {
    const { shown } = this;
    this.shown = 0;
    return shown;
  }
}
