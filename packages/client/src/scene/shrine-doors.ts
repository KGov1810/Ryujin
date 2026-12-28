import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { luckOf, smooth } from '../ui/hatch-shots.ts';
import { HIT } from '../ui/summon-shots.ts';
import type { Shot } from '../ui/summon-shots.ts';

interface Matter {
  tint: THREE.Color;
  wood: number;
  shine: number;
}

interface Leaf {
  side: number;
  mesh: THREE.Mesh;
  push: number[];
}

type Point = readonly [number, number];

export const impacts: readonly Point[] = [[0.34, 0.2], [-0.36, -0.42], [0.42, -0.62], [-0.34, 0.5], [0.02, -0.15]];
const LOW = -1.185;
const HIGH = 1.45;
const TALL = HIGH - LOW;
const WIDE = 1.036;
const HINGE = 1.04;
const GAP = 0.078;
const OPEN = 1.78;
const PLANKS = 4;
const STILE = 0.115;
const PLANK = (WIDE - 2 * STILE) / PLANKS;
const BORDER = 0.022;
const SEAL = { wide: 0.62, tall: 0.62 * (210 / 187), at: new THREE.Vector3(0, 0.12, 0.36), fall: 0.95 };
const ROPE = 0.98;
const BREAK: readonly Point[] = [[0.6, 1], [0.68, 0.72], [0.5, 0.5], [0.42, 0.3], [0.58, 0.12], [0.55, 0]];

export const rawColor = (hex: string): THREE.Color => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace);
export const agesOf = (hits: readonly number[]): number[] => hits.map((hit) => (hit > 0 ? (1 - hit) * HIT : HIT));
export const breathOf = (time: number): number => 0.5 + 0.5 * Math.sin(time * 1.9);

const plank: Matter = { tint: rawColor('#8c5a3c'), wood: 1, shine: 0 };
const frame: Matter = { tint: rawColor('#5d3326'), wood: 1, shine: 0 };
const iron: Matter = { tint: rawColor('#3a3d4c'), wood: 0, shine: 0.35 };
const gold: Matter = { tint: rawColor('#d9a03a'), wood: 0, shine: 0.7 };

const leafShader = {
  vertexShader: `
    attribute vec3 tint, make;
    attribute vec2 rim;
    uniform float uPush[${PLANKS + 1}];
    varying vec2 vUv, vRim, vMake;
    varying vec3 vNormal, vSpot, vTint;
    void main() {
      vUv = uv;
      vRim = rim;
      vMake = make.xy;
      vTint = tint;
      vNormal = normalize(mat3(modelMatrix) * normal);
      vec4 spot = modelMatrix * vec4(position + vec3(0.0, 0.0, uPush[int(make.z)]), 1.0);
      vSpot = spot.xyz;
      gl_Position = projectionMatrix * viewMatrix * spot;
    }`,
  fragmentShader: `
    uniform sampler2D uMap;
    uniform vec3 uTone;
    uniform float uLeak, uFlood, uDark;
    varying vec2 vUv, vRim, vMake;
    varying vec3 vNormal, vSpot, vTint;
    void main() {
      vec3 n = normalize(vNormal);
      vec3 base = mix(vTint, vTint * texture2D(uMap, vUv).rgb * 2.1, vMake.x);
      float moon = max(dot(n, normalize(vec3(0.45, 0.75, 0.5))), 0.0);
      vec3 lamp = vec3(sign(vSpot.x) * 2.3, -0.4, 2.2) - vSpot;
      float warm = max(dot(n, normalize(lamp)), 0.0) / (0.5 + 0.35 * dot(lamp, lamp));
      vec3 light = (vec3(0.42, 0.50, 0.80) * (0.62 + 0.75 * moon) + vec3(1.0, 0.60, 0.28) * warm * 1.5) * mix(0.45, 1.0, smoothstep(1.5, 0.75, vSpot.y));
      vec3 heart = vec3(0.0, clamp(vSpot.y, -0.9, 1.1), 0.05) - vSpot;
      float far = length(heart);
      light += uTone * uFlood * (max(dot(n, heart / max(far, 0.001)), 0.0) * 2.6 / (0.5 + far * far) + 0.12);
      light += uTone * uLeak * (0.95 * exp(-abs(vSpot.x) * 5.5) + 0.16);
      vec3 color = base * light * mix(0.42, 1.0, smoothstep(0.0, 0.03, min(vRim.x, vRim.y)));
      color += uTone * uLeak * (0.42 * exp(-abs(vSpot.x) * 6.0) + 0.05) * (0.4 + dot(base, vec3(0.8)));
      vec3 glance = normalize(normalize(vec3(0.35, 0.75, 0.6)) + vec3(0.0, 0.0, 1.0));
      color += vMake.y * pow(max(dot(n, glance), 0.0), 14.0) * (vec3(0.36, 0.42, 0.6) + uTone * uLeak * 0.6);
      gl_FragColor = vec4(color * (1.0 - 0.55 * uDark), 1.0);
    }`,
};

const sealShader = {
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform sampler2D uMap;
    uniform vec3 uTone;
    uniform float uShine, uAlpha;
    varying vec2 vUv;
    void main() {
      vec4 color = texture2D(uMap, vUv);
      gl_FragColor = vec4(color.rgb * (0.82 + uTone * uShine * 0.25), color.a * uAlpha);
    }`,
};

function board(wide: number, tall: number, deep: number, seed: number, along: 'x' | 'y'): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(wide, tall, deep, 3, 3, 1);
  const [position, normal, uv] = ['position', 'normal', 'uv'].map((name) => geometry.getAttribute(name) as THREE.BufferAttribute) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute];
  const [start, row] = [0.12 + 0.1 * luckOf(seed + 0.4), luckOf(seed) * 0.9];
  const rim: number[] = [];
  const drawn = (at: number, size: number): number => (Math.abs(at) > size / 3 ? at : Math.sign(at) * (size / 2 - BORDER));
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [drawn(position.getX(i), wide), drawn(position.getY(i), tall), position.getZ(i)];
    const isFace = Math.abs(normal.getZ(i)) > 0.5;
    const [atSide, atEnd] = [Math.abs(x) > wide / 2 - BORDER / 2, Math.abs(y) > tall / 2 - BORDER / 2];
    const isRim = atSide || atEnd;
    position.setXYZ(i, x, y, isFace ? z - (isRim ? Math.sign(z) * 0.01 : 0) : z * 0.7);
    if (isFace) normal.setXY(i, atSide ? Math.sign(x) * 0.35 : 0, atEnd ? Math.sign(y) * 0.35 : 0);
    const [long, short] = along === 'y' ? [y + tall / 2, x + wide / 2] : [x + wide / 2, y + tall / 2];
    uv.setXY(i, start + long * 0.26, 1 - row - short * 0.14);
    const inside = isFace ? (isRim ? 0 : 0.05) : 0.02;
    rim.push(inside, inside);
  }
  geometry.setAttribute('rim', new THREE.Float32BufferAttribute(rim, 2));
  return geometry;
}

function strap(): THREE.BufferGeometry {
  const [long, thick] = [0.74, 0.062];
  const shape = new THREE.Shape();
  shape.moveTo(0, -thick);
  shape.lineTo(long * 0.8, -thick * 0.72);
  shape.quadraticCurveTo(long * 0.86, -thick * 1.7, long * 0.92, -thick * 0.7);
  shape.lineTo(long + 0.07, 0);
  shape.lineTo(long * 0.92, thick * 0.7);
  shape.quadraticCurveTo(long * 0.86, thick * 1.7, long * 0.8, thick * 0.72);
  shape.lineTo(0, thick);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: true, bevelSize: 0.007, bevelThickness: 0.007, bevelSegments: 1 });
}

function made(geometry: THREE.BufferGeometry, { tint, wood, shine }: Matter, x: number, y: number, z: number, row = PLANKS): THREE.BufferGeometry {
  const { count } = geometry.getAttribute('position');
  const all = (values: number[]): number[] => Array.from({ length: count }, () => values).flat();
  if (!geometry.hasAttribute('rim')) geometry.setAttribute('rim', new THREE.Float32BufferAttribute(all([0.05, 0.05]), 2));
  geometry.setAttribute('tint', new THREE.Float32BufferAttribute(all(tint.toArray()), 3));
  geometry.setAttribute('make', new THREE.Float32BufferAttribute(all([wood, shine, row]), 3));
  geometry.translate(x, y, z);
  return geometry.index ? geometry.toNonIndexed() : geometry;
}

function leafGeometry(side: number): THREE.BufferGeometry {
  const inward = -side;
  const middle = (LOW + HIGH) / 2;
  const ring = WIDE - 0.17;
  const nail = (radius: number, x: number, y: number, z: number): THREE.BufferGeometry => made(new THREE.SphereGeometry(radius, 12, 8), gold, inward * x, y, z);
  const parts = [
    ...Array.from({ length: PLANKS }, (_, row) => made(board(PLANK - 0.006, TALL - 0.1, 0.05, row * 3.7 + side * 5 + 9, 'y'), plank, inward * (STILE + PLANK * (row + 0.5)), middle, 0, row)),
    made(board(STILE, TALL, 0.095, 21 + side, 'y'), frame, inward * (STILE / 2), middle, 0),
    made(board(STILE, TALL, 0.095, 31 + side, 'y'), frame, inward * (WIDE - STILE / 2 - 0.003), middle, 0),
    ...[[LOW + 0.09, 0.18], [HIGH - 0.07, 0.14], [-0.28, 0.1]].map(([y, tall]) => made(board(WIDE - 2 * STILE, tall!, 0.085, 41 + y! + side, 'x'), frame, inward * (WIDE / 2), y!, 0)),
    ...[0.42, -0.74].flatMap((y) => [made(strap().scale(inward, 1, 1), iron, 0, y, 0.05), ...[0.06, 0.24, 0.42, 0.58].map((x) => nail(0.027, x, y, 0.072))]),
    ...[HIGH - 0.07, LOW + 0.09].flatMap((y) => [0.06, WIDE - 0.06].map((x) => nail(0.024, x, y, 0.052))),
    made(new THREE.CylinderGeometry(0.058, 0.07, 0.03, 20).rotateX(Math.PI / 2), gold, inward * ring, -0.42, 0.058),
    made(new THREE.TorusGeometry(0.075, 0.014, 8, 26), iron, inward * ring, -0.5, 0.082),
  ];
  const whole = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return whole;
}

function halfSeal(half: number): THREE.BufferGeometry {
  const corners: readonly Point[] = [...BREAK, [half, 0], [half, 1]];
  const geometry = new THREE.ShapeGeometry(new THREE.Shape(corners.map(([x, y]) => new THREE.Vector2((x - 0.5) * SEAL.wide, (y - 0.5) * SEAL.tall))));
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / SEAL.wide + 0.5, 0.5 - position.getY(i) / SEAL.tall);
  return geometry;
}

export class ShrineDoors {
  readonly group = new THREE.Group();
  private readonly wood = { uTone: { value: new THREE.Color() }, uLeak: { value: 0 }, uFlood: { value: 0 }, uDark: { value: 0 } };
  private readonly wax = { uTone: this.wood.uTone, uShine: { value: 0 }, uAlpha: { value: 1 } };
  private readonly leaves: readonly Leaf[];
  private readonly halves: readonly THREE.Mesh[];
  private readonly cords: readonly THREE.Mesh[];

  constructor(cedar: THREE.Texture, seal: THREE.Texture) {
    Object.assign(cedar, { wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping, anisotropy: 8 });
    const uMap = { value: cedar };
    this.leaves = [-1, 1].map((side) => {
      const push = Array.from({ length: PLANKS + 1 }, () => 0);
      const mesh = new THREE.Mesh(leafGeometry(side), new THREE.ShaderMaterial({ ...leafShader, uniforms: { ...this.wood, uMap, uPush: { value: push } }, side: THREE.DoubleSide }));
      mesh.name = side < 0 ? 'leaf-left' : 'leaf-right';
      return { side, mesh, push };
    });
    const wax = new THREE.ShaderMaterial({ ...sealShader, uniforms: { ...this.wax, uMap: { value: seal } }, transparent: true, side: THREE.DoubleSide });
    this.halves = ['seal-left', 'seal-right'].map((name, half) => Object.assign(new THREE.Mesh(halfSeal(half), wax), { name, renderOrder: 2.46 }));
    const [cord, red] = [new THREE.CylinderGeometry(0.013, 0.013, 1, 6), new THREE.MeshBasicMaterial({ color: '#8d1f1f' })];
    this.cords = [-1, 1].map(() => new THREE.Mesh(cord, red));
    this.group.add(...this.leaves.map(({ mesh }) => mesh), ...this.halves, ...this.cords);
  }

  update({ doors, opening, veil }: Shot, tone: THREE.Color, time: number): void {
    const { wood, wax } = this;
    const { ajar, swing, hits, hush } = doors;
    const ages = agesOf(hits);
    wood.uTone.value.copy(tone);
    wood.uLeak.value = opening ? 0 : Math.min(1.3, 0.05 + 0.06 * breathOf(time) + ajar * 0.8) * (1 - 0.95 * hush);
    wood.uFlood.value = opening ? 0.55 + 1.1 * Math.exp(-opening.time / 500) : 0;
    wood.uDark.value = hush;
    wax.uShine.value = opening ? 1 : Math.min(1, ajar);
    this.turn(ajar, Math.min(1.12, swing), ages);
    this.hang(Math.max(0, doors.seal) / 1000, ages);
    wax.uAlpha.value *= 1 - veil;
  }

  private turn(ajar: number, swing: number, ages: number[]): void {
    const last = ages.findLastIndex((age) => age < HIT);
    const since = ages[last] ?? HIT;
    for (const { side, mesh, push } of this.leaves) {
      const shaken = last < 0 ? 0 : Math.exp(-since / 120) * (Math.sign(impacts[last]![0]) === side ? 1 : 0.55);
      mesh.position.set(side * (HINGE + GAP * ajar), 0, 0.03 + 0.03 * shaken);
      mesh.rotation.set(0, side * (OPEN * swing + 0.1 * ajar + 0.03 * shaken), side * 0.006 * shaken * Math.sin(since / 21));
      for (let row = 0; row < PLANKS; row++) {
        const x = side * (WIDE - STILE - PLANK * (row + 0.5));
        push[row] = Math.min(0.05, ages.reduce((sum, age, step) => sum + 0.04 * Math.exp(-22 * (x - impacts[step]![0]) ** 2 - age / 130), 0));
      }
    }
  }

  private hang(fallen: number, ages: number[]): void {
    const sway = 0.02 * ages.reduce((sum, age, step) => sum + (3.4 + step) * Math.exp(-age / 260) * Math.sin(age / 62), 0);
    this.wax.uAlpha.value = 1 - smooth(0.65, 0.92, fallen);
    this.halves.forEach((half, i) => {
      const side = i ? 1 : -1;
      half.visible = fallen < SEAL.fall;
      half.position.set(SEAL.at.x + sway * 0.5 + side * fallen * 0.55, SEAL.at.y - 4.2 * fallen * fallen, SEAL.at.z + fallen * 0.8);
      half.rotation.set(fallen * 2 * side, 0, sway * 0.6 - side * fallen * 2.6);
    });
    const { x, y } = this.halves[0]!.position;
    this.cords.forEach((cord, i) => {
      const side = i ? 1 : -1;
      const [wide, tall] = [x + side * 0.13 - side * 0.2, y + SEAL.tall * 0.42 - ROPE];
      cord.visible = fallen === 0;
      cord.position.set(side * 0.2 + wide / 2, ROPE + tall / 2, SEAL.at.z - 0.02);
      cord.scale.set(1, Math.hypot(wide, tall), 1);
      cord.rotation.z = -Math.atan2(wide, tall);
    });
  }
}
