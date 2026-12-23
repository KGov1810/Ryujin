import * as THREE from 'three';
import { Pool, tone } from './pool.ts';
import { shadeMaterial, shadeOf } from './shade.ts';

const CAPACITY = 400;
const SIDES = 5;
const VIOLET = { share: 0.35, above: 0.8, tones: tone('#bd99ff') };
const palettes = {
  lightning: ['#3d6bff', '#6be6ff'],
  ice: ['#3f86e0', '#b4e4ff'],
  storm: ['#ffb81e', '#fff3b0'],
  stone: ['#4d3c2d', '#a1866a'],
  iron: ['#4b5360', '#c3ccd8'],
  rock: ['#3b3f47', '#8b9099'],
  coral: ['#e2583c', '#ffa684'],
  bone: ['#8a7c5c', '#f1e8cf'],
  thorn: ['#3f7a1e', '#b5e05a'],
  obsidian: ['#120a0c', '#43201a'],
} as const satisfies Record<string, readonly [string, string]>;

export type CrystalElement = keyof typeof palettes;

const dull: ReadonlySet<CrystalElement> = new Set(['stone', 'rock', 'iron', 'coral', 'bone', 'thorn', 'obsidian']);
const DULL = 2;
const THROWN = 4;
const ROCK_CUTS = 11;
const GOLDEN_ANGLE = 2.4;

function rock(): THREE.BufferGeometry {
  const ball = new THREE.IcosahedronGeometry(1, 1);
  const position = ball.getAttribute('position');
  const corner = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    corner.fromBufferAttribute(position, i);
    for (let side = 0; side < ROCK_CUTS; side++) {
      const height = 1 - (2 * side + 1) / ROCK_CUTS;
      const face = new THREE.Vector3(Math.cos(side * GOLDEN_ANGLE), 0, Math.sin(side * GOLDEN_ANGLE)).multiplyScalar(Math.sqrt(1 - height ** 2)).setY(height);
      corner.addScaledVector(face, -Math.max(0, corner.dot(face) - 0.7 - ((side * 5) % 4) * 0.06));
    }
    position.setXYZ(i, corner.x, corner.y, corner.z);
  }
  ball.computeVertexNormals();
  return ball;
}

function shapes(): THREE.BufferGeometry {
  const parts = [cut(), rock()];
  const joined = (name: string): number[] => parts.flatMap((part) => [...part.getAttribute(name).array]);
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(joined('position'), 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(joined('normal'), 3));
  return geometry.setAttribute('aPart', new THREE.Float32BufferAttribute(parts.flatMap((part, i) => Array<number>(part.getAttribute('position').count).fill(i)), 1));
}

function cut(): THREE.BufferGeometry {
  const lower = new THREE.ConeGeometry(1, 0.3, SIDES, 1, true).rotateX(Math.PI).translate(0, 0.15, 0);
  const upper = new THREE.ConeGeometry(1, 0.7, SIDES, 1, true).translate(0, 0.65, 0);
  const points = [lower, upper].flatMap((part) => [...part.toNonIndexed().getAttribute('position').array]);
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

const vertexShader = `
  attribute float aPart;
  attribute vec3 aFrom;
  attribute vec3 aTo;
  attribute vec3 aDeep;
  attribute vec3 aBright;
  attribute vec4 aShape;
  varying vec3 vFacet;
  varying vec3 vDeep;
  varying vec3 vBright;
  varying float vAlong;
  varying float vShine;
  varying float vRock;

  #ifdef SHADE
    vec4 seen(vec3 at) { return shaded(at, 0.0); }
  #else
    vec4 seen(vec3 at) { return projectionMatrix * viewMatrix * vec4(at, 1.0); }
  #endif

  mat3 tumble(float turn) {
    float c = cos(turn);
    float s = sin(turn);
    return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0) * mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c);
  }

  void main() {
    float t = age();
    vShine = mod(aShape.y, 4.0) > 1.5 ? 0.3 : 1.0;
    vAlong = position.y;
    vRock = aPart;
    vDeep = aDeep;
    vBright = aBright;
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (isOver() || (aShape.y > 3.5) != (aPart > 0.5)) return;
    if (aShape.y > 3.5) {
      float seconds = min(t * aLife.y, 2.0 * max(0.0, aTo.y) / aShape.w);
      mat3 rolled = tumble(aShape.z * 40.0 + seconds * (4.0 + aShape.z * 5.0));
      vec3 lump = vec3(1.15, 0.8 + aShape.z * 0.25, 0.85 + fract(aShape.z * 7.0) * 0.3);
      vec3 place = aFrom + aTo * seconds - vec3(0.0, 0.5 * aShape.w * seconds * seconds, 0.0);
      vFacet = normalize(rolled * (normal / lump));
      gl_Position = seen(place + rolled * (position * lump) * aShape.x * (1.0 - smoothstep(0.85, 1.0, t)));
      return;
    }
    #ifdef SHADE
      if (mod(aShape.y, 2.0) < 0.5) return;
    #endif
    vec3 reach = aTo - aFrom;
    vec3 up = normalize(reach + vec3(0.0001));
    vec3 side = normalize(cross(up, abs(up.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0)));
    vec3 other = cross(side, up);
    float turn = aShape.z * 6.28;
    vec2 around = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xz;
    float grown = mod(aShape.y, 2.0) > 0.5 ? smoothstep(0.0, 0.16, t) : 1.0;
    float width = aShape.x * (1.0 - smoothstep(0.55, 1.0, t)) * grown;
    vec3 at = aFrom + reach * position.y * grown + (side * around.x + other * around.y) * width;
    vFacet = normalize(side * normal.x + up * normal.y + other * normal.z);
    gl_Position = seen(at);
  }
`;

const fragmentShader = `
  varying vec3 vFacet;
  varying vec3 vDeep;
  varying vec3 vBright;
  varying float vAlong;
  varying float vShine;
  varying float vRock;
  void main() {
    if (vRock > 0.5) {
      float sun = max(0.0, dot(normalize(vFacet), normalize(vec3(0.5, 0.8, -0.35))));
      float sky = 0.5 + 0.5 * normalize(vFacet).y;
      gl_FragColor = vec4(mix(vDeep * 0.75, vBright, clamp(sky * 0.35 + sun * 0.75, 0.0, 1.0)), 1.0);
      return;
    }
    float light = dot(normalize(vFacet), normalize(vec3(-0.4, 0.7, 0.6)));
    vec3 color = mix(vDeep, vBright, smoothstep(-0.6, 0.3, light));
    color = mix(color, vec3(0.95, 1.0, 1.0), smoothstep(0.45, 1.05, light + vAlong * 0.3) * vShine);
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
    super(shapes(), CAPACITY, { aFrom: 3, aTo: 3, aDeep: 3, aBright: 3, aShape: 4 }, { vertexShader, fragmentShader, blended: false });
    const { geometry, material } = this.object;
    this.object.add(shadeOf(geometry, Object.assign(shadeMaterial(material.vertexShader, material.uniforms), { defines: { SHADE: 1 } })));
  }

  link(element: CrystalElement, from: THREE.Vector3, to: THREE.Vector3, width: number, span: number): void {
    this.lay(element, from, to, width, 0, span);
  }

  sprout(element: CrystalElement, from: THREE.Vector3, to: THREE.Vector3, width: number, span: number): void {
    this.lay(element, from, to, width, 1, span);
  }

  /** Throws a tumbling stone that comes to rest at the height it left. */
  toss(element: CrystalElement, at: THREE.Vector3, velocity: THREE.Vector3, size: number, span: number, gravity = 9): void {
    const seed = Math.random();
    this.add(span, { aFrom: at.toArray(), aTo: velocity.toArray(), ...tones(element, seed), aShape: [size, THROWN + (dull.has(element) ? DULL : 0), seed, gravity] });
  }

  private lay(element: CrystalElement, from: THREE.Vector3, to: THREE.Vector3, width: number, grows: number, span: number): void {
    const seed = Math.random();
    this.add(span, { aFrom: from.toArray(), aTo: to.toArray(), ...tones(element, seed), aShape: [width, grows + (dull.has(element) ? DULL : 0), seed, 0] });
  }
}
