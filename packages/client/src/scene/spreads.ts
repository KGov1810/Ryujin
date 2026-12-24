import * as THREE from 'three';
import { isCalm } from './motion.ts';
import { Pool, noise } from './pool.ts';

const CAPACITY = 256;
const STEPS = 12;
const NEIGHBOURS = 8;
const EPSILON = 0.01;
/** How far the pull of a cell goes, in widths: its shore lies at about two thirds of it. */
const PULL = 0.75;
/** Share of `grow` the front takes to reach the last cell; each spot fills up during the rest. */
const TRAVEL = 0.62;
const EBB = 0.35;
/** Turns the strength of the pull into a distance to the shore, in widths. */
const SHORE = 0.52;
const FINEST = 2.6;
const NATURAL_WIDTH = 2.4;
const AREA = { x: -5, z: -5, width: 22, depth: 26 };
const DENSITY = 4;
const LOWEST = -0.2;
const RISE = 1.6;

const looks = ['water', 'scorch'] as const;

export type SpreadLook = (typeof looks)[number];

export interface SpreadStyle {
  /** Where the water or the fire comes from. */
  from: THREE.Vector3;
  /** Distance from `from` that the front has crossed when `grow` ends. */
  reach: number;
  /** How wide the ground is covered around each cell: one number, or one per cell. */
  width: number | readonly number[];
  grow: number;
  hold: number;
  /** Seconds, counted from the end of `hold`, for the water to withdraw or the embers to go out. */
  ebb?: number;
  /** Seconds, counted from the end of `hold`, for the damp ground or the ash to be gone. */
  fade: number;
}

const each = (write: (i: number) => string): string => Array.from({ length: NEIGHBOURS }, (_, i) => write(i)).join('\n');

const relief = `
  uniform sampler2D uLand;
  float groundAt(vec2 place) {
    return textureLod(uLand, (place - vec2(${AREA.x}.0, ${AREA.z}.0)) / vec2(${AREA.width}.0, ${AREA.depth}.0), 0.0).r * ${RISE.toFixed(1)} - ${(-LOWEST).toFixed(1)};
  }
`;

const vertexShader = `
  ${relief}
  attribute vec3 aSpot;
  attribute vec4 aFrom;
  attribute vec4 aPace;
  attribute vec3 aLook;
  ${each((i) => `attribute vec3 aNear${i};`)}
  varying vec2 vPlace;
  varying float vGround;
  flat varying float vRank;
  flat varying vec3 vSpot;
  flat varying vec4 vFrom;
  flat varying vec4 vClock;
  flat varying vec3 vLook;
  ${each((i) => `flat varying vec3 vNear${i};`)}

  void main() {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (isOver()) return;
    float seconds = uTime - aLife.x;
    vPlace = aSpot.xy + position.xz * 2.0 * aSpot.z;
    vGround = groundAt(vPlace);
    vRank = float(gl_InstanceID);
    vSpot = aSpot;
    vFrom = aFrom;
    vClock = vec4(seconds, clamp((seconds - aPace.x) / aPace.y, 0.0, 1.0), clamp((seconds - aPace.x) / aPace.z, 0.0, 1.0), aPace.w);
    vLook = aLook;
    ${each((i) => `vNear${i} = aNear${i};`)}
    gl_Position = projectionMatrix * viewMatrix * vec4(vPlace.x, vGround + 0.03, vPlace.y, 1.0);
  }
`;

const fragmentShader = `
  varying vec2 vPlace;
  varying float vGround;
  flat varying vec3 vSpot;
  flat varying vec4 vFrom;
  flat varying vec4 vClock;
  flat varying vec3 vLook;
  ${each((i) => `flat varying vec3 vNear${i};`)}
  flat varying float vRank;
  ${noise}
  ${relief}

  const vec2 SUN = vec2(0.707, -0.707);

  float pull(vec3 cell) {
    vec2 away = vPlace - cell.xy;
    float left = max(0.0, 1.0 - dot(away, away) / max(0.0001, cell.z * cell.z));
    return left * left;
  }

  vec2 slopeOf(vec3 cell) {
    vec2 away = vPlace - cell.xy;
    float square = max(0.0001, cell.z * cell.z);
    return away * max(0.0, 1.0 - dot(away, away) / square) / square;
  }

  float line(float value, float half_) {
    return smoothstep(half_, half_ * 0.3, abs(value));
  }

  vec4 water(vec2 p, float level, float shore, float pixel, vec2 slope, float still) {
    float t = vClock.x * still;
    float edge = level * shore;
    float body = smoothstep(0.0, pixel * 1.5, edge) * mix(1.0 - vClock.y, 1.0, still);

    float drift = noise(p * vec2(0.6, 0.8) + vec2(t * 0.55, t * 0.2) + 5.0);
    float depth = level * 0.78 + (drift - 0.5) * 0.95;
    vec3 color = mix(vec3(0.37, 0.82, 0.9), vec3(0.21, 0.68, 0.86), smoothstep(0.0, 0.16, depth));
    color = mix(color, vec3(0.12, 0.53, 0.79), smoothstep(0.14, 0.4, depth));
    color = mix(color, vec3(0.08, 0.37, 0.68), smoothstep(0.36, 0.68, depth));
    color = mix(color, vec3(0.06, 0.25, 0.55), smoothstep(0.62, 1.05, depth));

    float torn = noise(p * 4.3 + vec2(t * 0.4, 9.0));
    float run = noise(vec2(p.x * 0.5 + p.y * 0.3 + t * 0.9, level * 5.0 + drift * 2.0));
    float white = line(run - 0.5, 0.035) * smoothstep(0.42, 0.6, torn) * smoothstep(0.1, 0.3, level) * 0.55;
    float rim = 0.05 + 0.07 * drift + pixel;
    white = max(white, smoothstep(rim, rim * 0.45, edge) * smoothstep(0.14, 0.42, torn + 0.12));
    white = max(white, line(edge - 0.19 - 0.05 * drift, 0.022 + pixel * 0.5) * smoothstep(0.46, 0.62, torn) * 0.6);

    vec2 grid = p * 1.35;
    vec2 cell = floor(grid);
    float luck = scatter(cell);
    float beat = fract(t * 1.7 + luck * 7.0);
    float ring = length(grid - cell - 0.5 - (vec2(luck, scatter(cell + 17.0)) - 0.5) * 0.5) - 0.24 * beat;
    white = max(white, line(ring, 0.03 + pixel) * (1.0 - beat) * step(0.45, scatter(cell + floor(t * 1.7 + luck * 7.0) + 5.0)) * smoothstep(0.1, 0.3, level) * 0.75 * still);

    float bank = smoothstep(0.34, 0.07, edge) * smoothstep(0.02, 0.07, edge);
    color *= 1.0 - bank * 0.28 * dot(slope, SUN);
    white = max(white, smoothstep(0.5, 0.95, -dot(slope, SUN)) * line(edge - 0.13, 0.035) * 0.7);
    color = mix(color, vec3(0.94, 0.99, 1.0), white);
    return vec4(color, body * max(0.62 + 0.24 * smoothstep(0.0, 0.5, level), white * 0.96));
  }

  // distance to the middle of the plate, to the next one, its luck
  vec3 nearest(vec3 best, vec2 p, vec2 cell) {
    float luck = scatter(cell);
    float far = length(p - cell - 0.5 - (vec2(luck, scatter(cell + 17.0)) - 0.5) * 0.62);
    return far < best.x ? vec3(far, best.x, luck) : vec3(best.x, min(best.y, far), best.z);
  }

  vec3 plate(vec2 p) {
    vec2 cell = floor(p - 0.5);
    vec3 best = nearest(vec3(9.0), p, cell);
    best = nearest(best, p, cell + vec2(1.0, 0.0));
    best = nearest(best, p, cell + vec2(0.0, 1.0));
    return nearest(best, p, cell + 1.0);
  }

  vec4 scorch(vec2 p, float edge, float age, float pixel, vec3 grain, float still) {
    float t = vClock.x * still;
    float warmth = 1.0 - vClock.y;
    float dry = vClock.z;
    float lit = smoothstep(0.0, 0.025, age);
    float inside = smoothstep(0.0, pixel * 1.5, edge);
    float toast = smoothstep(-0.14, 0.0, edge) * 0.5;

    float lump = noise(p * 6.1 + 23.0 + vec2(0.5, 0.1));
    vec3 color = mix(vec3(0.07, 0.045, 0.035), vec3(0.25, 0.18, 0.115), smoothstep(0.3, 0.72, grain.y * 0.6 + grain.z * 0.4));
    color *= 1.0 + (lump - grain.z) * 1.5;
    color = mix(color, vec3(0.5, 0.45, 0.4), smoothstep(0.84, 0.94, noise(p * 9.0 + 50.0)) * smoothstep(0.3, 0.8, age) * 0.55);
    vec3 tile = plate((p + (grain.yz - 0.5) * 0.35) * 1.25);
    float crack = smoothstep(0.075, 0.02, tile.y - tile.x);
    color *= (0.82 + 0.4 * tile.z) * (1.0 - 0.7 * crack);
    color = mix(color, vec3(0.42, 0.39, 0.37) * (0.7 + 0.6 * grain.z), smoothstep(0.1, 0.7, dry) * 0.6);

    float beat = 0.78 + 0.22 * sin(t * 5.0 + grain.x * 23.0);
    float seam = crack * smoothstep(0.45, 0.7, noise(p * 0.9 + 61.0) + 0.12 * (grain.z - 0.5));
    float rim = smoothstep(0.2, 0.03, edge) * smoothstep(0.2, 0.46, grain.y + 0.16 * (grain.z - 0.5));
    vec2 grid = p * 2.7;
    vec2 cell = floor(grid);
    float luck = scatter(cell);
    float coal = smoothstep(0.17, 0.05, length(grid - cell - 0.5 - (vec2(luck, scatter(cell + 17.0)) - 0.5) * 0.6)) * step(0.62, luck) * (0.55 + 0.45 * sin(t * (4.0 + 4.0 * luck) + luck * 60.0));
    float heat = max(max(rim * 0.85, seam * 0.62), coal * 0.7) * beat * smoothstep(0.0, 0.5, warmth + grain.x * 0.35 - 0.2);
    heat = max(heat, smoothstep(0.4, 0.0, age) * (0.8 + 1.1 * (grain.y - 0.5) + 0.7 * (grain.z - 0.5)));
    color = mix(color, vec3(0.42, 0.05, 0.01), smoothstep(0.05, 0.18, heat));
    color = mix(color, vec3(0.86, 0.2, 0.02), smoothstep(0.15, 0.36, heat));
    color = mix(color, vec3(1.0, 0.45, 0.06), smoothstep(0.34, 0.56, heat));
    color = mix(color, vec3(1.0, 0.76, 0.24), smoothstep(0.56, 0.86, heat));

    float gone = smoothstep(0.0, 0.09, grain.x * 0.35 + grain.y * 0.45 + grain.z * 0.2 + min(edge, 0.5) * 0.2 - dry * 0.85 + 0.12) * (1.0 - smoothstep(0.5, 1.0, dry));
    color = mix(vec3(0.3, 0.21, 0.07), color, inside);
    return vec4(color, max(inside * 0.96, toast) * lit * gone);
  }

  void main() {
    float own = pull(vSpot);
    if (own <= 0.0) discard;
    float field = own;
    vec2 slope = slopeOf(vSpot);
    float girth = own * vSpot.z;
    float other;
    ${each((i) => `other = pull(vNear${i}); if (other > own) discard; field += other; girth += other * vNear${i}.z; slope += slopeOf(vNear${i});`)}
    slope /= max(0.0001, length(slope));
    girth /= field;

    field = 1.3 * (1.0 - exp(-1.4 * field));

    float calm = vLook.y;
    float still = 1.0 - calm;
    float scale = vLook.z;
    float pixel = length(vec2(dFdx(vPlace.x), dFdy(vPlace.y))) + 0.001;
    vec2 p = mat2(0.8, 0.6, -0.6, 0.8) * vPlace * scale;
    float shore = vClock.w;
    vec2 away = vPlace - vFrom.xy;
    float far = length(away);
    float late = min(far * vFrom.z, ${TRAVEL.toFixed(2)});
    float room = smoothstep(0.0, 0.4, field);
    float big = noise(p * 0.85 + 3.0);
    float mid = noise(p * 2.3 + 11.0);
    float small = noise(p * 6.1 + 23.0);
    float ground = groundAt(vPlace);
    vec4 result;
    float dark;
    float key;

    if (vLook.x < 0.5) {
      field += ((big - 0.5) * 0.85 + (mid - 0.5) * 0.42 + (small - 0.5) * 0.1) * room - 0.36 - max(0.0, ground - 0.05) * 3.0 - ground * 0.6;
      float open = mix(smoothstep(0.0, 1.0, (vClock.x / vFrom.w - late + (mid - 0.5) * 0.1) / ${(1 - TRAVEL).toFixed(2)}), 1.0, calm);
      field -= (1.0 - open) * 1.85;
      float ebb = vClock.y;
      float ripple = (noise(p * 1.9 + vec2(1.3, -0.7) * vClock.x) - 0.5) * 0.05;
      float level = field + (ripple - smoothstep(0.0, 0.65, ebb) * 0.8 - smoothstep(0.4, 1.0, ebb)) * still;
      result = water(p, level, shore, pixel, slope, still);
      result.a *= mix(1.0, smoothstep(0.0, 0.3, vClock.x), calm);
      float dry = vClock.z;
      float damp = smoothstep(-0.07, 0.1, field + (small - 0.5) * 0.14);
      damp *= 0.4 + 0.16 * smoothstep(0.0, 0.5, field) + (mid - 0.5) * 0.16;
      dark = damp * (1.0 - smoothstep(0.0, 1.0, dry * 1.5 - 0.5 * smoothstep(0.0, 0.85, field + (mid - 0.5) * 0.35)));
      key = dark + result.a * (0.6 + smoothstep(0.0, 0.6, level));
      result.rgb = mix(vec3(0.106, 0.141, 0.063), result.rgb, result.a / max(0.001, result.a + dark * (1.0 - result.a)));
      result.a += dark * (1.0 - result.a);
    } else {
      vec2 way = away / max(0.001, far);
      float claw = noise(way * 3.5 * scale + p * 0.16 + 40.0);
      float outer = smoothstep(0.25, 0.9, far * vFrom.z / ${TRAVEL.toFixed(2)});
      // a thin claw keeps the outline it was given: the noise would cut it into beads
      float rough = smoothstep(0.1, 0.9, girth);
      field += ((claw - 0.5 - 0.12 * outer) * (0.6 + 1.7 * outer) * rough + (mid - 0.5) * 0.5 * rough + (small - 0.5) * (0.2 + 0.35 * rough)) * room - 0.4;
      float age = (vClock.x / vFrom.w - late + ((claw - 0.8) * 0.4 + (mid - 0.5) * 0.22 + (small - 0.5) * 0.12) * min(1.0, far)) * vFrom.w + calm * 9.0;
      result = scorch(p, field * shore, age, pixel, vec3(big, mid, small), still);
      key = result.a;
    }
    if (result.a < 0.015) discard;
    gl_FragColor = vec4(result.rgb * result.a, result.a);
    // where two covers meet, the strongest shows alone: nearer by a hair, measured from the land and not from the coarse patch
    float nearer = 0.05 + 0.06 * key + 1.1 * (ground - vGround) - 0.0001 * vRank;
    gl_FragDepth = gl_FragCoord.z - 0.5 * nearer * gl_FragCoord.w * gl_FragCoord.w;
  }
`;

const isPlaced = ({ x, z }: THREE.Vector3): boolean => Number.isFinite(x) && Number.isFinite(z);
const gapOf = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!);

export class Spreads extends Pool {
  private readonly relief = new THREE.DataTexture(new Uint8Array(AREA.width * AREA.depth * DENSITY ** 2), AREA.width * DENSITY, AREA.depth * DENSITY, THREE.RedFormat);

  constructor() {
    const near = Object.fromEntries(Array.from({ length: NEIGHBOURS }, (_, i) => [`aNear${i}`, 3]));
    super(new THREE.PlaneGeometry(1, 1, STEPS, STEPS).rotateX(-Math.PI / 2).deleteAttribute('normal').deleteAttribute('uv'), CAPACITY, { aSpot: 3, aFrom: 4, aPace: 4, aLook: 3, ...near }, { vertexShader, fragmentShader });
    Object.assign(this.relief, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.object.material.uniforms['uLand'] = { value: this.relief };
    this.object.material.depthWrite = true;
    this.object.renderOrder = 0.5;
    this.land = () => 0;
  }

  set land(height: (x: number, z: number) => number) {
    const { data, width } = this.relief.image as { data: Uint8Array; width: number };
    data.forEach((_, i) => {
      const level = height(AREA.x + ((i % width) + 0.5) / DENSITY, AREA.z + (Math.trunc(i / width) + 0.5) / DENSITY);
      data[i] = THREE.MathUtils.clamp(Math.round(((level - LOWEST) / RISE) * 255), 0, 255);
    });
    this.relief.needsUpdate = true;
  }

  /** Covers the ground around the cells with one uneven shape that grows from `from`, stays, then goes away little by little. */
  cover(look: SpreadLook, cells: readonly THREE.Vector3[], { from, reach, width, grow, hold, fade, ebb = fade * EBB }: SpreadStyle): void {
    const spots: [number, number, number][] = [];
    cells.forEach((at, i) => {
      const size = typeof width === 'number' ? width : (width[i] ?? width[0] ?? 0);
      if (isPlaced(at) && !spots.some((spot) => gapOf(spot, [at.x, at.z]) < EPSILON)) spots.push([at.x, at.z, Math.max(EPSILON, size * PULL)]);
    });
    const start = isPlaced(from) ? [from.x, from.z] : (spots[0]?.slice(0, 2) ?? []);
    const widest = Math.max(...spots.map(([, , pull]) => pull)) / PULL;
    const shared = {
      aFrom: [...start, TRAVEL / Math.max(EPSILON, reach), Math.max(EPSILON, grow)],
      aPace: [grow + hold, Math.max(EPSILON, ebb), Math.max(EPSILON, fade), widest * SHORE],
      aLook: [looks.indexOf(look), isCalm() ? 1 : 0, THREE.MathUtils.clamp(NATURAL_WIDTH / widest, 1, FINEST)],
    };
    for (const spot of spots.slice(0, CAPACITY)) {
      const overlap = (other: readonly number[]): number => spot[2] + other[2]! - gapOf(spot, other);
      const near = spots.filter((other) => other !== spot && overlap(other) > 0).sort((a, b) => overlap(b) - overlap(a));
      this.add(Math.max(EPSILON, grow + hold + fade), { aSpot: spot, ...shared, ...Object.fromEntries(Array.from({ length: NEIGHBOURS }, (_, i) => [`aNear${i}`, near[i] ?? [0, 0, 0]])) });
    }
  }
}
