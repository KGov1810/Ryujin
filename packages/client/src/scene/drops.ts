import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V } from '../models/parts.ts';
import type { EnemyCrowd } from './enemies.ts';
import { painted, strut } from './glider.ts';
import { isCalm } from './motion.ts';

const CAPACITY = 12;
const GORES = 8;
const SHOULDERS = 1.05;
const LEAN = 0.45;
const TIPPED = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -LEAN);
const UP = V(0, Math.cos(LEAN), -Math.sin(LEAN));
const OPENING = 0.2;
const COLLAPSE = 0.45;
const STILL = 1.2;
const CREAM = '#f7ead0';
const RED = '#d2452f';

interface Canopy {
  at: THREE.Vector3 | null;
  age: number;
  landed: number;
}

function parachute(): THREE.BufferGeometry {
  const dome = new THREE.SphereGeometry(0.62, GORES * 2, 4, 0, Math.PI * 2, 0, Math.PI * 0.46).toNonIndexed().scale(1, 0.72, 1).translate(0, 0.42, 0);
  const position = dome.getAttribute('position');
  const colors: number[] = [];
  const middle = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 3) {
    middle.set(0, 0, 0);
    for (let corner = 0; corner < 3; corner++) middle.add(V(position.getX(i + corner), position.getY(i + corner), position.getZ(i + corner)));
    const gore = Math.floor(((Math.atan2(middle.x, middle.z) / Math.PI + 1) / 2) * GORES);
    const tone = new THREE.Color(gore % 2 ? RED : CREAM);
    for (let corner = 0; corner < 3; corner++) tone.toArray(colors, colors.length);
  }
  dome.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)).deleteAttribute('uv');
  const cords = Array.from({ length: GORES / 2 }, (_, i) => {
    const angle = ((i + 0.5) / (GORES / 2)) * Math.PI * 2;
    return strut(V(0, 0, 0), V(Math.sin(angle) * 0.6, 0.48, Math.cos(angle) * 0.6), 0.012, '#5a4a45');
  });
  return mergeGeometries([dome, painted(new THREE.SphereGeometry(0.06, 5, 3).translate(0, 0.88, 0), () => new THREE.Color('#e0a63c')), ...cords]);
}

export class Drops {
  readonly object = new THREE.InstancedMesh(parachute(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), CAPACITY);
  private readonly crowd: EnemyCrowd;
  private readonly canopies = new Map<number, Canopy>();

  constructor(crowd: EnemyCrowd) {
    this.crowd = crowd;
    Object.assign(this.object, { count: 0, frustumCulled: false });
  }

  cast(soldier: number): void {
    this.canopies.set(soldier, { at: null, age: 0, landed: 0 });
  }

  clear(): void {
    this.canopies.clear();
    this.object.count = 0;
  }

  update(elapsed: number): void {
    const { object, crowd } = this;
    const calm = isCalm();
    const matrix = new THREE.Matrix4();
    object.count = 0;
    for (const [soldier, canopy] of this.canopies) {
      const at = calm ? crowd.placeOf(soldier) : crowd.fallOf(soldier);
      if (at) canopy.at = at.clone();
      if (calm || !at) canopy.landed += elapsed;
      canopy.age += elapsed;
      if (canopy.landed >= (calm ? STILL : COLLAPSE)) this.canopies.delete(soldier);
      else if (canopy.at && object.count < CAPACITY) object.setMatrixAt(object.count++, calm ? matrix.compose(canopy.at.clone().addScaledVector(UP, SHOULDERS), TIPPED, V(1, 1, 1)) : this.shape(matrix, canopy.at, canopy.age, canopy.landed / COLLAPSE));
    }
    object.instanceMatrix.needsUpdate = true;
  }

  private shape(matrix: THREE.Matrix4, at: THREE.Vector3, age: number, folded: number): THREE.Matrix4 {
    const opened = THREE.MathUtils.smoothstep(age, 0, OPENING);
    const width = (0.3 + 0.7 * opened) * (1 + folded * 0.3) * (1 - folded ** 4);
    return matrix.compose(at.clone().addScaledVector(UP, SHOULDERS * (1 - folded ** 2)), TIPPED, V(width, Math.max(0.05, opened * (1 - folded)), width));
  }
}
