import { TICKS_PER_SECOND } from '@ryujin/sim';
import type { Battle, Hex } from '@ryujin/sim';
import * as THREE from 'three';
import { isCalm } from './motion.ts';
import { hexToWorld } from './units.ts';

const RADIUS = 2.1;
const FADE = 0.35;
const OPACITY = 0.34;
const RISE = 3;

export class Ward {
  readonly object = new THREE.Mesh(new THREE.IcosahedronGeometry(RADIUS, 2), new THREE.MeshBasicMaterial({ color: '#9dffe0', transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  private readonly lines = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(RADIUS, 1)), new THREE.LineBasicMaterial({ color: '#e2fff6', transparent: true, depthWrite: false, fog: false }));
  private grown = 0;

  constructor() {
    this.object.visible = false;
    this.object.renderOrder = 4;
    this.object.add(this.lines);
  }

  update({ ward, level }: Battle, elapsed: number, time: number, rise: (hex: Hex) => number): void {
    const left = ward / TICKS_PER_SECOND;
    this.grown = ward > 0 ? Math.min(1, this.grown + elapsed * RISE) : 0;
    this.object.visible = ward > 0;
    if (ward === 0) return;
    const shrine = level.path[level.path.length - 1]!;
    const shown = this.grown * Math.min(1, left / FADE);
    const beat = isCalm() ? 0 : Math.sin(time * 5) * 0.12;
    this.object.position.copy(hexToWorld(shrine, rise(shrine)));
    this.object.scale.setScalar(0.6 + 0.4 * this.grown);
    this.object.rotation.y = isCalm() ? 0 : time * 0.3;
    this.object.material.opacity = OPACITY * shown * (1 + beat);
    this.lines.material.opacity = 0.7 * shown;
  }
}
