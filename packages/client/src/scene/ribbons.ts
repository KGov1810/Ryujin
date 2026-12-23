import * as THREE from 'three';
import { Pool, noise, tone } from './pool.ts';

const CAPACITY = 220;
const STEPS = 20;
const paths = { trail: 0, orbit: 1, beam: 2 };
const palettes = {
  water: ['#1f7fc4', '#a9ecff'],
  fire: ['#d42a10', '#ffc23a'],
  lightning: ['#3f7dff', '#a8f4ff'],
  leaf: ['#3f8a24', '#d2f58a'],
  wind: ['#8fbbd8', '#ffffff'],
  ice: ['#6f9cf0', '#f2fbff'],
  venom: ['#6d2a92', '#e9a6ff'],
  moon: ['#5140d0', '#fff1c2'],
  coral: ['#e04a3a', '#ffd0a8'],
  magma: ['#a01e08', '#ff9a3a'],
  storm: ['#e0a010', '#fff6c0'],
  shadow: ['#5a1040', '#ff6a90'],
  spirit: ['#8a9a1f', '#fff0a0'],
  mercury: ['#4fb8ac', '#f0fffb'],
  comet: ['#4a50e0', '#ffd0a8'],
  soul: ['#12a070', '#d0ffe6'],
  sun: ['#ff9a10', '#fffbe0'],
  void: ['#4a1590', '#f0c4ff'],
} as const satisfies Record<string, readonly [string, string]>;

export type RibbonElement = keyof typeof palettes;

const vertexShader = `
  attribute vec3 aFrom;
  attribute vec3 aTo;
  attribute vec3 aDeep;
  attribute vec3 aBright;
  attribute vec4 aShape;
  varying vec2 vSpot;
  varying vec3 vDeep;
  varying vec3 vBright;
  varying vec3 vState;

  vec3 trail(float u, float t) {
    float s = clamp(t * 1.5 - (1.0 - u) * 0.55, 0.0, 1.0);
    vec3 ahead = normalize(aTo - aFrom + vec3(0.0001));
    vec3 side = normalize(cross(ahead, vec3(0.0, 1.0, 0.0)));
    float spin = s * 8.0 + aShape.z;
    vec3 coil = (side * cos(spin) + cross(side, ahead) * sin(spin)) * 0.2 * sin(3.1416 * min(1.0, s * 1.1));
    return mix(aFrom, aTo, s) + vec3(0.0, sin(s * 3.1416) * 0.5, 0.0) + coil;
  }

  vec3 orbit(float u, float t) {
    float grown = 1.0 - pow(1.0 - t, 2.5);
    float angle = aShape.z + u * aShape.w + t * aTo.z;
    float radius = aTo.x * grown * (0.88 + 0.12 * u);
    float height = 0.2 + aTo.y * sin(3.1416 * u) * sin(3.1416 * min(1.0, t * 1.2 + 0.1));
    return aFrom + vec3(cos(angle) * radius, height, sin(angle) * radius);
  }

  vec3 pathAt(float u, float t) {
    if (aShape.x < 0.5) return trail(u, t);
    if (aShape.x < 1.5) return orbit(u, t);
    return mix(aFrom, aTo, u);
  }

  void main() {
    float t = age();
    float u = position.y + 0.5;
    vSpot = vec2(position.x * 2.0, u);
    vDeep = aDeep;
    vBright = aBright;
    vState = vec3(t, aShape.x, aShape.z);
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (isOver()) return;
    vec3 here = (viewMatrix * vec4(pathAt(u, t), 1.0)).xyz;
    vec3 next = (viewMatrix * vec4(pathAt(u + 0.02, t), 1.0)).xyz;
    vec3 before = (viewMatrix * vec4(pathAt(u - 0.02, t), 1.0)).xyz;
    vec3 across = normalize(cross(next - before + vec3(0.00001), here));
    float taper = aShape.x < 1.5 ? sqrt(max(0.0, sin(3.1416 * u))) : 1.0;
    gl_Position = projectionMatrix * vec4(here + across * position.x * 2.0 * aShape.y * taper, 1.0);
  }
`;

const fragmentShader = `
  varying vec2 vSpot;
  varying vec3 vDeep;
  varying vec3 vBright;
  varying vec3 vState;
  ${noise}
  void main() {
    float t = vState.x;
    float edge = abs(vSpot.x);
    if (vState.y > 1.5) {
      float halo = pow(1.0 - edge, 2.0) * (1.0 - t);
      gl_FragColor = vec4(mix(vDeep, vBright, halo) * halo, halo * 0.35);
      return;
    }
    float flow = noise(vec2(vSpot.x * 2.4 + vState.z, vSpot.y * 7.0 - t * 9.0));
    float streak = smoothstep(0.45, 0.75, noise(vec2(vSpot.x * 5.0 + vState.z * 3.0, vSpot.y * 3.0 - t * 6.0)));
    vec3 color = mix(vDeep, vBright, clamp(flow * 0.9 + streak * 0.4, 0.0, 1.0));
    color = mix(color, vec3(1.0), smoothstep(0.55, 0.85, edge + flow * 0.2) * 0.75);
    float body = 1.0 - edge - flow * 0.3 - t * t * 0.7;
    float alpha = smoothstep(0.0, 0.12, body) * smoothstep(0.0, 0.12, vSpot.y) * smoothstep(1.0, 0.75, t) * 0.92;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(color * alpha, alpha * 0.9);
  }
`;

export class Ribbons extends Pool {
  constructor() {
    super(new THREE.PlaneGeometry(1, 1, 1, STEPS).deleteAttribute('normal').deleteAttribute('uv'), CAPACITY, { aFrom: 3, aTo: 3, aDeep: 3, aBright: 3, aShape: 4 }, { vertexShader, fragmentShader });
    this.object.renderOrder = 3;
  }

  trail(element: RibbonElement, from: THREE.Vector3, to: THREE.Vector3, width: number, turn: number, span: number): void {
    this.lay(element, 'trail', from, to.toArray(), [width, turn, 0], span);
  }

  orbit(element: RibbonElement, center: THREE.Vector3, { radius, height, spin }: { radius: number; height: number; spin: number }, width: number, turn: number, arc: number, span: number): void {
    this.lay(element, 'orbit', center, [radius, height, spin], [width, turn, arc], span);
  }

  beam(element: RibbonElement, from: THREE.Vector3, to: THREE.Vector3, width: number, span: number): void {
    this.lay(element, 'beam', from, to.toArray(), [width, 0, 0], span);
  }

  private lay(element: RibbonElement, path: keyof typeof paths, from: THREE.Vector3, to: number[], shape: number[], span: number): void {
    const [deep, bright] = palettes[element];
    this.add(span, { aFrom: from.toArray(), aTo: to, aDeep: tone(deep), aBright: tone(bright), aShape: [paths[path], ...shape] });
  }
}
