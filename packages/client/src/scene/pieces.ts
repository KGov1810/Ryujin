import * as THREE from 'three';
import { isCalm } from './motion.ts';
import { castFrom, shadeMaterial } from './shade.ts';

export const pieceShapes = ['column', 'block', 'tile', 'tower', 'mushroom', 'toadstool', 'bubble', 'blossom', 'spirit', 'leaf', 'lotus', 'thorn', 'grave', 'hand', 'crow', 'reaper', 'scythe', 'star', 'coral', 'starfish', 'volcano', 'sun', 'moon', 'eye', 'icecube', 'tuft', 'palm', 'skeleton', 'lip', 'swallow', 'plate', 'slab', 'peel', 'feather', 'firefly', 'foxfire', 'needle', 'pane', 'fang', 'talisman', 'plume', 'redcap', 'net', 'worm', 'petal', 'koban', 'coin', 'clockhand', 'gear', 'rubble', 'ember', 'bolt', 'drop'] as const;

export type PieceShape = (typeof pieceShapes)[number];

export interface Tilt {
  from: number;
  to?: number;
  start?: number;
  end?: number;
}

export interface PieceStyle {
  size: number | THREE.Vector3;
  span: number;
  turn?: number;
  way?: THREE.Quaternion;
  tilt?: Tilt;
  tint?: string | THREE.Color;
  rise?: number;
  fall?: number;
  from?: THREE.Vector3;
  sway?: number;
  stays?: () => boolean;
}

interface Troop {
  mesh: THREE.InstancedMesh<THREE.BufferGeometry>;
  starts: number[];
  ends: number[];
  stays: PieceStyle['stays'][];
}

const CAPACITY = 160;
const GLASS_ORDER = 3;
const SHARE = 0.15;
const SMALLEST = 0.001;
const ARC = 0.3;
const STEEP = 0.5;
const LEVEL = 0;
const UPRIGHT: Tilt = { from: 0 };
const fields = { aLife: 4, aPath: 4, aSway: 4, aTilt: 4 } as const;
const glassy: ReadonlySet<PieceShape> = new Set(['bubble', 'icecube']);
const light: ReadonlySet<PieceShape> = new Set(['leaf', 'blossom', 'star', 'starfish', 'tuft', 'bubble', 'icecube', 'peel', 'feather', 'firefly', 'foxfire', 'needle', 'talisman', 'plume', 'redcap', 'net', 'worm', 'petal', 'koban', 'coin', 'ember', 'bolt', 'drop']);
const tumbling: ReadonlySet<PieceShape> = new Set(['block', 'tile', 'leaf', 'star', 'plate', 'slab', 'peel', 'feather', 'pane', 'koban', 'coin']);
const spinning: ReadonlySet<PieceShape> = new Set(['scythe', 'gear']);
const flapping: ReadonlySet<PieceShape> = new Set(['crow', 'swallow', 'firefly']);
const warmUps = ['column', 'bubble'] as const satisfies readonly PieceShape[];

export const growth = `
  float growth(float age, float rise, float fall) {
    float up = clamp(age / max(rise, 0.0001), 0.0, 1.0) - 1.0;
    float down = clamp((1.0 - age) / max(fall, 0.0001), 0.0, 1.0);
    return (1.0 + 2.2 * up * up * up + 1.2 * up * up) * down * down * (3.0 - 2.0 * down);
  }
`;

const declarations = `
  attribute float _glow;
  attribute vec4 aLife;
  attribute vec4 aPath;
  attribute vec4 aSway;
  attribute vec4 aTilt;
  uniform float uTime;
  varying float vGlow;
  ${growth}
  mat3 rolled(float angle) {
    float c = cos(angle);
    float s = sin(angle);
    return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0) * mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c);
  }
  mat3 swept(float angle) {
    float c = cos(angle);
    float s = sin(angle);
    return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
  }
  mat3 tilted(float angle) {
    float c = cos(angle);
    float s = sin(angle);
    return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c);
  }
`;

const posing = `
  float age = (uTime - aLife.x) / aLife.y;
  float flight = clamp(age / max(aLife.z, 0.0001), 0.0, 1.0);
  float left = 1.0 - flight * (0.4 + 0.6 * flight);
  float isFlying = dot(aPath, aPath) > 0.0 ? 1.0 : 0.0;
  vec3 stretch = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  mat3 turned = swept(aSway.z * smoothstep(aLife.z, 1.0 - aLife.w, age)) * rolled(aSway.w * isFlying * left) * tilted(mix(aTilt.x, aTilt.y, smoothstep(aTilt.z, aTilt.w, age)));
`;

const turning = `
  #include <beginnormal_vertex>
  ${posing}
  objectNormal = stretch * (turned * (objectNormal / stretch));
`;

const swaying = `
  float phase = instanceMatrix[3].x * 3.7 + instanceMatrix[3].z * 2.3;
  transformed.xz += position.y * aSway.x * vec2(sin(uTime * 2.6 + phase), 0.5 * sin(uTime * 1.9 + phase));
  transformed.y += abs(position.x) * aSway.y * sin(uTime * 17.0 + phase);
  vec3 middle = vec3(0.0, 0.5 * step(0.0001, aSway.w), 0.0);
  transformed = (turned * ((transformed - middle) * stretch)) / stretch + middle;
  transformed = transformed * growth(age, aLife.z * mix(1.0, 0.3, isFlying), aLife.w) + aPath.xyz * left + vec3(0.0, aPath.w * 4.0 * left * (1.0 - left), 0.0);
`;

const moving = `
  #include <begin_vertex>
  ${swaying}
  vGlow = _glow;
`;

const casting = `
  ${declarations}
  void main() {
    ${posing}
    vec3 transformed = position;
    ${swaying}
    gl_Position = shaded((instanceMatrix * vec4(transformed, 1.0)).xyz, min(instanceMatrix[3].y, ${LEVEL.toFixed(1)}));
  }
`;

const shining = `
  outgoingLight = mix(outgoingLight, diffuseColor.rgb, vGlow);
  #ifndef OPAQUE
    diffuseColor.a = mix(diffuseColor.a, 1.0, pow(max(0.0, 1.0 - abs(dot(normal, normalize(vViewPosition)))), 3.0));
  #endif
  #include <opaque_fragment>
`;

function matter(time: { value: number }, isGlass: boolean): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, ...(isGlass ? { transparent: true, depthWrite: false } : { side: THREE.DoubleSide }) });
  material.onBeforeCompile = (shader) => {
    shader.uniforms['uTime'] = time;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${declarations}`)
      .replace('#include <beginnormal_vertex>', turning)
      .replace('#include <begin_vertex>', moving);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;')
      .replace('#include <opaque_fragment>', shining);
  };
  return material;
}

export class Pieces {
  readonly object = new THREE.Group();
  private readonly time = { value: 0 };
  private readonly solid = matter(this.time, false);
  private readonly glass = matter(this.time, true);
  private readonly shade = shadeMaterial(casting, { uTime: this.time });
  private readonly troops = new Map<PieceShape, Troop>();
  private geometries: ReadonlyMap<string, THREE.BufferGeometry> = new Map();
  private isWarmingUp = false;

  constructor() {
    this.object.visible = false;
  }

  fill(geometries: ReadonlyMap<string, THREE.BufferGeometry>): void {
    this.geometries = geometries;
    for (const shape of warmUps) {
      const troop = this.troopOf(shape);
      if (troop) troop.mesh.visible = true;
    }
    this.isWarmingUp = true;
    this.object.visible = true;
  }

  show(shape: PieceShape, at: THREE.Vector3, { size, span, turn = 0, way, tilt = UPRIGHT, tint = '#ffffff', rise = SHARE, fall = SHARE, from, sway = 0, stays }: PieceStyle): void {
    const troop = this.troopOf(shape);
    if (!troop) return;
    const { mesh, starts, ends } = troop;
    const now = this.time.value;
    const isStill = isCalm();
    const index = this.placeIn(troop);
    starts[index] = now;
    ends[index] = now + span;
    troop.stays[index] = stays;
    const stance = way ?? new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Number.isFinite(turn) ? turn : 0);
    const scale = (typeof size === 'number' ? new THREE.Vector3(size, size, size) : size.clone()).max(new THREE.Vector3(SMALLEST, SMALLEST, SMALLEST));
    mesh.setMatrixAt(index, new THREE.Matrix4().compose(at, stance, scale));
    mesh.setColorAt(index, new THREE.Color(tint));
    const path = from && !isStill ? from.clone().sub(at) : new THREE.Vector3();
    const lift = way ? 0 : Math.max(0, ARC * Math.hypot(path.x, path.z) - STEEP * Math.abs(path.y));
    const move = isStill ? 0 : sway;
    this.write(mesh.geometry.getAttribute('aLife'), index, [now, span, rise, fall]);
    this.write(mesh.geometry.getAttribute('aPath'), index, [...path.applyQuaternion(stance.clone().invert()).divide(scale).toArray(), lift / scale.y]);
    this.write(mesh.geometry.getAttribute('aSway'), index, [...(flapping.has(shape) ? [0, move, 0] : spinning.has(shape) ? [0, 0, move] : [move, 0, 0]), path.lengthSq() > 0 && tumbling.has(shape) && !way ? 5 : 0]);
    const { from: first, to: last = 0, start = 0, end = rise } = tilt;
    this.write(mesh.geometry.getAttribute('aTilt'), index, [isStill ? last : first, last, start, Math.max(end, start + SMALLEST)]);
    for (const attribute of [mesh.instanceMatrix, mesh.instanceColor!]) this.send(attribute, index);
    mesh.count = Math.max(mesh.count, index + 1);
    mesh.visible = true;
    this.object.visible = true;
  }

  update(elapsed: number): void {
    this.time.value += elapsed;
    if (this.isWarmingUp) {
      this.isWarmingUp = false;
      return;
    }
    if (!this.object.visible) return;
    this.object.visible = false;
    for (const troop of this.troops.values()) {
      const { mesh, starts, ends } = troop;
      if (!mesh.visible) continue;
      this.dismiss(troop);
      if (ends.some((end) => end > this.time.value)) {
        this.object.visible = true;
        continue;
      }
      mesh.visible = false;
      mesh.count = starts.length = ends.length = 0;
    }
  }

  clear(): void {
    if (this.isWarmingUp) return;
    this.object.visible = false;
    for (const { mesh, starts, ends } of this.troops.values()) {
      mesh.visible = false;
      mesh.count = starts.length = ends.length = 0;
    }
  }

  private dismiss({ mesh, starts, ends, stays }: Troop): void {
    ends.forEach((end, index) => {
      if (end <= this.time.value || (stays[index]?.() ?? true)) return;
      const life = mesh.geometry.getAttribute('aLife') as THREE.InstancedBufferAttribute;
      life.setX(index, 2 * starts[index]! - end);
      this.send(life, index);
      ends[index] = this.time.value;
    });
  }

  private placeIn({ starts, ends }: Troop): number {
    const free = ends.findIndex((end) => end <= this.time.value);
    if (free >= 0) return free;
    return ends.length < CAPACITY ? ends.length : starts.indexOf(Math.min(...starts));
  }

  private troopOf(shape: PieceShape): Troop | undefined {
    const known = this.troops.get(shape);
    const source = this.geometries.get(shape);
    if (known || !source) return known;
    const geometry = new THREE.BufferGeometry().setIndex(source.getIndex());
    for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);
    for (const [name, size] of Object.entries(fields)) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * size), size).setUsage(THREE.DynamicDrawUsage));
    const mesh = new THREE.InstancedMesh(geometry, glassy.has(shape) ? this.glass : this.solid, CAPACITY);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 3), 3).setUsage(THREE.DynamicDrawUsage);
    mesh.name = shape;
    if (glassy.has(shape)) mesh.renderOrder = GLASS_ORDER;
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
    if (!light.has(shape)) castFrom(mesh, this.shade);
    this.object.add(mesh);
    const troop: Troop = { mesh, starts: [], ends: [], stays: [] };
    this.troops.set(shape, troop);
    return troop;
  }

  private write(attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, index: number, values: readonly number[]): void {
    const own = attribute as THREE.InstancedBufferAttribute;
    own.set(values, index * own.itemSize);
    this.send(own, index);
  }

  private send(attribute: THREE.InstancedBufferAttribute, index: number): void {
    attribute.addUpdateRange(index * attribute.itemSize, attribute.itemSize);
    attribute.needsUpdate = true;
  }
}
