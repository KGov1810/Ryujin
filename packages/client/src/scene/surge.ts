import { enemyPosition, TICKS_PER_SECOND } from '@ryujin/sim';
import type { Battle, Enemy } from '@ryujin/sim';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Setting, Weather } from './biomes.ts';
import { around, between, FULL_TURN, pick } from './casts/chance.ts';
import type { Effects } from './effects.ts';
import { approach, createGround, PATH_LEVEL, smooth } from './ground.ts';
import { isCalm } from './motion.ts';
import { hexToWorld, toWorld } from './units.ts';
import { bubbleOf } from './vials.ts';

const WARNING = { from: 4, to: 1.2 };
const SWELL = 0.5;
const EBB = 1.4;
const REACH = 0.98;
const RINGS = 6;
const SIDES = 24;
const LIFT = 0.03;
const NEARER = 0.14;
const BUBBLES = 8;
const CROWNS = 6;
const CROWN = { span: 0.65, sides: 24, rings: 3 };
const DROPS = ['#f4f1da', '#bfe3d2', '#8d6a4a'] as const;

const whirlVertex = `
  attribute float aBubble;
  uniform float uTurn;
  uniform float uPower;
  varying vec3 vSpot;
  varying vec3 vFacing;
  varying float vKind;

  float luck(float n) {
    return fract(sin(n * 12.9898) * 43758.5453);
  }

  void main() {
    vSpot = position;
    vFacing = normalize(normalMatrix * position);
    vKind = aBubble;
    vec3 at = position;
    if (aBubble > 0.5) {
      float beat = uTurn * (0.4 + 0.25 * luck(aBubble)) + luck(aBubble + 9.0);
      float age = fract(beat);
      float turn = 6.2832 * (aBubble / ${BUBBLES}.0 + 0.1 * luck(aBubble + floor(beat) * 3.0));
      float away = (0.24 + 0.4 * luck(aBubble + floor(beat) * 7.0)) * (1.0 + 0.2 * uPower);
      float size = (0.05 + 0.05 * luck(aBubble + 5.0)) * (1.0 + 0.8 * uPower) * smoothstep(0.0, 0.5, age);
      vKind = 1.0 + smoothstep(0.92, 1.0, age);
      at = position * size + vec3(cos(turn) * away, ${(PATH_LEVEL + LIFT).toFixed(2)} + size * 0.4 + 0.3 * uPower * age * age, sin(turn) * away);
    }
    vec4 seen = modelViewMatrix * vec4(at, 1.0);
    vec4 nearer = projectionMatrix * (seen + vec4(0.0, 0.0, ${NEARER}, 0.0));
    gl_Position = projectionMatrix * seen;
    gl_Position.z = nearer.z / nearer.w * gl_Position.w;
  }
`;

const whirlFragment = `
  uniform float uTurn;
  uniform float uPower;
  varying vec3 vSpot;
  varying vec3 vFacing;
  varying float vKind;

  void main() {
    if (vKind > 0.5) {
      float rim = pow(1.0 - abs(vFacing.z), 1.6);
      float shine = smoothstep(0.84, 0.94, dot(normalize(vFacing), normalize(vec3(-0.45, 0.6, 0.65))));
      float light = clamp(rim + shine, 0.0, 1.0);
      gl_FragColor = vec4(mix(vec3(0.36, 0.25, 0.17), vec3(0.96, 0.95, 0.84), light), (0.6 + 0.4 * light) * (2.0 - vKind));
      return;
    }
    float far = length(vSpot.xz);
    float turn = atan(vSpot.z, vSpot.x);
    float edge = 0.72 + 0.2 * uPower + 0.03 * sin(turn * 3.0 + uTurn) + 0.02 * sin(turn * 7.0 - uTurn * 1.6);
    float body = edge - far;
    if (body < 0.0) discard;
    float inner = far / edge;
    float hole = 0.3 + 0.08 * uPower;
    float wind = turn * 3.0 + uTurn * 3.0 + 7.5 * pow(inner, 0.55);
    float arm = 0.5 + 0.5 * sin(wind);
    float thread = 0.5 + 0.5 * sin(wind * 2.0 + 1.3 + 3.0 * inner);
    vec3 color = mix(vec3(0.17, 0.11, 0.08), vec3(0.42, 0.29, 0.2), smoothstep(0.15, 0.8, arm) * smoothstep(hole, 0.8, inner));
    float foam = smoothstep(0.86 - 0.14 * uPower, 0.97, arm) * smoothstep(hole, hole + 0.2, inner);
    foam = max(foam, 0.45 * smoothstep(0.93, 1.0, thread) * smoothstep(hole + 0.1, 0.7, inner));
    float ripple = fract(inner * 1.6 - uTurn * 0.32);
    foam = max(foam, 0.8 * uPower * smoothstep(0.72, 0.95, ripple) * smoothstep(1.0, 0.96, ripple) * smoothstep(hole, 0.6, inner));
    float torn = 0.5 + 0.28 * sin(turn * 5.0 + uTurn * 1.3) + 0.22 * sin(turn * 11.0 - uTurn * 2.1);
    foam = max(foam, (0.45 + 0.45 * uPower) * smoothstep(0.03 + 0.09 * torn, 0.02 + 0.05 * torn, body) * smoothstep(0.0, 0.03, body));
    color = mix(color, vec3(0.03, 0.03, 0.04), smoothstep(hole + 0.1, hole - 0.08, inner));
    color = mix(color, mix(vec3(0.8, 0.77, 0.63), vec3(0.97, 0.98, 0.88), uPower), foam);
    gl_FragColor = vec4(color, smoothstep(0.0, 0.03, body) * 0.97);
  }
`;

const crownVertex = `
  attribute vec2 aCrown;
  varying vec2 vSpot;
  varying vec2 vCrown;
  void main() {
    float turn = position.x * 6.2832;
    float t = aCrown.x;
    float tall = 1.25 * sin(3.1416 * pow(t, 0.6));
    float wide = 0.3 + 0.3 * sqrt(t) + position.y * position.y * (0.14 + 0.36 * t);
    vSpot = vec2(turn, position.y);
    vCrown = aCrown;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(sin(turn) * wide, position.y * tall, cos(turn) * wide, 1.0);
  }
`;

const crownFragment = `
  varying vec2 vSpot;
  varying vec2 vCrown;
  void main() {
    float top = 0.6 + 0.2 * sin(vSpot.x * 9.0 + vCrown.y) + 0.16 * sin(vSpot.x * 5.0 - vCrown.y * 2.0);
    float left = top - vSpot.y;
    float streak = 0.5 + 0.5 * sin(vSpot.x * 18.0 + vCrown.y * 3.0);
    float foam = max(smoothstep(0.3, 0.04, left), 0.5 * streak * smoothstep(0.1, 0.5, vSpot.y));
    vec3 color = mix(mix(vec3(0.33, 0.24, 0.17), vec3(0.42, 0.68, 0.64), smoothstep(0.0, 0.5, vSpot.y)), vec3(0.97, 0.99, 0.92), foam);
    float alpha = smoothstep(0.0, 0.08, left) * (0.5 + 0.45 * foam) * smoothstep(1.0, 0.6, vCrown.x);
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(color, alpha);
  }
`;

function whirlShape(height: (x: number, z: number) => number): THREE.BufferGeometry {
  const disc = new THREE.RingGeometry(0, REACH, SIDES, RINGS).rotateX(-Math.PI / 2);
  const position = disc.getAttribute('position');
  for (let i = 0; i < position.count; i++) position.setY(i, height(position.getX(i), position.getZ(i)) + LIFT);
  return mergeGeometries([bubbleOf(disc, 0), ...Array.from({ length: BUBBLES }, (_, i) => bubbleOf(new THREE.SphereGeometry(1, 10, 7), i + 1))]);
}

function secondsToSurge({ spawns, spawned, tick, ahead }: Battle, alpha: number): number {
  const next = spawns.find(({ progress }, i) => i >= spawned && progress > 0);
  return next ? Math.max(0, next.tick - ahead - tick - alpha) / TICKS_PER_SECOND : Infinity;
}

const surfaced = ({ spawns }: Battle, { id }: Enemy): boolean => (spawns[id - 1]?.progress ?? 0) > 0;

class Surge implements Weather {
  readonly object = new THREE.Group();
  private readonly effects: Effects;
  private readonly state = { uTurn: { value: 0 }, uPower: { value: 0 } };
  private readonly crowns = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1, CROWN.sides, CROWN.rings).translate(0.5, 0.5, 0).setAttribute('aCrown', new THREE.InstancedBufferAttribute(new Float32Array(CROWNS * 2), 2)),
    new THREE.ShaderMaterial({ vertexShader: crownVertex, fragmentShader: crownFragment, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    CROWNS,
  );
  private splashes: { at: THREE.Vector3; age: number; seed: number }[] = [];
  private known = 0;

  constructor({ level, effects }: Setting) {
    this.effects = effects;
    const at = hexToWorld(level.spring!);
    const { height } = createGround(level, 0);
    const whirl = new THREE.Mesh(whirlShape((x, z) => height(at.x + x, at.z + z)), new THREE.ShaderMaterial({ uniforms: this.state, vertexShader: whirlVertex, fragmentShader: whirlFragment, transparent: true, depthWrite: false }));
    whirl.position.copy(at);
    whirl.renderOrder = 0.4;
    this.crowns.count = 0;
    this.crowns.frustumCulled = false;
    this.object.add(whirl, this.crowns);
  }

  clear(): void {
    this.state.uPower.value = this.known = this.crowns.count = 0;
    this.splashes = [];
  }

  update(battle: Battle, alpha: number, elapsed: number): void {
    const calm = isCalm();
    const { uTurn, uPower } = this.state;
    const wanted = 1 - smooth(WARNING.to, WARNING.from, secondsToSurge(battle, alpha));
    uPower.value = calm ? wanted : approach(uPower.value, wanted, elapsed / (wanted > uPower.value ? SWELL : EBB));
    uTurn.value = calm ? 0 : uTurn.value + elapsed * (0.8 + 2.2 * uPower.value);
    for (const enemy of battle.enemies) if (enemy.id > this.known && surfaced(battle, enemy)) this.splash(toWorld(enemyPosition(battle.level, enemy.progress, enemy.route), PATH_LEVEL));
    this.known = battle.spawned;
    this.settle(elapsed);
  }

  private splash(at: THREE.Vector3): void {
    if (isCalm()) return;
    if (this.splashes.length === CROWNS) this.splashes.shift();
    this.splashes.push({ at, age: 0, seed: between(0, FULL_TURN) });
    const { effects } = this;
    effects.several(12, (share) => effects.sparks.emit({ look: 'drop', at: at.clone().setY(at.y + 0.2), velocity: around(share * FULL_TURN, between(0.9, 2), between(2.6, 4.6)), color: pick(DROPS), size: between(0.09, 0.16), span: between(0.5, 0.8), gravity: 9 }));
  }

  private settle(elapsed: number): void {
    for (const splash of this.splashes) splash.age += elapsed / CROWN.span;
    this.splashes = this.splashes.filter(({ age }) => age < 1);
    const state = this.crowns.geometry.getAttribute('aCrown');
    this.splashes.forEach(({ at, age, seed }, i) => {
      this.crowns.setMatrixAt(i, new THREE.Matrix4().makeTranslation(at));
      state.setXY(i, age, seed);
    });
    this.crowns.count = this.splashes.length;
    if (this.crowns.count > 0) state.needsUpdate = this.crowns.instanceMatrix.needsUpdate = true;
  }
}

export const surge = (setting: Setting): Weather => (setting.level.spring ? new Surge(setting) : { object: new THREE.Group(), update: () => undefined });
