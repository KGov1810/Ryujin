import type { Battle, Hex } from '@ryujin/sim';
import * as THREE from 'three';
import { V, curvedCone, mesh, solid } from '../models/parts.ts';
import { bake } from './bake.ts';
import { around } from './casts/chance.ts';
import { FLIGHT, STEP } from './casts/kitsunebi.ts';
import { ringed } from './highlight.ts';
import type { Ring } from './highlight.ts';
import { isCalm } from './motion.ts';
import { hexToWorld } from './units.ts';

const ROOM = 80;
const HOVER = 0.3;
const APART = 0.34;
const GOLDEN_ANGLE = 2.4;
const KINDLING = 0.2;
const GLOW_HEIGHT = 0.04;
const TONGUES = [[0, 0, 0.5, 0.15], [0.085, 0.025, 0.34, 0.1], [-0.08, -0.03, 0.37, 0.1], [0.01, -0.085, 0.3, 0.09]] as const;
const rings: readonly Ring[] = [[0, 0.75], [0.35, 0.5], [0.75, 0]];

function fireShape(): THREE.BufferGeometry {
  const fire = new THREE.Group();
  const heart = mesh(new THREE.IcosahedronGeometry(0.15, 1), solid('#2f8cff'));
  fire.add(heart, ...TONGUES.map(([x, z, length, wide], i) => curvedCone(V(x, 0, z), V(x * 0.7, 1, z * 0.7), V(i % 2 ? 0.16 : -0.16, 0, -0.08), length, wide, '#2f8cff')));
  fire.add(curvedCone(V(0, -0.04, 0.1), V(0, 1, 0.12), V(-0.1, 0, 0), 0.34, 0.1, '#e6fbff'));
  return bake(fire).lit;
}

export class Foxfires {
  readonly object = new THREE.Group();
  private readonly fires = new THREE.InstancedMesh(fireShape(), new THREE.MeshBasicMaterial({ vertexColors: true }), ROOM);
  private readonly lights = new THREE.InstancedMesh(ringed(rings, 20), new THREE.MeshBasicMaterial({ color: '#5fc4ff', vertexColors: true, transparent: true, depthWrite: false }), ROOM);
  private readonly births = new Map<number, number>();

  constructor() {
    for (const part of [this.fires, this.lights]) Object.assign(part, { count: 0, frustumCulled: false });
    this.object.add(this.lights, this.fires);
  }

  update({ wisps }: Battle, time: number, rise: (hex: Hex) => number): void {
    const calm = isCalm();
    const lit = new Set(wisps.map(({ id }) => id));
    for (const id of this.births.keys()) if (!lit.has(id)) this.births.delete(id);
    const shown = wisps.slice(0, ROOM);
    let thrown = 0;
    shown.forEach(({ id, hex }, i) => {
      if (!this.births.has(id)) this.births.set(id, time + STEP * thrown++);
      const size = THREE.MathUtils.smoothstep(time - this.births.get(id)!, FLIGHT, FLIGHT + KINDLING);
      const at = hexToWorld(hex, rise(hex)).add(around(id * GOLDEN_ANGLE, APART, 0));
      const beat = calm ? 0 : Math.sin(time * 3.2 + id);
      const matrix = new THREE.Matrix4().makeScale(size, size * (1 + beat * 0.1), size);
      this.fires.setMatrixAt(i, matrix.setPosition(at.x, at.y + HOVER + beat * 0.07, at.z));
      this.lights.setMatrixAt(i, matrix.makeScale(size, 1, size).setPosition(at.x, at.y + GLOW_HEIGHT, at.z));
    });
    for (const part of [this.fires, this.lights]) {
      part.count = shown.length;
      part.instanceMatrix.needsUpdate = shown.length > 0;
    }
  }
}
