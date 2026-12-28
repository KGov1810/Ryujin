import { breedOf } from '@ryujin/sim';
import type { Battle, DragonId, Hex, Level } from '@ryujin/sim';
import * as THREE from 'three';
import { ringed } from './highlight.ts';
import type { Ring } from './highlight.ts';
import { hexToWorld } from './units.ts';

const SPOT = new THREE.Vector3(0, 0.02, -0.35);
const ROOM = 20;
const rings: readonly Ring[] = [[0, 0.85], [0.75, 0.8], [1.15, 0.4], [1.6, 0]];
const pale = new THREE.Color('#dfdafb');
const dark = new THREE.Color('#08070a');
const moonlit = new THREE.Color('#8288b8');

export const glows: Partial<Record<Level['biome'], Partial<Record<DragonId, THREE.Color>>>> = {
  volcano: { shikkoku: pale, kurayami: pale, kurogane: pale, dokunuma: pale, kazan: pale, ishigaki: dark },
  storm: { shikkoku: moonlit, kurayami: moonlit, kurogane: moonlit, kazan: moonlit },
};

export class Glows {
  readonly object = new THREE.InstancedMesh(ringed(rings, 40), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }), ROOM);

  constructor() {
    this.object.setColorAt(0, pale);
    this.object.count = 0;
    this.object.frustumCulled = false;
  }

  show({ level, dragons }: Battle, rise: (hex: Hex) => number): void {
    const { object } = this;
    const matrix = new THREE.Matrix4();
    object.count = 0;
    for (const { id, hex } of dragons) {
      const color = glows[level.biome]?.[breedOf(id)];
      if (!color) continue;
      object.setColorAt(object.count, color);
      object.setMatrixAt(object.count++, matrix.setPosition(hexToWorld(hex, rise(hex)).add(SPOT)));
    }
    object.instanceMatrix.needsUpdate = object.instanceColor!.needsUpdate = object.count > 0;
  }
}
