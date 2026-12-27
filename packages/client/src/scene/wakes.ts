import type { Battle } from '@ryujin/sim';
import * as THREE from 'three';
import { around, between, FULL_TURN } from './casts/chance.ts';
import { depthOf } from './diver.ts';
import type { Effects } from './effects.ts';
import type { EnemyCrowd } from './enemies.ts';
import { PATH_LEVEL } from './ground.ts';
import { paint } from './marsh.ts';
import { isCalm } from './motion.ts';

const CAPACITY = 60;
const RADIUS = 0.98;
const LIFT = 0.03;
const DOWN = 0.5;

const vertexShader = `
  attribute vec2 aState;
  varying vec2 vSpot;
  varying vec2 vState;
  void main() {
    vSpot = position.xz;
    vState = aState;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = `
  uniform float uTime;
  varying vec2 vSpot;
  varying vec2 vState;
  void main() {
    float turn = atan(vSpot.y, vSpot.x);
    float seed = vState.y * 6.2832;
    float far = length(vSpot) * (1.0 + 0.05 * sin(turn * 3.0 + seed) + 0.035 * sin(turn * 5.0 - seed * 2.0 + uTime * 0.8));
    float reach = 0.35 + 0.65 * vState.x;
    float pool = smoothstep(0.62 * reach, 0.58 * reach, far);
    float wet = smoothstep(0.98 * reach, 0.8 * reach, far);
    if (wet < 0.01) discard;
    float ring = smoothstep(0.62, 0.95, sin(far * 13.0 - uTime * 5.0 + seed)) * smoothstep(0.1, 0.3, far);
    float rim = smoothstep(0.05, 0.015, abs(far - 0.59 * reach));
    float bubbles = 0.0;
    for (int i = 0; i < 5; i++) {
      float life = fract(uTime * (0.5 + 0.09 * float(i)) + float(i) * 0.37 + vState.y);
      float way = seed + float(i) * 1.2566 + 0.5;
      float gap = length(vSpot - vec2(cos(way), sin(way)) * (0.33 + 0.1 * sin(float(i) * 5.0))) - 0.1 * life;
      bubbles = max(bubbles, smoothstep(0.03, 0.0, abs(gap)) * step(life, 0.92) + smoothstep(0.0, -0.05, gap) * 0.35);
    }
    vec3 water = mix(${paint('#1a9db4')}, ${paint('#6fe3df')}, smoothstep(0.1, 0.6, far));
    water = mix(water, ${paint('#ffffff')}, max(ring * 0.6, max(rim, bubbles)));
    gl_FragColor = vec4(mix(${paint('#8a6a5c')}, water, max(pool, rim)), mix(0.42 * wet, 0.92, max(pool, rim)) * smoothstep(0.0, 0.25, vState.x));
    #include <colorspace_fragment>
  }
`;

export class Wakes {
  readonly object: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly effects: Effects;
  private readonly crowd: EnemyCrowd;
  private readonly under = new Set<number>();
  private readonly matrix = new THREE.Matrix4();

  constructor(effects: Effects, crowd: EnemyCrowd) {
    this.effects = effects;
    this.crowd = crowd;
    const quad = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    quad.setAttribute('aState', new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 2), 2));
    const material = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 } }, vertexShader, fragmentShader, transparent: true, depthWrite: false });
    this.object = Object.assign(new THREE.InstancedMesh(quad, material, CAPACITY), { frustumCulled: false, renderOrder: -0.4, count: 0 });
  }

  update({ enemies, tick }: Battle, alpha: number, time: number): void {
    const { object, matrix, under } = this;
    object.material.uniforms['uTime']!.value = isCalm() ? 0 : time;
    object.count = 0;
    const state = object.geometry.getAttribute('aState');
    for (const enemy of enemies) {
      const depth = depthOf(enemy, tick + alpha);
      const at = depth > 0 || under.has(enemy.id) ? this.crowd.originOf(enemy.id) : undefined;
      if (!at) continue;
      if (depth > DOWN !== under.has(enemy.id)) this.splash(at);
      if (depth > DOWN) under.add(enemy.id);
      else under.delete(enemy.id);
      if (depth === 0 || object.count === CAPACITY) continue;
      state.setXY(object.count, depth, (enemy.id * 0.381) % 1);
      object.setMatrixAt(object.count++, matrix.makeScale(RADIUS, 1, RADIUS).setPosition(at.x, PATH_LEVEL + LIFT, at.z));
    }
    if (object.count > 0) state.needsUpdate = object.instanceMatrix.needsUpdate = true;
  }

  clear(): void {
    this.object.count = 0;
    this.under.clear();
  }

  private splash({ x, z }: THREE.Vector3): void {
    if (isCalm()) return;
    const { effects } = this;
    const at = new THREE.Vector3(x, PATH_LEVEL + 0.1, z);
    effects.several(9, (share) => effects.sparks.emit({ look: 'drop', at: at.clone().add(around(share * FULL_TURN, 0.2, 0)), velocity: around(share * FULL_TURN, between(0.6, 1.3), between(2, 3.4)), color: '#a8f3f0', size: between(0.12, 0.2), span: between(0.4, 0.6), gravity: 9 }));
  }
}
