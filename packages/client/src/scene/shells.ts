import { enemies } from '@ryujin/sim';
import type { Enemy } from '@ryujin/sim';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { isCalm } from './motion.ts';

const BEARINGS = [30, -30, 90, -90, 150, -150];
const PLATES = BEARINGS.length;
const WORN = 0;
const GONE = 1;
const COMING = -1;
const PARTING = 0.001;
const LEAVING = 0.65;
const ARRIVING = 0.85;
const RADIUS = 0.37;
const MIDDLE = 0.52;
const TILT = 0.24;
const BULGE = 0.08;
const OUTLINE = [[0, -0.3], [0.15, -0.17], [0.2, 0.1], [0.12, 0.27], [-0.12, 0.27], [-0.2, 0.1], [-0.15, -0.17]] as const;
const RIM = 0.76;
const DARK = '#241d33';
const FACET = '#6a5a90';
const EDGE = '#e6dcff';
const HOT = new THREE.Color('#ff7a1e');

interface Suit {
  hits: number;
  fits: number[];
}

function plate(slot: number): THREE.BufferGeometry {
  const place = new THREE.Matrix4()
    .makeRotationY((BEARINGS[slot]! * Math.PI) / 180)
    .multiply(new THREE.Matrix4().makeTranslation(0, MIDDLE, RADIUS))
    .multiply(new THREE.Matrix4().makeRotationX(-TILT));
  const positions: number[] = [];
  const colors: number[] = [];
  const add = (color: THREE.Color, ...corners: [number, number, number][]): void => {
    for (const corner of corners) {
      positions.push(...corner);
      color.toArray(colors, colors.length);
    }
  };
  OUTLINE.forEach(([x, y], i) => {
    const [nx, ny] = OUTLINE[(i + 1) % OUTLINE.length]!;
    const curved = (u: number, v: number, lift: number): [number, number, number] => [u, v, lift - u * u * 1.4];
    const [outer, next, inner, beside] = [curved(x, y, 0), curved(nx, ny, 0), curved(x * RIM, y * RIM, BULGE * 0.7), curved(nx * RIM, ny * RIM, BULGE * 0.7)];
    const tone = new THREE.Color(DARK).lerp(new THREE.Color(FACET), [0.1, 0.35, 0.75, 1, 0.8, 0.5, 0.2][i]!);
    add(tone, [0, 0.02, BULGE], inner, beside);
    add(new THREE.Color(EDGE), inner, outer, next, inner, next, beside);
  });
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)).setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)).applyMatrix4(place);
  geometry.computeVertexNormals();
  const core = new THREE.Vector3(0, 0, 0).applyMatrix4(place);
  const repeated = (values: number[]): THREE.Float32BufferAttribute => new THREE.Float32BufferAttribute(Array.from({ length: positions.length / 3 }, () => values).flat(), 3);
  const pick = (half: number): number[] => [0, 1, 2].map((i) => (half * 3 + i === slot ? 1 : 0));
  return geometry.setAttribute('core', repeated(core.toArray())).setAttribute('slot0', repeated(pick(0))).setAttribute('slot1', repeated(pick(1)));
}

const fitting = `
  attribute vec3 core;
  attribute vec3 slot0;
  attribute vec3 slot1;
  attribute vec3 fit0;
  attribute vec3 fit1;
  varying float vHot;

  mat3 tumbling(float angle) {
    float c = cos(angle);
    float s = sin(angle);
    return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0) * mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c);
  }
`;

const fitted = `
  #include <begin_vertex>
  float fit = dot(fit0, slot0) + dot(fit1, slot1);
  float lost = clamp(fit, 0.0, 1.0);
  float coming = clamp(-fit, 0.0, 1.0);
  float far = smoothstep(0.45, 1.0, coming);
  vec3 outward = normalize(vec3(core.x, 0.0, core.z));
  float whole = (1.0 - smoothstep(0.55, 1.0, lost)) * smoothstep(1.0, 0.85, coming);
  transformed = core + tumbling(lost * 9.0) * (transformed - core) * whole * (1.0 + 0.25 * smoothstep(0.0, 0.1, lost));
  transformed += outward * (lost * 1.7 + far * 1.5) + vec3(0.0, lost * 1.7 - lost * lost * 2.1 + far * 1.5, 0.0);
  vHot = max(smoothstep(0.0, 0.5, coming), smoothstep(0.0, 0.05, lost) * smoothstep(0.5, 0.0, lost));
`;

function matter(): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms['uHot'] = { value: HOT };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${fitting}`).replace('#include <begin_vertex>', fitted);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHot;\nuniform vec3 uHot;')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight + diffuseColor.rgb * 0.2, uHot * (0.8 + 1.4 * diffuseColor.r), vHot);\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => 'shells';
  return material;
}

export class Shells {
  readonly object: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  private readonly suits = new Map<number, Suit>();
  private readonly fits: THREE.InstancedBufferAttribute[];
  private count = 0;

  constructor(capacity: number) {
    const shape = mergeGeometries(BEARINGS.map((_, slot) => plate(slot)));
    this.fits = [0, 1].map(() => new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3));
    this.fits.forEach((fit, i) => shape.setAttribute(`fit${i}`, fit));
    this.object = new THREE.InstancedMesh(shape, matter(), capacity);
  }

  clear(): void {
    this.suits.clear();
    this.count = 0;
  }

  wear({ id, kind, shell }: Enemy, body: THREE.Matrix4, wide: number, tall: number, elapsed: number): void {
    const suit = this.suits.get(id) ?? this.dress(id, enemies[kind].shell ? shell : 0);
    if (shell === 0 && suit.hits === 0 && suit.fits.every((fit) => fit === GONE)) return;
    this.fit(suit, shell, elapsed);
    this.object.setMatrixAt(this.count, new THREE.Matrix4().makeScale(wide, tall, wide).premultiply(body));
    this.fits.forEach((fit, half) => fit.array.set(suit.fits.slice(half * 3, half * 3 + 3), this.count * 3));
    this.count += 1;
  }

  commit(alive: ReadonlySet<number>): void {
    const { object, fits, count } = this;
    for (const id of this.suits.keys()) if (!alive.has(id)) this.suits.delete(id);
    object.count = count;
    this.count = 0;
    if (count === 0) return;
    for (const attribute of [object.instanceMatrix, ...fits]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, count * attribute.itemSize);
      attribute.needsUpdate = true;
    }
  }

  private dress(id: number, hits: number): Suit {
    const suit = { hits, fits: BEARINGS.map((_, slot) => (slot < hits ? WORN : GONE)) };
    this.suits.set(id, suit);
    return suit;
  }

  private fit(suit: Suit, hits: number, elapsed: number): void {
    const isBreaking = hits === 0 && suit.hits > 0;
    suit.hits = hits;
    suit.fits = suit.fits.map((fit, slot) => {
      const isWorn = slot < Math.min(hits, PLATES);
      if (isCalm()) return isWorn ? WORN : GONE;
      if (isBreaking) return PARTING;
      if (isWorn) return fit > 0 ? COMING : Math.min(WORN, fit + elapsed / ARRIVING);
      return fit <= 0 ? PARTING : Math.min(GONE, fit + elapsed / LEAVING);
    });
  }
}
