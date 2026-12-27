import { TICKS_PER_SECOND } from '@ryujin/sim';
import type { Battle, DragonId, Hex } from '@ryujin/sim';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BREW, vial } from './apothecary.ts';
import { bake } from './bake.ts';
import { around, between, FULL_TURN, pick } from './casts/chance.ts';
import type { Effects } from './effects.ts';
import { isCalm } from './motion.ts';
import { hexToWorld } from './units.ts';

const CAPACITY = 20;
const BUBBLES = 7;
const FLIGHT = 0.68;
const ARC = 2.8;
const FLASK = 1.9;
const FLASH_HEIGHT = 0.9;
const TUMBLE = 9;
const LANDING_HEIGHT = 0.5;
const RADIUS = 1.02;
const ON_ROCK = 0.84;
const LIFT = 0.05;
const SPILLING = 0.3;
const DRYING = 0.5;
const SPLASH = { reach: 2.7, width: 2.05, grow: 0.28, hold: 1.5, ebb: 0.9, fade: 1.6 };
const DROPS = [BREW, '#f2a6ff', '#8f1fd0'] as const;

interface Flight {
  dragons: readonly DragonId[];
  cells: readonly THREE.Vector3[];
  from: THREE.Vector3;
  to: THREE.Vector3;
  age: number;
}

const vertexShader = `
  attribute float aBubble;
  attribute vec2 aState;
  uniform float uTime;
  varying vec3 vSpot;
  varying vec3 vFacing;
  varying vec3 vState;

  float luck(float n) {
    return fract(sin(n * 12.9898 + aState.y * 78.233) * 43758.5453);
  }

  void main() {
    vSpot = position;
    vFacing = normalize(normalMatrix * position);
    vState = vec3(aState, aBubble);
    vec3 at = position;
    if (aBubble > 0.5) {
      float beat = uTime * (0.3 + 0.16 * luck(aBubble)) + luck(aBubble + 9.0);
      float turn = 6.2832 * (aBubble / ${BUBBLES}.0 + 0.1 * luck(aBubble + floor(beat) * 3.0));
      float age = fract(beat);
      float away = 0.68 + 0.26 * luck(aBubble + floor(beat) * 7.0);
      float size = (0.1 + 0.1 * luck(aBubble + 5.0)) * smoothstep(0.0, 0.45, age) * (1.0 + 0.5 * smoothstep(0.94, 1.0, age));
      vState.z = 1.0 + smoothstep(0.94, 1.0, age);
      at = position * size + vec3(cos(turn) * away, 0.02 + 0.85 * smoothstep(0.4, 1.0, age) * smoothstep(0.4, 1.0, age), sin(turn) * away);
      at *= aState.x;
    } else at.xz *= 0.35 + 0.65 * aState.x;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(at, 1.0);
  }
`;

const fragmentShader = `
  uniform float uTime;
  varying vec3 vSpot;
  varying vec3 vFacing;
  varying vec3 vState;

  void main() {
    vec3 color;
    float alpha;
    if (vState.z > 0.5) {
      float rim = pow(1.0 - abs(vFacing.z), 2.0);
      float shine = smoothstep(0.86, 0.95, dot(normalize(vFacing), normalize(vec3(-0.45, 0.6, 0.65))));
      color = mix(vec3(0.72, 0.2, 0.95), vec3(1.0, 0.78, 1.0), clamp(rim * 1.3 + shine, 0.0, 1.0));
      alpha = (0.72 + 0.28 * max(rim, shine)) * (2.0 - vState.z);
    } else {
      float far = length(vSpot.xz);
      float turn = atan(vSpot.z, vSpot.x);
      float seed = vState.y * 6.2832;
      float edge = 0.84 + 0.07 * sin(turn * 3.0 + seed) + 0.05 * sin(turn * 5.0 - seed * 2.0) + 0.03 * sin(turn * 9.0 + seed * 3.0);
      float body = edge - far;
      vec2 p = vSpot.xz * 4.0 + seed;
      p += 0.8 * vec2(sin(p.y * 1.3 + uTime * 0.7), cos(p.x * 1.1 - uTime * 0.6));
      float swirl = 0.5 + 0.25 * sin(p.x * 1.7 + p.y) + 0.25 * sin(p.y * 1.9 - p.x * 0.8 + uTime * 0.5);
      color = mix(vec3(0.38, 0.06, 0.56), vec3(0.72, 0.16, 0.94), smoothstep(0.3, 0.72, swirl));
      color = mix(color, vec3(0.97, 0.66, 1.0), smoothstep(0.09, 0.05, body) * smoothstep(0.0, 0.03, body) * 0.9 + smoothstep(0.74, 0.8, swirl) * 0.45);
      alpha = smoothstep(0.0, 0.025, body) * 0.88 * smoothstep(0.0, 0.3, vState.x);
    }
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(color, alpha);
  }
`;

export function bubbleOf(shape: THREE.BufferGeometry, bubble: number): THREE.BufferGeometry {
  for (const name of ['normal', 'uv']) shape.deleteAttribute(name);
  return shape.setAttribute('aBubble', new THREE.Float32BufferAttribute(new Float32Array(shape.getAttribute('position').count).fill(bubble), 1));
}

function puddleShape(): THREE.BufferGeometry {
  const shape = mergeGeometries([bubbleOf(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), 0), ...Array.from({ length: BUBBLES }, (_, i) => bubbleOf(new THREE.SphereGeometry(1, 8, 5), i + 1))]);
  return shape.setAttribute('aState', new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 2), 2));
}

export class Vials {
  readonly object = new THREE.Group();
  private readonly effects: Effects;
  private readonly time = { value: 0 };
  private readonly flask = new THREE.Mesh(bake(vial()).lit, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }));
  private readonly puddles = new THREE.InstancedMesh(puddleShape(), new THREE.ShaderMaterial({ uniforms: { uTime: this.time }, vertexShader, fragmentShader, transparent: true, depthWrite: false }), CAPACITY);
  private readonly soaked = new Map<DragonId, number>();
  private flight: Flight | null = null;

  constructor(effects: Effects) {
    this.effects = effects;
    this.puddles.count = 0;
    this.puddles.frustumCulled = false;
    this.flask.visible = false;
    this.flask.scale.setScalar(FLASK);
    this.object.add(this.flask, this.puddles);
  }

  has(dragon: DragonId): boolean {
    return this.soaked.has(dragon);
  }

  cast(dragons: readonly DragonId[], from: THREE.Vector3, cells: readonly THREE.Vector3[]): void {
    this.break();
    this.flight = { dragons, cells, from: from.clone(), to: cells[0]!.clone().setY(cells[0]!.y + LANDING_HEIGHT), age: 0 };
    this.effects.sparks.emit({ look: 'sun', at: from, color: DROPS[1], size: 3.6, span: 0.35 });
    if (isCalm()) this.break();
  }

  clear(): void {
    this.flight = null;
    this.flask.visible = false;
    this.puddles.count = 0;
    this.soaked.clear();
  }

  update({ dragons }: Battle, alpha: number, elapsed: number, time: number, rise: (hex: Hex) => number): void {
    this.time.value = isCalm() ? 0 : time;
    this.fly(elapsed);
    for (const id of this.soaked.keys()) if (!dragons.some((placed) => placed.id === id && placed.dulled > 0)) this.soaked.delete(id);
    this.puddles.count = 0;
    for (const { id, hex, dulled } of dragons) {
      if (dulled === 0 || (!this.soaked.has(id) && this.flight?.dragons.includes(id))) continue;
      const age = (this.soaked.get(id) ?? 0) + elapsed;
      this.soaked.set(id, age);
      this.lay(hexToWorld(hex, rise(hex) + LIFT), rise(hex) > 0 ? ON_ROCK : RADIUS, isCalm() ? 1 : Math.min(1, age / SPILLING, Math.max(0, dulled - alpha) / (DRYING * TICKS_PER_SECOND)));
    }
  }

  private lay(at: THREE.Vector3, radius: number, share: number): void {
    const { puddles } = this;
    if (puddles.count === CAPACITY) return;
    const state = puddles.geometry.getAttribute('aState');
    state.setXY(puddles.count, share, THREE.MathUtils.euclideanModulo(at.x * 0.37 + at.z * 0.71, 1));
    puddles.setMatrixAt(puddles.count++, new THREE.Matrix4().makeScale(radius, 1, radius).setPosition(at));
    state.needsUpdate = puddles.instanceMatrix.needsUpdate = true;
  }

  private fly(elapsed: number): void {
    if (!this.flight) return;
    const { from, to } = this.flight;
    this.flight.age += elapsed;
    const share = this.flight.age / FLIGHT;
    if (share >= 1) return this.break();
    this.flask.visible = true;
    this.flask.position.lerpVectors(from, to, share).setY(THREE.MathUtils.lerp(from.y, to.y, share) + Math.sin(share * Math.PI) * ARC);
    this.flask.rotation.set(share * TUMBLE, 0, share * TUMBLE * 0.4);
    if (elapsed === 0) return;
    this.effects.sparks.emit({ look: 'sun', at: this.flask.position, color: DROPS[1], size: 2.9, span: 0.18 });
    this.effects.sparks.emit({ look: 'drop', at: this.flask.position, color: pick(DROPS), size: 0.24, span: 0.55, gravity: 3 });
  }

  private break(): void {
    if (!this.flight) return;
    const { cells, to } = this.flight;
    this.flight = null;
    this.flask.visible = false;
    const { effects } = this;
    effects.spreads.cover('brew', cells, { from: cells[0]!, ...SPLASH });
    effects.sparks.emit({ look: 'sun', at: to.clone().setY(to.y + FLASH_HEIGHT), color: DROPS[1], size: 2.8, span: 0.4 });
    effects.several(18, (share) => effects.sparks.emit({ look: 'drop', at: to, velocity: around(share * FULL_TURN, between(1.8, 3.6), between(2, 3.6)), color: pick(DROPS), size: between(0.18, 0.32), span: between(0.5, 0.8), gravity: 8 }));
    effects.several(8, (share) => effects.sparks.emit({ look: 'shard', at: to, velocity: around(share * FULL_TURN, between(1.4, 2.8), between(1.2, 3)), color: '#e4fbff', size: 0.18, span: 0.5, gravity: 6 }));
  }
}
