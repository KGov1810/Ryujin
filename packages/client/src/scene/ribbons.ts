import * as THREE from 'three';
import { Pool, noise, tone } from './pool.ts';

const CAPACITY = 320;
const STEPS = 32;
const paths = { trail: 0, orbit: 1, beam: 2, blade: 3, whip: 4, cut: 5, cord: 6, curl: 7, flame: 8, wrap: 9 };
const STRANDS = [-1, 1] as const;
export const WHIP_HIT = 0.2;
const THROWN = 0.16;
const TWIST = 2.4;
export const SILK = ['#5e1020', '#b83344'] as const;
const palettes = {
  water: ['#1f7fc4', '#a9ecff'],
  fire: ['#d42a10', '#ffc23a'],
  lightning: ['#3f7dff', '#a8f4ff'],
  wind: ['#8fbbd8', '#ffffff'],
  ice: ['#6f9cf0', '#f2fbff'],
  moon: ['#5140d0', '#fff1c2'],
  magma: ['#a01e08', '#ff9a3a'],
  shadow: ['#5a1040', '#ff6a90'],
  mercury: ['#4fb8ac', '#f0fffb'],
  comet: ['#4a50e0', '#ffd0a8'],
  soul: ['#12a070', '#d0ffe6'],
  sun: ['#ff9a10', '#fffbe0'],
  void: ['#4a1590', '#f0c4ff'],
  jade: ['#0b3527', '#bfe3c8'],
  swallow: ['#2a4178', '#a3bde6'],
  rust: ['#4b2e22', '#c79a72'],
  foxfire: ['#2c4f86', '#8fb9df'],
  silk: SILK,
  breath: ['#5c9685', '#dfead9'],
  glint: ['#c39a48', '#fbf4dd'],
  cobweb: ['#aaa5c4', '#f7f5fc'],
  lotus: ['#e0588f', '#ffe1ec'],
  venom: ['#7a2aa8', '#c6f04e'],
  lacquer: ['#8c1016', '#ee5a48'],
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

  vec3 blade(float u, float t) {
    float head = 1.0 - pow(1.0 - min(1.0, t * 2.8), 2.0);
    float tail = smoothstep(0.3, 1.0, t) * 0.7;
    float angle = (mix(tail, head, u) - 0.5) * 2.44;
    vec3 reach = vec3(cos(aShape.z), 0.0, sin(aShape.z));
    vec3 sweep = vec3(-reach.z * cos(aTo.y), sin(aTo.y), reach.x * cos(aTo.y));
    return aFrom + aTo.x * (reach * (cos(angle) - 0.75) + sweep * sin(angle));
  }

  vec3 whip(float u, float t) {
    float seconds = t * aLife.y;
    vec3 reach = aTo - aFrom;
    float size = length(reach);
    vec3 ahead = normalize(vec3(reach.x, 0.0, reach.z) + vec3(0.0001, 0.0, 0.0));
    vec3 side = vec3(-ahead.z, 0.0, ahead.x);
    float strike = clamp(seconds / ${WHIP_HIT.toFixed(2)}, 0.0, 1.0);
    float bent = smoothstep(0.0, 1.0, (mix(-0.12, 1.25, pow(strike, 1.35)) - u) / 0.34 + 0.5);
    float curl = 2.6 - 1.9 * u + 0.4 * sin(u * 5.0 + seconds * 9.0);
    vec3 reared = aFrom + (ahead * cos(curl) + vec3(0.0, 1.0, 0.0) * sin(curl)) * size * u * 0.62 * smoothstep(0.0, 0.05, seconds);
    vec3 thrown = aFrom + reach * u;
    float wave = sin(3.1416 * bent) * 0.3 + sin(u * 11.0 - seconds * 38.0 + aShape.z) * 0.06 * (1.0 - bent * 0.4);
    float after = max(0.0, seconds - ${WHIP_HIT.toFixed(2)});
    float stray = u * 7.0 + aShape.z - seconds * 25.0;
    vec3 strand = (side * sin(stray) + vec3(0.0, cos(stray), 0.0)) * aShape.w * sin(3.1416 * u);
    return mix(reared, thrown, bent) + side * wave * u * (1.0 - smoothstep(0.0, 0.05, after)) * size * 0.4 + strand - vec3(0.0, 5.0 * after * after * (0.4 + u), 0.0);
  }

  vec3 cut(float u, float t) {
    float head = 1.0 - pow(1.0 - min(1.0, t * 3.5), 2.0);
    float tail = smoothstep(0.3, 1.0, t) * 0.85;
    float s = mix(tail, head, u);
    vec3 reach = aTo - aFrom;
    vec3 side = normalize(vec3(-reach.z, 0.0, reach.x) + vec3(0.0001, 0.0, 0.0));
    return aFrom + reach * s + side * aShape.z * sin(3.1416 * s);
  }

  vec3 cord(float u, float t) {
    float thrown = clamp(t * aLife.y / aDeep.x, 0.0, 1.0);
    thrown *= 0.4 + 0.6 * thrown;
    float s = u * thrown;
    float slack = aShape.w * 4.0 * s * (1.0 - s);
    return mix(aFrom, mix(aBright, aTo, thrown), u) - vec3(0.0, slack, 0.0);
  }

  vec3 curl(float u, float t) {
    float s = u * (1.0 - pow(1.0 - min(1.0, t * 2.6), 2.0));
    float angle = aShape.z + sign(aShape.y) * s * 8.2;
    float radius = aTo.x * (1.0 - 0.8 * pow(s, 0.85)) * (0.8 + 0.3 * sqrt(t));
    return aFrom + vec3(cos(angle), 0.25 - 0.4 * sin(angle), sin(angle)) * radius;
  }

  vec3 flame(float u, float t) {
    float s = mix(smoothstep(0.35, 1.0, t) * 0.75, 1.0, u) * smoothstep(-0.25, 0.3, t);
    float sway = sin(s * 5.2 - t * aLife.y * 13.0 + aShape.z) * s + sin(aShape.z) * s * s * 0.5;
    return aFrom + aTo * s + vec3(length(aTo) * 0.13 * sway, 0.0, 0.0);
  }

  vec3 wrap(float u, float t) {
    float seconds = t * aLife.y;
    float wound = 1.0 - pow(1.0 - min(1.0, seconds / 0.16), 2.0);
    float loose = 1.0 - smoothstep(0.02, 0.2, seconds);
    float slip = smoothstep(0.7, 1.0, t);
    float angle = aShape.z + u * aShape.w * wound;
    float radius = aTo.y * (1.0 + loose * (0.35 + 0.9 * u * u) + slip * 0.5);
    float height = (sin(angle + aShape.z * 1.7) * 0.14 + (u - 0.5) * 0.16) - slip * slip * 0.45;
    return aFrom + vec3(aTo.x, 0.0, aTo.z) * seconds + vec3(cos(angle) * radius, height, sin(angle) * radius);
  }

  float girth(float u) {
    return (0.35 + 0.65 * pow(max(0.0, sin(3.1416 * clamp(u * 0.82 + 0.16, 0.0, 1.0))), 0.7)) * (1.0 - 0.55 * u * u * u) * min(1.0, (1.0 - u) * 14.0 + 0.1);
  }

  vec3 pathAt(float u, float t) {
    if (aShape.x > 8.5) return wrap(u, t);
    if (aShape.x > 7.5) return flame(u, t);
    if (aShape.x > 6.5) return curl(u, t);
    if (aShape.x > 5.5) return cord(u, t);
    if (aShape.x > 4.5) return cut(u, t);
    if (aShape.x > 3.5) return whip(u, t);
    if (aShape.x > 2.5) return blade(u, t);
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
    vState = vec3(aShape.x > 3.5 && aShape.x < 4.5 ? t * aLife.y : t, aShape.x, aShape.z);
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (isOver()) return;
    vec3 here = (viewMatrix * vec4(pathAt(u, t), 1.0)).xyz;
    vec3 next = (viewMatrix * vec4(pathAt(u + 0.02, t), 1.0)).xyz;
    vec3 before = (viewMatrix * vec4(pathAt(u - 0.02, t), 1.0)).xyz;
    vec3 across = normalize(cross(next - before + vec3(0.00001), here));
    float taper = aShape.x > 8.5 ? pow(max(0.0, sin(3.1416 * clamp(u * 0.94 + 0.03, 0.0, 1.0))), 0.4) : aShape.x > 7.5 ? sin(3.1416 * pow(clamp(u, 0.0, 1.0), 0.6)) * (1.0 - 0.5 * t) : aShape.x > 6.5 ? pow(max(0.0, sin(3.1416 * clamp(u * 0.9 + 0.06, 0.0, 1.0))), 0.6) : aShape.x > 5.5 ? min(1.0, (1.0 - t) * aLife.y * 10.0) : aShape.x > 4.5 ? pow(max(0.0, sin(3.1416 * pow(u, 1.4))), 0.8) : aShape.x > 3.5 ? girth(u) : aShape.x > 2.5 ? max(0.0, sin(3.1416 * u)) : aShape.x < 1.5 ? sqrt(max(0.0, sin(3.1416 * u))) : 1.0;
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
    if (vState.y > 8.5) {
      float fibre = noise(vec2(vSpot.y * 5.0 + vState.z, vSpot.x * 4.5)) * 0.6 + noise(vec2(vSpot.y * 9.0 + vState.z * 3.0, vSpot.x * 9.0)) * 0.4;
      float inside = 1.0 - edge + (fibre - 0.5) * 0.5;
      vec3 silk = mix(vDeep, vBright, smoothstep(0.1, 0.5, inside));
      float solid = smoothstep(0.0, 0.14, inside) * smoothstep(0.0, 0.1, fibre + 0.75 - smoothstep(0.6, 1.0, t) * 1.6);
      if (solid < 0.01) discard;
      gl_FragColor = vec4(silk * solid, solid);
      return;
    }
    if (vState.y > 7.5) {
      float torn = noise(vec2(vSpot.x * 2.0 + vState.z, vSpot.y * 4.0 - t * 5.0));
      float rim = edge + (torn - 0.5) * 0.5;
      vec3 fire = mix(vDeep, vBright, smoothstep(1.0, 0.35, rim));
      fire = mix(fire, vec3(${tone('#e4f0f8').join(', ')}), smoothstep(0.5, 0.0, rim) * (0.85 - 0.8 * vSpot.y));
      float solid = smoothstep(1.0, 0.75, rim) * smoothstep(1.0, 0.7, t) * 0.92;
      if (solid < 0.01) discard;
      gl_FragColor = vec4(fire * solid, solid);
      return;
    }
    if (vState.y > 6.5) {
      float combed = noise(vec2(vSpot.y * 2.2 + vState.z, vSpot.x * 4.5));
      float strands = 0.5 + 0.5 * cos(vSpot.x * 15.7 + combed * 3.0);
      vec3 breath = mix(vDeep, vBright, smoothstep(0.3, 0.95, strands * 0.75 + combed * 0.35));
      float worn = noise(vec2(vSpot.y * 9.0 + vState.z * 3.0, vSpot.x * 3.0));
      float solid = smoothstep(1.0, 0.7, edge + (worn - 0.5) * 0.5) * mix(0.3, 0.88, smoothstep(0.2, 0.75, strands - edge * 0.15));
      solid *= smoothstep(0.0, 0.25, worn + 0.9 - smoothstep(0.45, 1.0, t) * 2.0) * smoothstep(0.0, 0.18, vSpot.y) * smoothstep(1.0, 0.94, vSpot.y);
      if (solid < 0.01) discard;
      gl_FragColor = vec4(breath * solid, solid);
      return;
    }
    if (vState.y > 5.5) {
      float lay = fract(vSpot.y * vState.z - vSpot.x * 0.7);
      float strand = sin(3.1416 * lay);
      vec3 silk = mix(vec3(${tone(SILK[0]).join(', ')}), vec3(${tone(SILK[1]).join(', ')}), smoothstep(0.0, 0.7, strand) * (0.5 + 0.5 * sqrt(max(0.0, 1.0 - edge * edge))));
      float solid = smoothstep(1.0, 0.8, edge + 0.16 * (1.0 - strand)) * smoothstep(0.0, 0.012, min(vSpot.y, 1.0 - vSpot.y));
      if (solid < 0.01) discard;
      gl_FragColor = vec4(silk * solid, solid);
      return;
    }
    if (vState.y > 4.5) {
      float brushed = noise(vec2(vSpot.x * 5.0, vSpot.y * 2.0 + vState.z));
      vec3 steel = vDeep * (0.8 + 0.45 * brushed);
      steel = mix(steel, vBright, smoothstep(0.35, 0.6, vSpot.x));
      steel = mix(steel, vec3(0.94, 0.96, 1.0), smoothstep(0.72, 0.86, vSpot.x) * 0.8);
      float solid = smoothstep(1.0, 0.9, edge) * smoothstep(1.0, 0.65, t) * 0.96;
      if (solid < 0.01) discard;
      gl_FragColor = vec4(steel * solid, solid);
      return;
    }
    if (vState.y > 3.5) {
      float around = asin(clamp(vSpot.x, -1.0, 1.0));
      vec2 skin = vec2(vSpot.y * 5.0 - t * 7.0, around * 1.3 + vSpot.y * 6.0 + vState.z);
      float streak = noise(skin) * 0.65 + noise(skin * vec2(2.3, 2.1) + 7.0) * 0.35;
      float fine = noise(skin * vec2(1.4, 3.1) + 21.0);
      vec3 water = mix(vDeep, vec3(0.09, 0.35, 0.25), smoothstep(0.2, 0.38, streak));
      water = mix(water, vec3(0.17, 0.5, 0.35), smoothstep(0.36, 0.5, streak));
      water = mix(water, vBright, smoothstep(0.52, 0.74, streak));
      water = mix(water, vec3(0.85, 0.71, 0.4), smoothstep(0.7, 0.76, fine));
      water *= 0.72 + 0.4 * sqrt(max(0.0, 1.0 - edge * edge)) - 0.12 * vSpot.x;
      water = mix(water, vBright * 1.05, smoothstep(0.7, 0.95, edge) * 0.5);
      float torn = smoothstep(${(WHIP_HIT + 0.06).toFixed(2)}, ${(WHIP_HIT + 0.34).toFixed(2)}, t);
      float left = smoothstep(0.0, 0.1, noise(vec2(vSpot.y * 9.0 + vState.z, vSpot.x * 1.5)) * 0.6 + vSpot.y * 0.4 + 0.12 - torn * 1.15);
      float solid = smoothstep(1.0, 0.86, edge) * left * 0.96;
      if (solid < 0.01) discard;
      gl_FragColor = vec4(water * solid, solid);
      return;
    }
    if (vState.y > 2.5) {
      float body = smoothstep(1.0, 0.72, edge) * smoothstep(1.0, 0.6, t);
      vec3 metal = mix(vDeep, vBright, smoothstep(0.85, 0.35, edge));
      metal = mix(metal, vec3(1.0), smoothstep(0.35, 0.1, edge) * (1.0 - t));
      gl_FragColor = vec4(metal * body, body);
      return;
    }
    if (vState.y > 1.5) {
      float halo = pow(max(0.0, 1.0 - edge), 2.0) * (1.0 - t);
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

  blade(element: RibbonElement, at: THREE.Vector3, { radius, tilt, turn }: { radius: number; tilt: number; turn: number }, width: number, span: number): void {
    this.lay(element, 'blade', at, [radius, tilt, 0], [width, turn, 0], span);
  }

  whip(from: THREE.Vector3, to: THREE.Vector3, width: number, turn: number, span: number): void {
    this.lay('jade', 'whip', from, to.toArray(), [width, turn, 0], span);
    for (const strand of STRANDS) this.lay('jade', 'whip', from, to.toArray(), [width * 0.24, turn + strand * 2, width * 1.7], span);
  }

  cut(element: RibbonElement, from: THREE.Vector3, to: THREE.Vector3, width: number, bow: number, span: number): void {
    this.lay(element, 'cut', from, to.toArray(), [width, bow, 0], span);
  }

  cord(from: THREE.Vector3, to: THREE.Vector3, width: number, sag: number, span: number, start = from, thrown = THROWN): void {
    this.add(span, { aFrom: from.toArray(), aTo: to.toArray(), aDeep: [thrown, 0, 0], aBright: start.toArray(), aShape: [paths.cord, width, Math.max(1, from.distanceTo(to) / (width * TWIST)), sag] });
  }

  curl(at: THREE.Vector3, radius: number, turn: number, width: number, span: number): void {
    this.lay('breath', 'curl', at, [radius, 0, 0], [width, turn, 0], span);
  }

  flame(at: THREE.Vector3, way: THREE.Vector3, width: number, turn: number, span: number): void {
    this.lay('foxfire', 'flame', at, way.toArray(), [width, turn, 0], span);
  }

  wrap(at: THREE.Vector3, pace: THREE.Vector3, radius: number, width: number, turn: number, arc: number, span: number): void {
    this.lay('cobweb', 'wrap', at, [pace.x, radius, pace.z], [width, turn, arc], span);
  }

  private lay(element: RibbonElement, path: keyof typeof paths, from: THREE.Vector3, to: number[], shape: number[], span: number): void {
    const [deep, bright] = palettes[element];
    this.add(span, { aFrom: from.toArray(), aTo: to, aDeep: tone(deep), aBright: tone(bright), aShape: [paths[path], ...shape] });
  }
}
