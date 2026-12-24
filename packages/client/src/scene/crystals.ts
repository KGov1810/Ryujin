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
  gem: ['#0a4f94', '#1fc4bd'],
  arc: ['#18cfe6', '#5a7dff'],
  prism: ['#a277ff', '#ff7fd6'],
} as const satisfies Record<string, readonly [string, string]>;

export type CrystalElement = keyof typeof palettes;

const dull: ReadonlySet<CrystalElement> = new Set(['stone', 'rock', 'iron', 'coral', 'bone', 'thorn', 'obsidian']);
const gems: ReadonlySet<CrystalElement> = new Set(['gem', 'arc', 'prism']);
const DULL = 2;
const THROWN = 4;
const GEM = 8;
const SKY = 7;
const GEM_SIDES = 5;
const GIRTHS = [1, 0.84, 1.08, 0.9, 1.02];
const SHOULDERS = [0.72, 0.8, 0.75, 0.68, 0.78];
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

/** A long cut prism, foot at 0 and tip at 1: the whole part of aCut names the facet, the rest tells how pale each corner is. */
function gem(): THREE.BufferGeometry {
  const points: THREE.Vector3[] = [];
  const cuts: number[] = [];
  const heart = new THREE.Vector3(0, 0.5, 0);
  const face = (facet: number, ...corners: [THREE.Vector3, number][]): void => {
    for (let i = 1; i < corners.length - 1; i++) {
      for (const [corner, pale] of [corners[0]!, corners[i]!, corners[i + 1]!]) {
        points.push(corner);
        cuts.push(facet + pale);
      }
    }
  };
  const corner = (side: number, slip: number, isHigh: boolean): THREE.Vector3 => {
    const i = side % GEM_SIDES;
    const angle = ((i + slip) / GEM_SIDES) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle)).multiplyScalar(GIRTHS[i]! * (isHigh ? 1 : 0.8)).setY(isHigh ? SHOULDERS[i]! : 0.18);
  };
  const tip = new THREE.Vector3(0.18, 1, -0.1);
  const foot = new THREE.Vector3();
  for (let side = 0; side < GEM_SIDES; side++) {
    const [low, high, nextLow, nextHigh] = [corner(side, 0.07, false), corner(side, 0.07, true), corner(side + 1, -0.07, false), corner(side + 1, -0.07, true)];
    const [edgeLow, edgeHigh] = [corner(side, -0.07, false), corner(side, -0.07, true)];
    face(side, [low, 0.32], [nextLow, 0.12], [nextHigh, 0.46], [high, 0.78]);
    face(side + GEM_SIDES, [high, 0.5], [nextHigh, 0.36], [tip, 0.8]);
    face(side + 2 * GEM_SIDES, [low, 0.2], [nextLow, 0.1], [foot, 0.05]);
    face(3 * GEM_SIDES, [edgeLow, 0.6], [low, 0.6], [high, 0.96], [edgeHigh, 0.86]);
    face(3 * GEM_SIDES, [edgeHigh, 0.86], [high, 0.96], [tip, 0.96]);
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  geometry.computeVertexNormals();
  const normal = geometry.getAttribute('normal');
  points.forEach((point, i) => {
    const outward = new THREE.Vector3().fromBufferAttribute(normal, i);
    if (outward.dot(point.clone().sub(heart)) < 0) normal.setXYZ(i, -outward.x, -outward.y, -outward.z);
  });
  return geometry.setAttribute('aCut', new THREE.Float32BufferAttribute(cuts, 1));
}

function shapes(): THREE.BufferGeometry {
  const parts = [cut(), rock(), gem()];
  const joined = (name: string): number[] => parts.flatMap((part) => [...part.getAttribute(name).array]);
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(joined('position'), 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(joined('normal'), 3));
  geometry.setAttribute('aCut', new THREE.Float32BufferAttribute(parts.flatMap((part) => [...(part.getAttribute('aCut')?.array ?? new Float32Array(part.getAttribute('position').count))]), 1));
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
  attribute float aCut;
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
  varying vec4 vGem;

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

  void jewel(float t) {
    float kind = aShape.y - ${GEM.toFixed(1)};
    float seconds = t * aLife.y;
    float left = aLife.y - seconds;
    vec3 reach = aTo - aFrom;
    float size = max(0.01, length(reach));
    vec3 up = (reach + vec3(0.0, 0.0001, 0.0)) / size;
    vGem = vec4(aCut, exp(-seconds * 6.0), aShape.z, 0.0);
    if (kind > 3.5) {
      float rest = (aTo.y + sqrt(aTo.y * aTo.y + 2.0 * aShape.w * max(0.0, aFrom.y - 0.08))) / aShape.w;
      float flown = min(seconds, rest);
      mat3 rolled = tumble(aShape.z * 40.0 + flown * (5.0 + aShape.z * 7.0));
      vec3 lump = vec3(0.5, 1.7 + aShape.z, 0.3);
      vFacet = normalize(rolled * (normal / lump));
      vec3 place = aFrom + aTo * flown - vec3(0.0, 0.5 * aShape.w * flown * flown, 0.0);
      gl_Position = seen(place + rolled * ((position - vec3(0.0, 0.5, 0.0)) * lump) * aShape.x * (1.0 - smoothstep(0.6, 1.0, t)));
      return;
    }
    if (kind < 0.5) {
      vec3 side = normalize(cross(up, cameraPosition - aFrom) + vec3(0.0001));
      float joint = min(0.4, aShape.x * 0.7 / size);
      float along = position.y < 0.5 ? (position.y < 0.01 ? -joint : 0.0) : (position.y > 0.99 ? 1.0 + joint : 1.0);
      float width = aShape.x * (1.0 - smoothstep(0.55, 1.0, t)) * step(0.01, position.y) * step(position.y, 0.99);
      float across = position.y < 0.01 || position.y > 0.99 ? 0.0 : position.x;
      vGem = vec4(across, 0.0, 0.0, 1.0);
      gl_Position = seen(aFrom + reach * along + (side * position.x + cross(side, up) * position.z) * width);
      return;
    }
    float fall = aShape.w;
    float since = max(0.0, seconds - fall);
    float grown = fall > 0.0 ? 1.0 : 1.0 - pow(1.0 - min(1.0, seconds / 0.14), 3.0);
    vec3 side = normalize(cross(up, vec3(0.31, 0.17, 0.93)));
    vec3 other = cross(side, up);
    float turn = aShape.z * 6.28;
    vec2 around = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xz;
    vec3 at = aFrom + reach * position.y * grown + (side * around.x + other * around.y) * aShape.x * (0.4 + 0.6 * grown);
    if (fall > 0.0) at += up * ${SKY.toFixed(1)} * (1.0 - min(1.0, seconds / fall)) + side * position.y * size * 0.11 * exp(-9.0 * since) * sin(since * 42.0);
    vGem.y = 0.26 + 0.75 * exp(-since * 6.0) + 0.9 * smoothstep(0.14, 0.0, left);
    vec2 facing = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * normal.xz;
    vFacet = normalize(side * facing.x + up * normal.y * aShape.x / size + other * facing.y);
    gl_Position = seen(at);
  }

  void main() {
    float t = age();
    vGem = vec4(0.0);
    vShine = mod(aShape.y, 4.0) > 1.5 ? 0.3 : 1.0;
    vAlong = position.y;
    vRock = aPart;
    vDeep = aDeep;
    vBright = aBright;
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (isOver() || (aShape.y > ${(GEM - 0.5).toFixed(1)}) != (aPart > 1.5)) return;
    if (aPart > 1.5) {
      #ifdef SHADE
        if (aShape.y < ${(GEM + 0.5).toFixed(1)}) return;
      #endif
      jewel(t);
      return;
    }
    if ((aShape.y > 3.5) != (aPart > 0.5)) return;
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
  varying vec4 vGem;

  vec3 jewel() {
    if (vGem.w > 0.5) {
      float far = abs(vGem.x);
      vec3 body = mix(vDeep, vBright, smoothstep(-0.25, 0.25, vGem.x));
      return mix(mix(body, vec3(1.0), smoothstep(0.42, 0.24, far)), vDeep * vec3(0.3, 0.3, 0.75), smoothstep(0.76, 0.88, far));
    }
    float facet = floor(vGem.x);
    float pale = fract(vGem.x);
    float luck = fract(sin(facet * 12.9898 + floor(vGem.z * 97.0) * 7.233) * 43758.5453);
    vec3 base = mix(vDeep, vBright, luck * 0.5 + 0.5 * mod(facet, 2.0));
    if (luck > 0.86) base = vec3(0.3, 0.27, 0.78);
    vec3 color = pale < 0.5 ? mix(vec3(0.03, 0.15, 0.43), base, pale * 2.0) : mix(base, vec3(0.8, 1.0, 0.97), pale * 2.0 - 1.0);
    color *= 0.82 + 0.4 * max(0.0, dot(normalize(vFacet), normalize(vec3(0.5, 0.8, -0.35))));
    return mix(color, vec3(0.55, 1.0, 0.96), min(0.85, vGem.y * 0.6));
  }

  void main() {
    if (vRock > 1.5) {
      gl_FragColor = vec4(jewel(), 1.0);
      return;
    }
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

const matterOf = (element: CrystalElement): number => (gems.has(element) ? GEM : dull.has(element) ? DULL : 0);

export class Crystals extends Pool {
  constructor() {
    super(shapes(), CAPACITY, { aFrom: 3, aTo: 3, aDeep: 3, aBright: 3, aShape: 4 }, { vertexShader, fragmentShader, blended: false });
    const { geometry, material } = this.object;
    this.object.add(shadeOf(geometry, Object.assign(shadeMaterial(material.vertexShader, material.uniforms), { defines: { SHADE: 1 } })));
  }

  link(element: CrystalElement, from: THREE.Vector3, to: THREE.Vector3, width: number, span: number): void {
    this.lay(element, from, to, width, 0, span);
  }

  /** Only a gem can fall: it comes down along its own axis and lands after `fall` seconds. */
  sprout(element: CrystalElement, from: THREE.Vector3, to: THREE.Vector3, width: number, span: number, fall = 0): void {
    this.lay(element, from, to, width, 1, span, fall);
  }

  /** Throws a tumbling stone that comes to rest at the height it left. */
  toss(element: CrystalElement, at: THREE.Vector3, velocity: THREE.Vector3, size: number, span: number, gravity = 9): void {
    const seed = Math.random();
    this.add(span, { aFrom: at.toArray(), aTo: velocity.toArray(), ...tones(element, seed), aShape: [size, THROWN + matterOf(element), seed, gravity] });
  }

  private lay(element: CrystalElement, from: THREE.Vector3, to: THREE.Vector3, width: number, grows: number, span: number, fall = 0): void {
    const seed = Math.random();
    this.add(span, { aFrom: from.toArray(), aTo: to.toArray(), ...tones(element, seed), aShape: [width, grows + matterOf(element), seed, fall] });
  }
}
