import { dragons } from '@ryujin/sim';
import type { Enemy } from '@ryujin/sim';
import * as THREE from 'three';
import { MANY } from './casts/ground.ts';
import { isCalm } from './motion.ts';

const EACH = 3;
const LEAN = 0.45;
const HAT = 0.42;
const SPROUTING = 0.3;
const NEXT = 0.1;
const SOWN = { attack: 0.18, power: 0.85 };
const BRIEF = dragons.kinoko.spores!.ticks;
const LEAVING = 10;
const SWAY = 0.07;
const PACE = 5;
const BACK = 0.18;
const TURNING = 0.2;
const STILL = 0.001;
const UP = new THREE.Vector3(0, Math.cos(LEAN), -Math.sin(LEAN));
const FRONT = new THREE.Vector3(0, Math.sin(LEAN), Math.cos(LEAN));
const SEATS = [
  { x: -0.16, drop: 0.1, front: 0.05, size: 0.56, aside: -0.55, ahead: 0.1, turn: 0 },
  { x: 0.1, drop: 0.62, front: 0.3, size: 0.46, aside: 0.25, ahead: 0.75, turn: 4 },
  { x: 0.24, drop: 0.28, front: 0.04, size: 0.42, aside: 0.75, ahead: 0.1, turn: 2 },
] as const;
const placed = new THREE.Matrix4();

interface Bud {
  since: number;
  last: THREE.Vector3;
  back: THREE.Vector3;
  isAlone?: boolean;
}

export interface Seat {
  at: THREE.Vector3;
  way: THREE.Quaternion;
  size: number;
}

export function seatOf(index: number, above: THREE.Vector3, width: number, sway = 0): Seat {
  const { x, drop, front, size, aside, ahead, turn } = SEATS[index]!;
  const at = above.clone().addScaledVector(UP, -HAT - drop * width).addScaledVector(FRONT, front * width);
  at.x += x * width;
  const axis = UP.clone().addScaledVector(FRONT, ahead).add(new THREE.Vector3(aside + sway, 0, 0)).normalize();
  const way = new THREE.Quaternion().setFromUnitVectors(THREE.Object3D.DEFAULT_UP, axis);
  return { at, way: way.multiply(new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, turn)), size: size * width };
}

function sprouted(age: number): { tall: number; wide: number } {
  const share = Math.min(1, age / SPROUTING);
  if (isCalm() || share === 1) return { tall: 1, wide: 1 };
  const tall = 1 - Math.exp(-6 * share) * Math.cos(2.4 * Math.PI * share);
  return { tall, wide: tall * (0.42 + 0.58 * share) };
}

export class Caps {
  readonly object: THREE.InstancedMesh;
  private readonly buds = new Map<number, Bud>();
  private readonly seen = new Set<number>();
  private shown = 0;

  constructor(enemies: number) {
    this.object = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ vertexColors: true }), enemies * EACH);
  }

  dress(shape: THREE.BufferGeometry): void {
    this.object.geometry.dispose();
    this.object.geometry = shape.clone();
  }

  hold({ id, spores }: Pick<Enemy, 'id' | 'spores'>, above: THREE.Vector3, width: number, time: number): void {
    if (!spores) return;
    const bud = this.buds.get(id) ?? { since: time + SOWN[spores.left > BRIEF ? 'power' : 'attack'], last: above.clone(), back: new THREE.Vector3() };
    this.buds.set(id, bud);
    this.seen.add(id);
    const step = above.clone().sub(bud.last).setY(0);
    if (step.length() > STILL) bud.back.lerp(step.setLength(-BACK), TURNING);
    bud.last.copy(above);
    const hat = above.clone().addScaledVector(bud.back, width);
    const left = Math.min(1, spores.left / LEAVING);
    for (let i = 0; i < EACH; i++) {
      const age = time - bud.since - i * NEXT;
      if (age <= 0) return;
      if (i === EACH - 1 && !(bud.isAlone ??= this.buds.size <= MANY)) return;
      const { at, way, size } = seatOf(i, hat, width, isCalm() ? 0 : SWAY * Math.sin(time * PACE + id + i * 2));
      const { tall, wide } = sprouted(age);
      this.object.setMatrixAt(this.shown++, placed.compose(at, way, new THREE.Vector3(wide, tall, wide).multiplyScalar(size * left)));
    }
  }

  count(): number {
    for (const id of this.buds.keys()) if (!this.seen.has(id)) this.buds.delete(id);
    this.seen.clear();
    const { shown } = this;
    this.shown = 0;
    return shown;
  }
}
