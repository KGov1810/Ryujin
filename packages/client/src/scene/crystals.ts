import * as THREE from 'three';
import { Pool, tone } from './pool.ts';

const CAPACITY = 260;
const SIDES = 5;
const VIOLET = { share: 0.35, above: 0.8, tones: tone('#bd99ff') };
const palettes = {
  lightning: ['#3d6bff', '#6be6ff'],
  ice: ['#6fa6ec', '#d6f2ff'],
  storm: ['#ffb81e', '#fff3b0'],
} as const satisfies Record<string, readonly [string, string]>;

export type CrystalElement = keyof typeof palettes;

function cut(): THREE.BufferGeometry {
  const lower = new THREE.ConeGeometry(1, 0.3, SIDES, 1, true).rotateX(Math.PI).translate(0, 0.15, 0);
  const upper = new THREE.ConeGeometry(1, 0.7, SIDES, 1, true).translate(0, 0.65, 0);
  const points = [lower, upper].flatMap((part) => [...part.toNonIndexed().getAttribute('position').array]);
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

const vertexShader = `
  attribute vec3 aFrom;
  attribute vec3 aTo;
  attribute vec3 aDeep;
  attribute vec3 aBright;
  attribute vec3 aShape;
  varying vec3 vFacet;
  varying vec3 vDeep;
  varying vec3 vBright;
  varying float vAlong;
  void main() {
    float t = age();
    vAlong = position.y;
    vDeep = aDeep;
    vBright = aBright;
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (isOver()) return;
    vec3 reach = aTo - aFrom;
    vec3 up = normalize(reach + vec3(0.0001));
    vec3 side = normalize(cross(up, abs(up.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
    vec3 other = cross(side, up);
    float turn = aShape.z * 6.28;
    vec2 around = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xz;
    float grown = aShape.y > 0.5 ? smoothstep(0.0, 0.16, t) : 1.0;
    float width = aShape.x * (1.0 - smoothstep(0.55, 1.0, t)) * grown;
    vec3 at = aFrom + reach * position.y * grown + (side * around.x + other * around.y) * width;
    vFacet = normalize(side * normal.x + up * normal.y + other * normal.z);
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }
`;

const fragmentShader = `
  varying vec3 vFacet;
  varying vec3 vDeep;
  varying vec3 vBright;
  varying float vAlong;
  void main() {
    float light = dot(normalize(vFacet), normalize(vec3(-0.4, 0.7, 0.6)));
    vec3 color = mix(vDeep, vBright, smoothstep(-0.6, 0.3, light));
    color = mix(color, vec3(0.95, 1.0, 1.0), smoothstep(0.15, 0.7, light + vAlong * 0.25));
    gl_FragColor = vec4(color, 1.0);
  }
`;

function tones(element: CrystalElement, seed: number): { aDeep: number[]; aBright: number[] } {
  const [aDeep, aBright] = palettes[element].map(tone);
  if (element !== 'lightning' || seed < VIOLET.above) return { aDeep: aDeep!, aBright: aBright! };
  const tint = (color: number[]): number[] => color.map((part, i) => part + (VIOLET.tones[i]! - part) * VIOLET.share);
  return { aDeep: tint(aDeep!), aBright: tint(aBright!) };
}

export class Crystals extends Pool {
  constructor() {
    super(cut(), CAPACITY, { aFrom: 3, aTo: 3, aDeep: 3, aBright: 3, aShape: 3 }, { vertexShader, fragmentShader, blended: false });
  }

  link(element: CrystalElement, from: THREE.Vector3, to: THREE.Vector3, width: number, span: number): void {
    this.lay(element, from, to, width, 0, span);
  }

  sprout(element: CrystalElement, from: THREE.Vector3, to: THREE.Vector3, width: number, span: number): void {
    this.lay(element, from, to, width, 1, span);
  }

  private lay(element: CrystalElement, from: THREE.Vector3, to: THREE.Vector3, width: number, grows: number, span: number): void {
    const seed = Math.random();
    this.add(span, { aFrom: from.toArray(), aTo: to.toArray(), ...tones(element, seed), aShape: [width, grows, seed] });
  }
}
