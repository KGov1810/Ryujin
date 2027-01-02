import * as THREE from 'three';
import { isCalm } from './motion.ts';
import { Pool, noise, tone } from './pool.ts';

const CAPACITY = 320;
const STEPS = 12;
const LANES = 6;
const LIFT = 0.08;
const EXTENT = 1.6;
const MARGIN = 0.12;
const NO_FOLD = 0.92;
const MERGE = 0.04;
const SHARES = [0, 0.25, 0.5, 0.75, 1];
const EPSILON = 0.01;

const looks = {
  mud: { rim: '#a6ff2a', deep: '#5a2386', bright: '#a35fdb' },
  lava: { rim: '#4a0d05', deep: '#d8330a', bright: '#ffc83c' },
  frost: { rim: '#3f86cc', deep: '#7cc4f4', bright: '#e8f7ff' },
  bark: { rim: '#3a2015', deep: '#7d4a2e', bright: '#c79468' },
  void: { rim: '#d6a5ff', deep: '#4313a0', bright: '#7a2df0' },
  gouge: { rim: '#6b4a30', deep: '#3a2a50', bright: '#c39a68' },
  wind: { rim: '#ffffff', deep: '#3fb4bd', bright: '#c4f0ee' },
  ink: { rim: '#e0203c', deep: '#0b080c', bright: '#4a3f50' },
  mercury: { rim: '#2f4a4a', deep: '#6f9691', bright: '#f2fffb' },
  molten: { rim: '#4a1606', deep: '#c8420c', bright: '#ffd25a' },
  sand: { rim: '#8a6a3e', deep: '#c9a972', bright: '#fffaf0' },
  rust: { rim: '#2c1911', deep: '#573222', bright: '#8c5636' },
  jade: { rim: '#c4e8d2', deep: '#2c8562', bright: '#74c6a0' },
  steel: { rim: '#ffffff', deep: '#1d2a3c', bright: '#8fa3b8' },
  lacquer: { rim: '#6e0c12', deep: '#b3161c', bright: '#ee5a48' },
  ridge: { rim: '#3d261a', deep: '#74503a', bright: '#b08d6c' },
  pit: { rim: '#4a2f20', deep: '#150c09', bright: '#8a6146' },
  volute: { rim: '#3c8568', deep: '#74b99b', bright: '#e3f4ea' },
  footprint: { rim: '#6f5836', deep: '#8d7248', bright: '#fff1d2' },
} as const;

export type StreamLook = keyof typeof looks;

const indexes = Object.keys(looks) as StreamLook[];

export interface StreamStyle {
  width: number;
  span: number;
  grow: number;
  tip?: number;
  fade?: number;
  ragged?: number;
  height?: number;
}

const vertexShader = `
  attribute vec4 aFrom;
  attribute vec4 aTo;
  attribute vec4 aBend;
  attribute vec4 aReach;
  attribute vec4 aShape;
  attribute vec4 aPace;
  attribute vec2 aHalf;
  attribute vec3 aRim;
  attribute vec3 aDeep;
  attribute vec3 aBright;
  varying vec4 vSpot;
  varying vec2 vSide;
  varying vec4 vShape;
  varying vec4 vPace;
  varying float vCalm;
  varying vec3 vRim;
  varying vec3 vDeep;
  varying vec3 vBright;

  void main() {
    float seconds = uTime - aLife.x;
    float calm = aPace.w;
    float left = aLife.y - seconds;
    float start = clamp(seconds / aPace.y, 0.0, 1.0);
    float grown = mix(start * (2.0 - start), 1.0, calm);
    float leaving = clamp(1.0 - left / aPace.z, 0.0, 1.0);
    float head = aPace.x * grown * (1.0 - leaving * leaving * (1.0 - calm) * step(aShape.x, 10.5));
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (isOver() || aFrom.w > head) return;

    float u = position.y + 0.5;
    float size = aTo.w - aFrom.w;
    vec2 a = aBend.xy * size;
    vec2 b = aBend.zw * size;
    vec2 chord = aTo.xz - aFrom.xz;
    vec2 place = aFrom.xz + u * (a + u * (3.0 * chord - 2.0 * a - b + u * (a + b - 2.0 * chord)));
    vec2 ahead = a + u * (2.0 * (3.0 * chord - 2.0 * a - b) + u * 3.0 * (a + b - 2.0 * chord));
    ahead = u <= 0.0 ? aBend.xy : u >= 1.0 ? aBend.zw : normalize(ahead);
    if (u >= 1.0) place = aTo.xz;
    vec2 reach = u >= 1.0 ? aReach.zw : mix(aReach.xy, aReach.zw, u);
    float along = u >= 1.0 ? aTo.w : mix(aFrom.w, aTo.w, u);
    float level = u >= 1.0 ? aTo.y : mix(aFrom.y, aTo.y, u);
    float share = along / aPace.x;
    float halfWidth = max(0.005, mix(aHalf.x, aHalf.y, share));
    float widest = halfWidth * ${EXTENT.toFixed(2)} + ${MARGIN.toFixed(2)};
    float shore = halfWidth / widest;
    float lane = abs(position.x) * 2.0;
    float across = sign(position.x) * (lane < 0.1 ? 0.0 : lane < 0.5 ? shore * 0.45 : lane < 0.8 ? shore * 0.85 : 1.0);
    vSide = vec2(-ahead.y, ahead.x);
    place += vSide * across * (across < 0.0 ? reach.x : reach.y);
    level += (0.04 + halfWidth * 0.07) * min(1.0, along / halfWidth) * (lane < 0.1 ? 1.0 : lane < 0.5 ? 0.6 : lane < 0.8 ? 0.12 : 0.0) + aShape.w * sin(3.1416 * share);

    vSpot = vec4(along, across * widest, halfWidth, head);
    vShape = vec4(aShape.xyz, 1.0 / (0.22 + aHalf.x));
    vPace = vec4(aPace.x, seconds * (1.0 - calm), smoothstep(aPace.y, max(aPace.y + 0.01, aLife.y - aPace.z * 0.5), seconds), leaving);
    vCalm = calm;
    vRim = aRim;
    vDeep = aDeep;
    vBright = aBright;
    gl_Position = projectionMatrix * viewMatrix * vec4(place.x, level, place.y, 1.0);
  }
`;

const fragmentShader = `
  varying vec4 vSpot;
  varying vec2 vSide;
  varying vec4 vShape;
  varying vec4 vPace;
  varying float vCalm;
  varying vec3 vRim;
  varying vec3 vDeep;
  varying vec3 vBright;
  ${noise}

  const vec2 SUN = vec2(0.707, -0.707);

  vec4 nearest(vec4 best, vec2 p, vec2 cell) {
    float luck = scatter(cell);
    vec2 away = p - cell - 0.5 - (vec2(luck, scatter(cell + 17.0)) - 0.5) * 0.62;
    float far = length(away);
    return far < best.x ? vec4(far, best.x, luck, away.x) : vec4(best.x, min(best.y, far), best.zw);
  }

  vec4 plate(vec2 p) {
    vec2 cell = floor(p - 0.5);
    vec4 best = nearest(vec4(9.0), p, cell);
    best = nearest(best, p, cell + vec2(1.0, 0.0));
    best = nearest(best, p, cell + vec2(0.0, 1.0));
    return nearest(best, p, cell + 1.0);
  }

  void main() {
    float look = vShape.x;
    float seed = vShape.y;
    float ragged = vShape.z;
    float scale = vShape.w;
    float s = vSpot.x;
    float w = vSpot.z;
    float behind = vSpot.w - s;
    if (behind <= 0.0) discard;
    float seconds = vPace.y;
    float late = vPace.z;
    float leaving = vPace.w;

    vec2 grain = vec2(s, vSpot.y) * scale + seed * 40.0;
    float rough = noise(grain * vec2(1.0, 0.7)) * 0.62 + noise(grain * vec2(2.7, 2.0) + 9.0) * 0.38 - 0.5;
    float d = vSpot.y + ragged * w * 0.22 * (sin(s * scale * 1.7 + seed * 30.0) + 0.5 * sin(s * scale * 3.9 + seed * 50.0));
    float side = d < 0.0 ? -1.0 : 1.0;
    bool pointed = look > 1.5 && look < 2.5 || look > 3.5 && look < 4.5 || look > 5.5 && look < 6.5;
    float tip = min(w * (pointed ? 3.2 : 1.15) + 0.02, vPace.x * 0.5);
    float inset = min(behind, s) - min(0.1, w * 0.2);
    float lack = min(0.0, inset);
    inset = max(0.0, inset);
    float cap = min(1.0, inset / tip);
    float blunt = pow(1.0 - cap, 3.0);
    float full = w * (1.0 + ragged * 1.3 * rough);
    if (look > 6.5 && look < 7.5) full *= 0.6 + 0.4 * smoothstep(0.0, w * 6.0, behind);
    float edge = pointed ? full * cap * (1.6 - 0.6 * cap) - abs(d) : full - length(vec2((1.0 - cap) * full, d));
    cap = pointed ? cap * (1.6 - 0.6 * cap) : sqrt(cap * (2.0 - cap));
    float body = full * cap;
    edge = min(edge, w * ${EXTENT.toFixed(2)} + ${MARGIN.toFixed(2)} - abs(vSpot.y)) + lack * 1.5;
    float pixel = length(vec2(dFdx(vSpot.y), dFdy(vSpot.y))) + 0.001;
    if (edge < -0.2 - (pointed ? 0.45 * w : 0.0) && (look < 7.5 || look > 8.5)) discard;
    float x = d / max(0.001, body);
    float solid = smoothstep(0.0, pixel * 1.5, edge);
    vec2 ahead = vec2(vSide.y, -vSide.x);
    float slope = x * x * x;
    vec2 normal = vSide * slope + ahead * (behind < s ? 1.0 : -1.0) * blunt;
    float light = dot(normal, SUN);
    float shade = smoothstep(-0.13, 0.02, edge) * smoothstep(0.0, 0.06, min(behind, s)) * (0.24 - 0.2 * dot(vSide * side, SUN));
    vec3 color;
    float alpha = solid;

    if (look < 0.5) {
      float folds = noise(vec2(s * 0.9 - seconds * 1.1, d * 3.4) * min(scale, 1.6) + seed * 20.0 + rough * 1.4);
      color = mix(vDeep * 0.72, vDeep * 1.25, smoothstep(0.25, 0.5, folds));
      color = mix(color, vBright, smoothstep(0.52, 0.8, folds) * 0.75);
      color *= 1.0 + light * 0.55;
      float line = min(0.1, w * 0.3);
      color = mix(color, vDeep * 0.5, smoothstep(line * 1.7, line, edge) * 0.8);
      color = mix(color, vRim * (1.05 + light * 0.1), smoothstep(line + pixel, line - pixel, edge));
      float shine = smoothstep(0.1, 0.03, abs(edge - w * 0.42)) * smoothstep(0.08, 0.35, x * dot(vSide, SUN)) * smoothstep(0.42, 0.68, noise(vec2(s * 1.3 * scale - seconds * 0.8, seed * 60.0))) * (1.0 - blunt);
      color = mix(color, vec3(0.96, 0.88, 1.0), shine * 0.85);
    } else if (look < 1.5) {
      vec2 flow = vec2(s * 0.75 - seconds * 1.6, d * 2.6) * min(scale, 1.5) + seed * 20.0;
      float heat = noise(flow + rough) * 0.62 + noise(flow * vec2(2.1, 1.9) + 5.0) * 0.38;
      heat = smoothstep(0.2, 0.72, heat) * smoothstep(0.0, w * 0.5, edge) + 0.12;
      float cold = smoothstep(0.15, 0.7, late);
      heat = clamp(heat + smoothstep(w * 1.4, 0.0, behind) * 0.3, 0.0, 1.0) * (1.0 - cold * 0.72);
      color = mix(vRim, vDeep, smoothstep(0.0, 0.26, heat));
      color = mix(color, vec3(1.0, 0.5, 0.08), smoothstep(0.24, 0.55, heat));
      color = mix(color, vBright, smoothstep(0.55, 0.85, heat));
      vec4 tile = plate((vec2(s - seconds * 0.25, d) + rough * 0.2) * vec2(1.9, 2.3) + seed * 30.0);
      float gap = tile.y - tile.x;
      float crust = step(0.76 - cold * 0.5, tile.z) * smoothstep(0.0, 0.05, gap - 0.24 + 0.17 * cold - (tile.z - 0.7) * 0.2) * smoothstep(0.0, 0.05, edge);
      color = mix(color, vec3(0.17, 0.14, 0.14) * (0.75 + tile.z * 0.6 + tile.w * dot(ahead, SUN) * 0.8 - smoothstep(0.35, 0.1, gap) * 0.3), crust);
      color = mix(vRim * 0.6, color, smoothstep(0.0, 0.07, edge));
      float kept = smoothstep(0.0, 0.2, 1.2 - tile.z - 1.25 * smoothstep(0.88, 1.0, late));
      alpha = solid * kept;
      shade *= kept;
    } else if (look < 2.5) {
      float pitch = max(0.3, w * 1.15);
      float slant = s + abs(d) * 0.7;
      float row = floor(slant / pitch);
      float part = fract(slant / pitch);
      float luck = scatter(vec2(row, side + seed * 60.0));
      float barb = w * cap * (0.5 + (0.45 + 0.4 * luck) * part + 0.16 * abs(fract(part * 3.0 + luck) - 0.5) + ragged * 0.4 * rough);
      edge = min(edge + 0.45 * w, barb - abs(d)) + lack;
      alpha = solid = smoothstep(0.0, pixel * 1.5, edge);
      shade = smoothstep(-0.1, 0.02, edge) * 0.3;
      float facet = scatter(vec2(row * 2.0 + step(0.55, part), side * 3.0 + floor(abs(d) / w * 2.6 + part * 0.7) + seed * 40.0));
      color = mix(vDeep, vBright, facet * facet * 0.8);
      color *= 1.0 + 0.14 * dot(vSide * side, SUN);
      float line = 0.012 + 0.014 * w;
      float vein = smoothstep(line + pixel, line, abs(d) * 0.8);
      vein = max(vein, smoothstep(line + pixel, line, abs(part - 0.8) * pitch * 0.8) * step(abs(d), w * 0.8) * step(0.25, luck));
      color = mix(color, vec3(1.0), vein * 0.9);
      color = mix(vRim, color, smoothstep(0.035, 0.045 + pixel, edge));
    } else if (look < 3.5) {
      float twist = noise(vec2(s * 0.9 * scale, x * 2.6 + s * 0.8 * scale) + seed * 30.0);
      float groove = noise(vec2(s * 0.8 * scale, x * 5.5 + s * 1.5 * scale + twist * 2.0) + seed * 20.0);
      color = mix(vDeep * 0.62, vDeep * 1.12, smoothstep(0.25, 0.55, groove));
      color = mix(color, vBright, smoothstep(0.58, 0.82, groove) * 0.8);
      color = mix(color, vec3(0.36, 0.5, 0.16), smoothstep(0.62, 0.74, twist) * 0.75);
      color *= 0.96 + light * 0.75 - 0.42 * slope * slope;
      color = mix(vRim, color, smoothstep(0.0, 0.05, edge));
      shade *= 1.4;
    } else if (look < 4.5) {
      float beat = s / max(0.3, w * 1.25) + seed * 9.0 + side * 0.23;
      float luck = scatter(vec2(floor(beat), side));
      float peak = 0.3 + luck * 0.4;
      float zig = fract(beat) < peak ? fract(beat) / peak : (1.0 - fract(beat)) / (1.0 - peak);
      float zag = abs(fract(beat * 2.3) - 0.5) * 2.0;
      float outer = body * (0.72 + (0.34 + 0.4 * luck) * zig * zig + 0.07 * zag);
      edge = min(edge + 0.35 * w, outer - abs(d)) + lack;
      alpha = solid = smoothstep(0.0, pixel * 1.5, edge);
      float inner = body * (0.46 + 0.07 * zag + 0.1 * zig);
      float hole = inner - abs(d);
      float line = 0.022 + pixel * 0.6;
      color = mix(vBright, vDeep, step(fract(beat), peak) * 0.75);
      color *= 1.1 + 0.3 * dot(vSide * side, SUN) - 0.3 * smoothstep(0.0, outer - inner, edge);
      float wall = hole - max(0.0, -vSide.y * clamp(d / inner, -1.0, 1.0)) * w * 0.45 + 0.08 * (zag - 0.5);
      vec3 pit = mix(vec3(0.02, 0.0, 0.06), vDeep * 0.5, step(wall, w * 0.1));
      pit = mix(pit, vDeep * 0.95, step(wall, -w * 0.12));
      vec2 sky = vec2(s, d) * 3.6 + seed * 30.0;
      float spark = scatter(floor(sky));
      vec2 ray = abs(fract(sky) - 0.35 - spark * 0.3);
      float star = smoothstep(0.012, 0.002, ray.x * ray.y) * smoothstep(0.34, 0.08, ray.x + ray.y) * step(0.6, spark) * (0.7 + 0.3 * sin(seconds * 7.0 + spark * 60.0));
      pit += vec3(1.0, 0.92, 0.85) * star * smoothstep(0.02, 0.1, wall);
      color = mix(color, pit, smoothstep(0.0, pixel * 1.5, hole));
      color = mix(color, vRim, smoothstep(line, line * 0.4, abs(hole)) * 0.6);
      color = mix(color, vRim, smoothstep(line * 1.6, line * 0.8, edge));
      shade *= 0.8;
    } else if (look < 5.5) {
      float clods = noise(vec2(s, d) * 3.6 + seed * 30.0) * 0.55 + noise(vec2(s, d) * 8.0 + seed * 10.0) * 0.45;
      float clodsUp = noise((vec2(s, d) + vec2(dot(ahead, SUN), dot(vSide, SUN)) * 0.09) * 3.6 + seed * 30.0);
      float relief = clods - clodsUp * 0.55 - 0.22;
      edge += min(0.0, clods - 0.62) * w * 0.55;
      alpha = solid = smoothstep(0.0, pixel * 1.5, edge);
      vec4 lump = plate(vec2(s, d) * 4.2 + rough * 0.8 + seed * 20.0);
      float inner = body * 0.6 * (1.0 + (clods - 0.5) * 0.7);
      float hole = inner - abs(d);
      color = mix(vRim, vBright, smoothstep(0.2, 0.75, clods * 0.6 + lump.z * 0.4));
      color *= 0.72 + 0.34 * smoothstep(0.0, 0.3, lump.y - lump.x) + lump.w * dot(ahead, SUN) * 0.7;
      color *= 0.95 + relief * 1.6 + 0.3 * dot(vSide, SUN) * x * (hole + 0.14 * w > 0.0 ? -1.0 : 1.0);
      float deepness = smoothstep(0.0, w * 0.35, hole + vSide.y * clamp(d / inner, -1.0, 1.0) * w * 0.22);
      vec3 pit = mix(vRim * 0.62, mix(vDeep, vec3(0.36, 0.28, 0.36), clods * 0.7), deepness);
      float glow = (1.0 - smoothstep(0.25, 0.85, late)) * (0.35 + 0.65 * smoothstep(0.25, 0.65, noise(vec2(s * 1.2 - seconds * 0.3, d * 2.0) + seed * 50.0))) * deepness;
      pit = mix(pit, mix(vec3(0.85, 0.2, 0.1), vec3(1.0, 0.72, 0.4), smoothstep(0.5, 1.0, glow)), min(1.0, glow * 1.3));
      color = mix(color, pit, smoothstep(0.0, 0.05, hole));
      color = mix(color, vRim * 0.5, smoothstep(0.06, 0.0, abs(hole + 0.02)) * 0.5);
      shade *= 1.2;
    } else if (look < 6.5) {
      float waft = noise(vec2(s * 0.9 - seconds * 2.6, d * 2.2) * min(scale, 1.4) + seed * 20.0);
      float streak = noise(vec2(s * 0.45 - seconds * 1.6, x * 6.0) + seed * 30.0);
      float veil = 0.36 + 0.26 * smoothstep(0.3, 0.7, waft);
      float line = 0.02 + pixel * 0.6;
      float crest = smoothstep(line * 1.8, line * 0.6, abs(edge - line * 1.4)) * (side > 0.0 ? 0.95 : 0.5 * smoothstep(0.35, 0.6, waft));
      crest = max(crest, smoothstep(0.66, 0.76, streak) * 0.55 * smoothstep(0.0, 0.1, edge));
      color = mix(mix(vDeep, vBright, waft), vRim, crest);
      alpha = solid * max(veil, crest) * (1.0 - leaving);
      shade = 0.0;
    } else if (look < 7.5) {
      float hair = noise(vec2(s * 0.25 * scale + seed * 30.0, x * 6.0 + seed * 70.0)) * 0.6 + noise(vec2(seed * 50.0, x * 14.0 + seed * 20.0)) * 0.4;
      float bristle = smoothstep(0.28, 0.72, hair);
      float dry = max(max(0.95 - behind / (w * 5.5), 0.34 - s / (w * 4.0)), leaving * 0.9);
      float wetness = bristle + 0.12 - dry;
      float gone = smoothstep(0.0, 0.05 + pixel, wetness);
      float red = max(smoothstep(0.07 + pixel, 0.045, edge), smoothstep(0.22, 0.1, wetness));
      color = mix(vDeep, vBright, smoothstep(0.62, 0.8, noise(vec2(s * 0.5, x * 4.0) + seed * 20.0)) * 0.55);
      color = mix(color, vRim, red);
      alpha = solid * gone;
      shade *= 0.5 * gone;
    } else if (look < 8.5) {
      vec2 ground = ahead * (s - vPace.x * 0.5) + vSide * vSpot.y;
      vec2 spot = vec2((s - vPace.x * 0.5) / (vPace.x * 0.38), vSpot.y / w);
      float far = length(spot);
      if (w > 0.8 && ragged < 0.0) {
        float eaten = mix(smoothstep(0.2, 0.55, seconds), 1.0, vCalm);
        float disc = mix(smoothstep(0.0, 0.16, seconds), 1.0, vCalm) - far;
        float gone = smoothstep(0.84, 1.0, late);
        vec2 shadow = spot + vec2(0.0, 0.42 + 1.9 * (1.0 - eaten) - 0.24 * gone);
        float bite = length(shadow) - 0.73 - 0.44 * gone;
        float lit = min(disc, bite);
        float moon = smoothstep(0.0, pixel * 1.5, lit * w);
        float depth = clamp(disc / max(0.01, disc + bite) + (noise(ground * 1.7 + seed * 20.0) - 0.5) * 0.5, 0.0, 1.0);
        color = mix(vec3(0.6, 0.68, 0.94), vec3(0.93, 0.94, 0.95), smoothstep(0.0, 0.45, depth));
        color = mix(color, vec3(0.62, 0.67, 0.86), smoothstep(0.5, 0.75, noise(ground * 1.1 + seed * 40.0)) * 0.6);
        color = mix(color, vec3(0.45, 0.5, 0.8), smoothstep(0.5, 1.0, depth) * 0.9);
        vec4 pit = plate(ground * 1.35 + seed * 30.0);
        float size = (0.13 + 0.17 * pit.z) * smoothstep(0.02, 0.14, lit);
        float bowl = smoothstep(size, size - 0.05, pit.x);
        color = mix(color, vec3(0.98, 0.98, 0.92), smoothstep(size + 0.09, size, pit.x) * step(0.05, size) * smoothstep(-0.1, 0.1, pit.w) * 0.8);
        color = mix(color, vec3(0.5, 0.55, 0.78) * (1.0 - 0.9 * pit.w), bowl * 0.85);
        color = mix(color, vec3(1.0), smoothstep(0.045, 0.02, disc));
        vec2 sky = ground * 3.2 + seed * 30.0;
        float spark = scatter(floor(sky));
        vec2 ray = abs(fract(sky) - 0.35 - spark * 0.3);
        float star = smoothstep(0.02, 0.004, ray.x * ray.y) * smoothstep(0.36, 0.08, ray.x + ray.y) * step(0.45, spark) * (0.65 + 0.35 * sin(seconds * 8.0 + spark * 60.0));
        float night = smoothstep(0.0, 0.03, disc) * smoothstep(mix(1.6, 0.42, eaten), 0.04, -bite) * step(bite, 0.0) * mix(1.0, smoothstep(-0.35, 0.3, shadow.y / 0.73), eaten);
        float halo = pow(smoothstep(0.31, 0.0, -disc), 2.0) * step(disc, 0.0) * smoothstep(0.0, 0.3, bite) * 0.6;
        color = mix(mix(mix(vec3(0.2, 0.22, 0.62), vec3(0.06, 0.05, 0.26), night), vec3(0.92, 0.95, 1.0), star), color, moon);
        color = mix(color, vec3(0.6, 0.7, 1.0), step(disc, 0.0));
        alpha = max(max(moon, night * 0.9), halo) * (1.0 - smoothstep(0.985, 1.0, late));
        solid = 1.0;
        edge = moon * w;
      } else if (ragged < 0.0) {
        float split = mix(smoothstep(0.03, 0.2, seconds), 1.0, vCalm);
        alpha = 0.0;
        for (int i = 0; i < 2; i++) {
          float far = float(i);
          vec2 p = vec2(s / vPace.x - far * split * 0.09, vSpot.y / w - (far * 1.05 - 0.3) * split * 0.75);
          float half_ = p.x < 0.28 ? 0.14 + 0.2 * p.x : p.x < 0.64 ? 0.42 + 0.2 * sin((p.x - 0.28) * 8.7) : p.x < 0.7 ? 0.2 : 4.0 * (0.94 - p.x);
          float part = min(half_ - abs(p.x < 0.28 ? abs(p.y) - 0.38 + 0.6 * p.x : p.y), 6.0 * min(p.x, 0.94 - p.x));
          part = max(part, min(0.045 - abs(p.y - 0.55 - 0.35 * p.x), 6.0 * (p.x - 0.12)));
          part = min(part, (far - 0.5) * 12.0 * (p.x - 0.5 + 0.1 * p.y));
          alpha = max(alpha, smoothstep(0.0, pixel * 1.5, part * w));
        }
        float dust = noise(vSpot.xy * 9.0 + seed * 30.0);
        color = mix(vec3(0.1, 0.08, 0.28), vec3(0.24, 0.2, 0.55), dust * dust);
        alpha *= 0.85 * smoothstep(0.0, 0.2, dust + 0.15 - 1.4 * smoothstep(0.5, 1.0, late));
        solid = 1.0;
        edge = 0.0;
      } else {
        float wave = noise(vec2(s * 0.8 - seconds * 0.7, d * 1.4) * min(scale, 1.6) + seed * 20.0) - 0.5;
        float facing = dot(vSide, vec2(0.45, -0.89));
        float sky = x * facing / (abs(facing) * 0.75 + 0.2) + blunt * (behind < s ? 1.0 : -1.0) * dot(ahead, vec2(0.45, -0.89)) + wave * 0.9;
        if (w > 0.8) {
          vec2 way = normalize(ground + 0.001);
          float beating = max(0.0, seconds - 0.42);
          float beat = 2.0 * beating + 0.6 * beating * beating;
          float shore = mix(1.0 - pow(1.0 - min(1.0, seconds / 0.4), 3.0), 1.0, vCalm) * (1.0 - smoothstep(0.93, 1.0, late)) * (0.93 + 0.14 * noise(way * 1.4 + seed * 20.0));
          float ripple = (far - fract(beat) * 1.1) * 9.0;
          float crest = ripple * exp(-ripple * ripple) * (1.0 - fract(beat)) * step(0.001, beating);
          edge = (shore - far) * w;
          alpha = solid = smoothstep(0.0, pixel * 1.5, edge);
          shade = smoothstep(-0.16, 0.02, edge) * 0.4;
          sky = -0.22 - ground.y / w * 0.36 + (noise(ground * vec2(0.9, 1.9) + seconds * 0.5 + seed * 20.0) - 0.5) * 1.25 + dot(way, vec2(0.45, -0.89)) * (pow(min(1.0, far / max(0.01, shore)), 9.0) * 1.1 - crest * 2.4);
        }
        color = mix(vRim, vDeep, smoothstep(-0.95, -0.15, sky));
        color = mix(color, vRim * 1.25, smoothstep(0.05, 0.16, sky));
        color = mix(color, vBright, smoothstep(0.2, 0.3, sky));
        color = mix(color, vDeep * 1.15, smoothstep(0.5, 0.75, sky));
        color = mix(color, vBright, smoothstep(0.05, 0.0, abs(sky + 0.62)) * 0.6);
        color = mix(vRim * 0.75, color, smoothstep(0.015, 0.045 + pixel, edge));
      }
    } else if (look < 9.5) {
      vec2 spot = vec2(s, vSpot.y) + seed * 30.0;
      edge += (noise(spot * 2.6) - 0.85) * min(0.36, w * 0.7) + (noise(spot * 7.0) - 0.5) * 0.06;
      float swirl = noise(spot * 1.7 - seconds * 0.12) + edge * 0.7;
      float flow = smoothstep(0.17, 0.06, abs(fract(swirl * 2.6) - 0.5)) * smoothstep(0.06, 0.16, edge) * smoothstep(0.3, 0.5, noise(spot * 1.9 + 23.0));
      float heat = 1.0 - smoothstep(0.0, 0.7, late);
      color = mix(vRim * 1.5, vDeep * 0.7, heat);
      color = mix(color, vec3(1.0, 0.5, 0.09), heat * heat * smoothstep(0.45, 0.75, noise(spot * 2.2 + 5.0)) * 0.6);
      color = mix(color, vBright, flow * (0.2 + 0.7 * heat));
      color = mix(vRim, color, smoothstep(0.02, 0.09, edge));
      float glow = mix(smoothstep(0.0, 0.14, seconds), 1.0, vCalm) * (1.0 - smoothstep(0.6, 1.0, late));
      alpha = smoothstep(0.0, 0.06, edge) * mix(0.72, 0.94, heat) * glow;
      shade = 0.0;
    } else if (look > 16.5) {
      float big = w * 5.0;
      float pace = s / (0.3 * big) + seed * 7.0;
      float foot = mod(floor(pace), 2.0) < 0.5 ? -1.0 : 1.0;
      vec2 sole = vec2((fract(pace) - 0.5) * 0.3, (vSpot.y - foot * w * 0.55) / big);
      float heel = length(sole * vec2(1.0, 1.7) - vec2(-0.05, 0.0)) - 0.055;
      float toes = length(sole * vec2(1.0, 1.45) - vec2(0.045, 0.0)) - 0.07;
      edge = -min(heel, toes) * big;
      float kept = smoothstep(0.0, 0.3, s - vPace.x * leaving * 1.2 + 0.2) * (1.0 - vCalm * leaving);
      alpha = smoothstep(0.0, pixel * 1.5, edge) * 0.72 * kept;
      color = mix(vRim, vDeep, smoothstep(0.0, 0.05, edge));
      shade = 0.0;
      color = mix(color, vBright, smoothstep(0.025, 0.0, edge) * step(0.0, sole.y * side) * 0.35);
    } else if (look > 15.5) {
      vec2 spot = vec2(s, vSpot.y) + seed * 30.0;
      float big = noise(spot * 1.5);
      float grit = noise(spot * 4.6) * 0.6 + noise(spot * 10.0) * 0.4;
      edge += (big - 0.62) * w * 0.5 + (grit - 0.5) * 0.16 - leaving * w * 1.5;
      vec2 down = vec2(ahead.y * (behind < s ? 1.0 : -1.0) * blunt, vSide.y * clamp(vSpot.y / max(0.001, body), -1.0, 1.0));
      float south = down.x + down.y;
      float wall = smoothstep(0.0, w * 0.6, edge);
      float dark = smoothstep(-0.3, 0.25, south + (noise(spot * 2.3 + 11.0) - 0.5) * 0.45 - 0.5 * smoothstep(0.3, 0.0, wall)) * smoothstep(0.02, 0.12, edge);
      color = mix(vRim, vBright, smoothstep(0.3, 0.72, grit)) * (1.1 - 0.35 * wall);
      color *= 0.86 + 0.3 * noise(spot * 20.0);
      color = mix(color, vDeep, dark);
      color = mix(color, vBright * 1.12, smoothstep(0.13, 0.03, edge) * 0.8);
      alpha = solid = smoothstep(0.0, pixel * 1.5, edge);
      shade = 0.0;
    } else if (look > 14.5) {
      vec2 spot = vec2(s, vSpot.y) + seed * 30.0;
      float sunk = leaving * leaving;
      vec2 loose = spot + (vec2(noise(spot * 3.3), noise(spot * 3.3 + 31.0)) - 0.5) * 0.36;
      float dense = max(1.0, 0.62 / w);
      vec4 clod = plate(loose * 2.3 * dense);
      vec4 lump = plate(loose * 5.6 * sqrt(dense) + 9.0);
      float grit = noise(spot * 13.0) * 0.6 + noise(spot * 24.0) * 0.4;
      edge += (noise(spot * 2.4) - 0.6) * w * 0.8 + (clod.z - 0.5) * w * 0.35 + (grit - 0.5) * 0.06 - sunk * w * 1.6;
      float gap = mix(1.0, smoothstep(0.0, 0.3, clod.y - clod.x), smoothstep(0.3, 0.7, noise(spot * 1.9 + 50.0)));
      float facing = dot(vSide, SUN) * x * 1.05 + clod.w * dot(ahead, SUN) * 0.35 + lump.w * 0.6;
      color = mix(vRim, vDeep, 0.25 + 0.75 * gap);
      color = mix(color, vBright, smoothstep(0.05, 0.6, facing + (lump.z - 0.5) * 0.9) * gap * (0.4 + 0.3 * lump.z));
      color *= 0.62 + 0.72 * grit - 0.34 * smoothstep(0.0, 0.7, -facing);
      color = mix(color, vRim * 0.8, smoothstep(0.07, 0.0, edge) * 0.7);
      alpha = solid = smoothstep(0.0, pixel * 1.5, edge);
      shade = smoothstep(-0.2, 0.04, edge) * (0.34 - 0.24 * dot(vSide * side, SUN)) * (1.0 - sunk);
    } else if (look > 13.5) {
      float hair = noise(vec2(s * 0.22 * scale + seed * 30.0, x * 6.5 + seed * 70.0)) * 0.6 + noise(vec2(seed * 50.0, x * 15.0 + seed * 20.0)) * 0.4;
      float bristle = smoothstep(0.26, 0.7, hair);
      float dry = max(0.8 - behind / (w * 4.0), 0.86 - s / (w * 1.7));
      float wetness = bristle + 0.16 - dry;
      vec4 flake = plate(vec2(s, d) * 3.1 + seed * 30.0);
      float gone = smoothstep(flake.z - 0.06, flake.z, leaving * 1.25 - 0.2);
      float crack = smoothstep(0.07, 0.02, flake.y - flake.x) * smoothstep(0.0, 0.22, leaving);
      color = mix(vRim * 1.5, vDeep, smoothstep(0.15, 0.5, hair));
      color = mix(color, vBright, smoothstep(0.56, 0.78, hair) * 0.62);
      color = mix(color, vec3(1.0, 0.82, 0.74), smoothstep(0.68, 0.8, noise(vec2(s * 0.7, x * 4.0) + seed * 20.0)) * 0.4 * (1.0 - leaving));
      color = mix(color, vRim, max(smoothstep(0.06 + pixel, 0.02, edge) * 0.8, smoothstep(0.2, 0.06, wetness)));
      color = mix(color, vec3(0.16, 0.02, 0.03), crack * 0.85);
      alpha = solid * smoothstep(0.0, 0.05 + pixel, wetness) * (1.0 - gone);
      shade *= 0.8 * alpha;
    } else if (look > 12.5) {
      float y = abs(vSpot.y);
      float share = clamp(s / vPace.x, 0.0, 1.0);
      float since = seconds - ragged;
      float gape = ragged > 0.0 ? smoothstep(0.0, 0.09, since) * (1.0 - smoothstep(0.22, 0.5, since)) : 0.0;
      float lens = w * gape * sqrt(max(0.0, 4.0 * share * (1.0 - share)));
      float line = max(0.04, pixel * 1.2) * smoothstep(0.0, min(0.9, vPace.x * 0.25), min(behind, s)) * (1.0 - leaving);
      edge = lens + line - y;
      alpha = solid = smoothstep(0.0, pixel, edge);
      float inner = smoothstep(line, line + pixel, edge);
      color = mix(vRim, mix(vDeep, vBright, smoothstep(-0.2, 1.1, vSpot.y * vSide.y / max(0.001, lens))), inner * step(0.01, lens));
      alpha *= 1.0 - 0.5 * inner;
      shade = smoothstep(-0.1, 0.0, edge) * 0.22 * (1.0 - leaving);
    } else if (look > 11.5) {
      vec2 spot = vec2(s, vSpot.y) + seed * 30.0;
      edge += (noise(spot * vec2(2.6, 5.0)) - 0.44) * w * 1.9 + (noise(spot * vec2(5.0, 12.0)) - 0.5) * w * 0.4 - s * 0.1 - leaving * w * 1.3;
      float still = noise(spot * vec2(2.4, 3.2) - vec2(seconds * 0.5, 0.0));
      color = mix(vDeep, vBright, smoothstep(0.3, 0.62, still));
      color = mix(color, vRim, smoothstep(0.7, 0.8, noise(spot * vec2(3.0, 5.0) + 9.0)) * 0.7);
      color = mix(vRim, color, smoothstep(0.02, 0.07 + pixel, edge));
      alpha = solid = smoothstep(0.0, pixel * 1.5, edge) * 0.86;
      shade = smoothstep(-0.08, 0.02, edge) * 0.14 * (1.0 - leaving);
    } else if (look > 10.5) {
      vec2 spot = vec2(s, vSpot.y) + seed * 30.0;
      float big = noise(spot * 1.6);
      float grit = noise(spot * 4.3) * 0.6 + noise(spot * 9.1) * 0.4;
      float fine = noise(spot * 15.0);
      edge = min(edge, w * 1.1) + (grit - 0.62) * min(0.42, w * 1.2) + (big - 0.42) * w * 0.5 + (fine - 0.5) * 0.09;
      color = mix(vRim, vDeep, smoothstep(0.24, 0.5, grit));
      color = mix(color, vBright, smoothstep(0.55, 0.82, grit * 0.7 + fine * 0.3));
      color = mix(color, vec3(0.44, 0.58, 0.51), smoothstep(0.72, 0.84, big) * smoothstep(0.5, 0.7, fine) * 0.6);
      color *= 0.72 + 0.5 * noise(spot * 22.0);
      color = mix(color, vBright, smoothstep(0.08, 0.0, edge) * 0.55);
      color = mix(color, vec3(0.66, 0.42, 0.25), smoothstep(0.45, 0.0, behind) * 0.5 * (1.0 - vCalm));
      alpha = solid = smoothstep(0.0, 0.03 + pixel, edge) * smoothstep(0.0, 0.08, fine * 0.5 + grit * 0.5 - leaving * 1.1 + 0.1) * 0.94;
      shade = 0.0;
    } else {
      float still = max(step(w, 0.8), vCalm);
      vec2 spot = vec2(s, d);
      float lobes = noise(vec2(d * 1.4, seed * 50.0)) + 0.4 * noise(vec2(d * 4.0, seed * 70.0));
      float front = mix(vPace.x * min(1.0, late / 0.75) - max(0.0, d * sign(ragged)) * 1.1, 99.0, still);
      float shore = mix(vPace.x * 1.3 * clamp((late - 0.8) / 0.2, 0.0, 1.0) - lobes, -99.0, still);
      float open = min(front - s, s - shore);
      edge = min(edge, open);
      alpha = solid = min(solid, smoothstep(0.0, pixel * 1.5, open));
      shade *= 0.6 * smoothstep(-0.05, 0.02, open);
      float dunes = noise(spot * 1.6 + seed * 30.0);
      float grit = noise(spot * 11.0);
      vec2 warp = vec2(noise(spot * 1.3 + seed * 20.0), noise(spot * 1.3 + seed * 20.0 + 31.0)) - 0.5;
      float depth = step(w, 0.8) * 3.0;
      float swash = front - s + dunes * 0.7;
      for (int i = 0; i < 3; i++) depth += smoothstep(0.03, 0.0, swash - 0.9 - float(i) * 0.75);
      float torn = noise(spot * vec2(2.6, 3.4) + seed * 60.0);
      vec4 net = plate((spot + warp * 0.9 + (vec2(torn, noise(spot * 3.4 + 17.0)) - 0.5) * 0.42) * vec2(2.2, 2.7) + seed * 20.0);
      float thick = 0.24 * smoothstep(0.3, 0.75, noise(spot * 1.1 + seed * 40.0) * 0.8 + 0.1 * depth) * smoothstep(0.12, 0.8, torn);
      float foam = smoothstep(thick, thick * 0.55, net.y - net.x) * step(0.02, thick);
      color = vDeep * vec3(0.98, 1.0, 1.06) * (1.0 + 0.12 * dunes + 0.1 * grit);
      color = mix(color, vec3(0.13, 0.56, 0.58), min(0.75, depth * 0.27));
      color = mix(color, vBright, foam * 0.92);
      color = mix(vRim, color, smoothstep(0.0, side * vSide.y > 0.0 ? 0.09 : 0.04, edge));
      alpha *= mix(1.0, max(0.6, foam) * (1.0 - leaving), step(w, 0.8));
    }

    float cover = max(alpha, shade * (1.0 - solid));
    color *= alpha / max(0.001, cover);
    cover *= 1.0 - vCalm * leaving;
    if (cover < 0.02) discard;
    gl_FragColor = vec4(color * cover, cover);
    gl_FragDepth = gl_FragCoord.z - ${MERGE.toFixed(2)} * smoothstep(0.24, 0.42, edge / w) * gl_FragCoord.w * gl_FragCoord.w;
  }
`;

interface Knot {
  at: THREE.Vector3;
  along: number;
  half: number;
  ahead: THREE.Vector2;
  reach: [number, number];
}

const headingOf = (from: THREE.Vector3, to: THREE.Vector3): THREE.Vector2 => new THREE.Vector2(to.x - from.x, to.z - from.z).normalize();

function tidy(path: readonly THREE.Vector3[], width: number): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];
  for (const point of path) {
    const last = points.at(-1);
    if (point.toArray().every(Number.isFinite) && (!last || Math.hypot(point.x - last.x, point.z - last.z) > EPSILON)) points.push(point);
  }
  if (points.length !== 1) return points.slice(0, CAPACITY + 1);
  return [-0.5, 0.5].map((shift) => points[0]!.clone().add(new THREE.Vector3(shift * width, 0, 0)));
}

export class Streams extends Pool {
  land: (x: number, z: number) => number = () => 0;

  constructor() {
    super(new THREE.PlaneGeometry(1, 1, LANES, STEPS).deleteAttribute('normal').deleteAttribute('uv'), CAPACITY, { aFrom: 4, aTo: 4, aBend: 4, aReach: 4, aShape: 4, aPace: 4, aHalf: 2, aRim: 3, aDeep: 3, aBright: 3 }, { vertexShader, fragmentShader });
    this.object.material.depthWrite = true;
    this.object.renderOrder = 2;
  }

  run(look: StreamLook, path: readonly THREE.Vector3[], { width, tip = width, span, grow, fade = span * 0.3, ragged = 0.4, height = 0 }: StreamStyle): void {
    const knots = this.lay(tidy(path, width), width / 2, tip / 2);
    const length = knots.at(-1)?.along ?? 0;
    const { rim, deep, bright } = looks[look];
    const shared = {
      aShape: [indexes.indexOf(look === 'volute' ? 'mercury' : look), Math.random(), ragged, height],
      aPace: [length, Math.max(grow, EPSILON), Math.max(fade, EPSILON), isCalm() ? 1 : 0],
      aHalf: [width / 2, tip / 2],
      aRim: tone(rim),
      aDeep: tone(deep),
      aBright: tone(bright),
    };
    knots.slice(1).forEach((to, i) => {
      const from = knots[i]!;
      this.add(span, {
        aFrom: [...from.at.toArray(), from.along],
        aTo: [...to.at.toArray(), to.along],
        aBend: [...from.ahead.toArray(), ...to.ahead.toArray()],
        aReach: [...from.reach, ...to.reach],
        ...shared,
      });
    });
  }

  private lay(points: readonly THREE.Vector3[], start: number, end: number): Knot[] {
    const alongs = points.map(() => 0);
    points.forEach((at, i) => {
      if (i > 0) alongs[i] = alongs[i - 1]! + Math.hypot(at.x - points[i - 1]!.x, at.z - points[i - 1]!.z);
    });
    const knots = points.map((at, i): Knot => {
      const [before, after] = [points[i - 1] ?? at, points[i + 1] ?? at];
      const into = headingOf(before, at).multiplyScalar(1 / Math.max(EPSILON, alongs[i]! - (alongs[i - 1] ?? 0)));
      const away = headingOf(at, after).multiplyScalar(1 / Math.max(EPSILON, (alongs[i + 1] ?? alongs[i]!) - alongs[i]!));
      const ahead = into.clone().add(away);
      const half = THREE.MathUtils.lerp(start, end, alongs[i]! / alongs.at(-1)!);
      const reach = half * EXTENT + MARGIN;
      return { at: at.clone(), along: alongs[i]!, half, ahead: (ahead.length() > EPSILON ? ahead : away).normalize(), reach: [reach, reach] };
    });
    if (knots.length > 2) for (const [end, near] of [[knots[0]!, knots[1]!], [knots.at(-1)!, knots.at(-2)!]] as const) {
      const straight = end.ahead.clone();
      const swing = straight.multiplyScalar(2 * straight.dot(near.ahead)).sub(near.ahead);
      if (swing.dot(end.ahead) > 0) end.ahead.copy(swing);
    }
    const levels = knots.map(({ at }) => at.y);
    knots.slice(1).forEach((to, i) => {
      const from = knots[i]!;
      const level = this.settle(from, to);
      levels[i] = Math.max(levels[i]!, level);
      levels[i + 1] = Math.max(levels[i + 1]!, level);
    });
    knots.forEach(({ at }, i) => at.setY(levels[i]! + LIFT));
    return knots;
  }

  private settle(from: Knot, to: Knot): number {
    const size = to.along - from.along;
    const [a, b] = [from.ahead.clone().multiplyScalar(size), to.ahead.clone().multiplyScalar(size)];
    const chord = new THREE.Vector2(to.at.x - from.at.x, to.at.z - from.at.z);
    const square = chord.clone().multiplyScalar(3).addScaledVector(a, -2).sub(b);
    const cube = a.clone().add(b).addScaledVector(chord, -2);
    let level = -Infinity;
    for (const u of SHARES) {
      const place = new THREE.Vector2(from.at.x, from.at.z).addScaledVector(a, u).addScaledVector(square, u * u).addScaledVector(cube, u ** 3);
      const pace = a.clone().addScaledVector(square, 2 * u).addScaledVector(cube, 3 * u * u);
      const turn = square.clone().multiplyScalar(2).addScaledVector(cube, 6 * u);
      const speed = Math.max(EPSILON, pace.length());
      const bend = pace.cross(turn) / speed ** 3;
      const inner = bend > 0 ? 1 : 0;
      const limit = NO_FOLD / Math.max(EPSILON, Math.abs(bend));
      for (const { reach } of [from, to]) reach[inner] = Math.min(reach[inner], limit);
      const half = THREE.MathUtils.lerp(from.half, to.half, u) / speed;
      for (const side of [-half, 0, half]) level = Math.max(level, this.land(place.x - pace.y * side, place.y + pace.x * side));
    }
    return level;
  }
}
