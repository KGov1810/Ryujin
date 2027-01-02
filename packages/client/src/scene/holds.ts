import type { Enemy } from '@ryujin/sim';
import * as THREE from 'three';
import { isCalm } from './motion.ts';

export type HoldKind = 'net' | 'clockhand';

interface Held {
  kind: HoldKind;
  wait: number;
  age: number;
  fallen: number;
  at: THREE.Vector3;
  width: number;
}

const shapes = { net: ['net'], clockhand: ['clockhand', 'rubble'] } as const satisfies Record<HoldKind, readonly string[]>;
type Shape = (typeof shapes)[HoldKind][number];

const FALL = 0.45;
const CLOSING = 0.22;
const NET = { height: 1.3, breadth: 1.3, lean: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.45) };
const HAND = 2.7;
const RUBBLE = 1.7;
const LEANS = [[-0.45, 0.2], [-0.3, 0.32], [-0.34, 0.12], [0.62, 0.2], [-0.28, 0.2]] as const;
const AHEAD = 0.34;
const QUIVER = { depth: 0.07, rate: 60, fade: 11 };
const UP = new THREE.Vector3(0, 1, 0);
const matrix = new THREE.Matrix4();
const turn = new THREE.Quaternion();
const size = new THREE.Vector3();
const way = new THREE.Vector3();
const foot = new THREE.Vector3();

const declarations = `
  #include <common>
  attribute float _glow;
  varying float vGlow;
`;

function matter(): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', declarations).replace('#include <begin_vertex>', '#include <begin_vertex>\n  vGlow = _glow;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, diffuseColor.rgb, vGlow);\n#include <opaque_fragment>');
  };
  return material;
}

export class Holds {
  readonly object = new THREE.Group();
  private readonly room: number;
  private readonly meshes = new Map<Shape, THREE.InstancedMesh>();
  private readonly held = new Map<number, Held>();

  constructor(room: number) {
    this.room = room;
  }

  dress(geometries: ReadonlyMap<string, THREE.BufferGeometry>): void {
    const material = matter();
    for (const shape of Object.values(shapes).flat()) {
      const geometry = geometries.get(shape);
      if (!geometry || this.meshes.has(shape)) continue;
      const mesh = Object.assign(new THREE.InstancedMesh(geometry, material, this.room), { name: shape, count: 0, visible: false, frustumCulled: false });
      this.meshes.set(shape, mesh);
      this.object.add(mesh);
    }
  }

  seize(id: number, kind: HoldKind, wait = 0): void {
    const held = this.held.get(id);
    if (held?.kind === kind && held.fallen < 0) return;
    this.held.set(id, { kind, wait, age: 0, fallen: -1, at: new THREE.Vector3(), width: 1 });
  }

  has(id: number, kind: HoldKind): boolean {
    const held = this.held.get(id);
    return held !== undefined && held.kind === kind && held.age >= held.wait && held.fallen < 0;
  }

  awaits(id: number): boolean {
    const held = this.held.get(id);
    return held !== undefined && held.age < held.wait;
  }

  hold({ id, stunTicks }: Pick<Enemy, 'id' | 'stunTicks'>, at: THREE.Vector3, width: number, elapsed: number): void {
    const held = this.held.get(id);
    if (!held) return;
    if (stunTicks > 0 && held.fallen < 0) {
      held.age += elapsed;
      held.at.copy(at);
      held.width = width;
    } else if (held.age < held.wait || held.age === 0) this.held.delete(id);
    else held.fallen = Math.max(held.fallen, 0);
  }

  commit(alive: ReadonlySet<number>, elapsed: number): void {
    const counts = new Map<Shape, number>();
    for (const [id, held] of this.held) {
      if (!alive.has(id)) held.fallen = Math.max(held.fallen, 0);
      if (held.fallen >= 0) held.fallen += elapsed;
      if (held.fallen > FALL || (held.fallen >= 0 && held.age < held.wait)) {
        this.held.delete(id);
        continue;
      }
      if (held.age < held.wait) continue;
      for (const shape of shapes[held.kind]) {
        const mesh = this.meshes.get(shape);
        const index = counts.get(shape) ?? 0;
        if (!mesh || index >= this.room) continue;
        mesh.setMatrixAt(index, poseOf(shape, id, held));
        counts.set(shape, index + 1);
      }
    }
    for (const [shape, mesh] of this.meshes) {
      mesh.count = counts.get(shape) ?? 0;
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  clear(): void {
    this.held.clear();
  }
}

export function plantedAt(id: number, at: THREE.Vector3, width: number): { foot: THREE.Vector3; way: THREE.Vector3; length: number } {
  const [x, z] = LEANS[id % LEANS.length]!;
  return { foot: at.clone().add(new THREE.Vector3(x < 0 ? 0.1 : -0.3, 0, AHEAD).multiplyScalar(width)), way: new THREE.Vector3(x, 1, -z).normalize(), length: HAND * Math.sqrt(width) };
}

function poseOf(shape: Shape, id: number, { age, wait, fallen, at, width }: Held): THREE.Matrix4 {
  const calm = isCalm();
  const drop = Math.max(0, fallen) / FALL;
  const since = age - wait;
  if (shape === 'net') {
    const closed = calm ? 1 : THREE.MathUtils.smoothstep(since, 0, CLOSING);
    const spread = (1 + 0.35 * (1 - closed) + 0.5 * drop) * NET.breadth * width;
    size.set(spread, NET.height * width * (0.12 + 0.88 * closed) * (1 - drop) + 0.001, spread);
    return matrix.compose(at, turn.setFromAxisAngle(UP, id * 2.4).premultiply(NET.lean), size);
  }
  const planted = plantedAt(id, at, width);
  foot.copy(planted.foot);
  if (shape === 'rubble') {
    size.set(RUBBLE * width, RUBBLE * width * (1 - drop * drop) + 0.001, RUBBLE * width);
    return matrix.compose(foot, turn.setFromAxisAngle(UP, id * 1.7), size.multiplyScalar(drop > 0.8 ? (1 - drop) * 5 + 0.001 : 1));
  }
  way.copy(planted.way);
  if (!calm) way.x += QUIVER.depth * Math.sin(since * QUIVER.rate) * Math.exp(-since * QUIVER.fade);
  if (drop > 0) way.lerp(new THREE.Vector3(way.x, 0.04, way.z + 0.2).normalize(), Math.min(1, drop * drop * 1.6));
  size.setScalar(planted.length * (drop > 0.75 ? (1 - drop) * 4 + 0.001 : 1));
  return matrix.compose(foot, turn.setFromUnitVectors(UP, way.normalize()), size);
}
