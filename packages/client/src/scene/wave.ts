import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { isCalm } from './motion.ts';
import { Pool, noise } from './pool.ts';
import { shadeShader } from './shade.ts';

const CAPACITY = 8;
const CONTROLS = 8;
const STRETCHES = CONTROLS - 3;
const JET_SPAN = 0.62;
const EPSILON = 0.001;

const parts = { shade: 0, water: 1, crest: 2, foot: 3, jet: 4 } as const;
const ACROSS = 48;
const DETAIL = 3;
const LIP = 8;
const CLAWS = 19;
const CREST_LUMPS = 26;
const FOOT_LUMPS = 38;
const JET_STEPS = 44;
const JET_SIDES = 12;

type Curve = readonly (readonly [ahead: number, up: number])[];

// the side view of the film: the back of the wave, its lip at the ninth point, then its hollow front
const CURL: Curve = [[-1.85, 0], [-1.45, 0.1], [-1.1, 0.3], [-0.8, 0.6], [-0.48, 0.92], [-0.1, 1.12], [0.25, 1.14], [0.52, 0.98], [0.62, 0.74], [0.48, 0.86], [0.24, 0.88], [-0.02, 0.74], [-0.18, 0.5], [-0.12, 0.27], [0.14, 0.09], [0.62, 0]];
const SWELL: Curve = [[-1.8, 0], [-1.4, 0.1], [-1.05, 0.28], [-0.76, 0.5], [-0.5, 0.74], [-0.25, 0.92], [0, 1], [0.14, 0.98], [0.22, 0.9], [0.25, 0.84], [0.28, 0.74], [0.32, 0.6], [0.38, 0.44], [0.46, 0.27], [0.6, 0.1], [0.8, 0]];
const LAST = CURL.length - 1;
const CLAW: readonly (readonly [ahead: number, up: number, width: number])[] = [[-0.35, 0.12, 0.2], [0.15, 0.2, 0.2], [0.62, 0.1, 0.16], [0.95, -0.22, 0.09], [1, -0.6, 0.006]];

/** The road of a wave: the control points of a smooth curve, so that it turns little by little, and the side it leans to. */
export interface Course {
  knots: readonly THREE.Vector2[];
  lean: 1 | -1;
}

export interface WaveStyle {
  size: number;
  span: number;
  tide: number;
}

export function courseOf(path: readonly THREE.Vector3[]): Course {
  const points = path.map(({ x, z }) => new THREE.Vector2(x, z)).filter(({ x, y }) => Number.isFinite(x) && Number.isFinite(y));
  const start = points[0] ?? new THREE.Vector2();
  const line = [start, ...points.slice(1).filter((at, i) => at.distanceTo(points[i]!) > EPSILON)];
  if (line.length < 2) line.push(start.clone().add(new THREE.Vector2(1, 0)));
  const lengths = line.slice(1).map((at, i) => at.distanceTo(line[i]!));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const knots = Array.from({ length: CONTROLS }, (_, i) => {
    let left = ((i - 1) / STRETCHES) * total;
    let step = 0;
    while (step < lengths.length - 1 && left > lengths[step]!) left -= lengths[step++]!;
    return line[step]!.clone().lerp(line[step + 1]!, left / lengths[step]!);
  });
  // towards the camera, so that its claws and its front are always seen
  return { knots, lean: knots.at(-1)!.x < knots[0]!.x ? -1 : 1 };
}

export function placeOn({ knots, lean }: Course, share: number): { at: THREE.Vector3; ahead: THREE.Vector3; side: THREE.Vector3 } {
  const first = Math.min(STRETCHES - 1, Math.floor(share * STRETCHES));
  const u = share * STRETCHES - first;
  const weights = [(1 - u) ** 3, 3 * u ** 3 - 6 * u ** 2 + 4, -3 * u ** 3 + 3 * u ** 2 + 3 * u + 1, u ** 3];
  const slopes = [-((1 - u) ** 2), 3 * u ** 2 - 4 * u, -3 * u ** 2 + 2 * u + 1, u ** 2];
  const mix = (shares: readonly number[]): THREE.Vector3 => shares.reduce((sum, weight, i) => sum.add(new THREE.Vector3(knots[first + i]!.x, 0, knots[first + i]!.y).multiplyScalar(weight)), new THREE.Vector3());
  const ahead = mix(slopes).normalize();
  return { at: mix(weights).divideScalar(6), ahead, side: new THREE.Vector3(-ahead.z, 0, ahead.x).multiplyScalar(lean) };
}

const luckOf = (seed: number): number => THREE.MathUtils.euclideanModulo(Math.sin(seed * 12.9898 + 4.1) * 43758.5453, 1);

function curveAt(curve: Curve, along: number): [number, number, number, number] {
  const i = Math.min(LAST - 1, Math.floor(along));
  const u = along - i;
  const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map((j) => curve[THREE.MathUtils.clamp(j, 0, LAST)]!) as [Curve[number], Curve[number], Curve[number], Curve[number]];
  const at = (axis: 0 | 1): number => 0.5 * (2 * b[axis] + (c[axis] - a[axis]) * u + (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * u * u + (3 * b[axis] - a[axis] - 3 * c[axis] + d[axis]) * u ** 3);
  const slope = (axis: 0 | 1): number => 0.5 * (c[axis] - a[axis] + 2 * (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * u + 3 * (3 * b[axis] - a[axis] - 3 * c[axis] + d[axis]) * u * u);
  return [at(0), at(1), slope(0), slope(1)];
}

class Shape {
  private readonly values = { position: [] as number[], normal: [] as number[], aSeat: [] as number[], aCurl: [] as number[], aSwell: [] as number[], aPart: [] as number[] };
  private readonly index: number[] = [];

  vertex(part: keyof typeof parts, across: number, along: number, offset: THREE.Vector3 = new THREE.Vector3(), normal: THREE.Vector3 = new THREE.Vector3(0, 1, 0)): void {
    const { position, normal: normals, aSeat, aCurl, aSwell, aPart } = this.values;
    const isOnWave = part !== 'shade' && part !== 'jet';
    position.push(...offset.toArray());
    normals.push(...normal.toArray());
    aSeat.push(across, along);
    aCurl.push(...curveAt(CURL, isOnWave ? along : 0));
    aSwell.push(...curveAt(SWELL, isOnWave ? along : 0));
    aPart.push(parts[part]);
  }

  sheet(rows: number, columns: number, vertex: (row: number, column: number) => void, order: readonly number[] = Array.from({ length: rows }, (_, row) => row)): void {
    const first = this.values.aPart.length;
    for (let row = 0; row <= rows; row++) for (let column = 0; column <= columns; column++) vertex(row, column);
    for (const row of order) for (let column = 0; column < columns; column++) {
      const corner = first + row * (columns + 1) + column;
      this.index.push(corner, corner + 1, corner + columns + 1, corner + 1, corner + columns + 2, corner + columns + 1);
    }
  }

  tube(part: 'crest', across: number, along: number, line: readonly { at: THREE.Vector3; width: number }[], sides: number): void {
    this.sheet(line.length - 1, sides, (row, side) => {
      const { at, width } = line[row]!;
      const ahead = line[Math.min(line.length - 1, row + 1)]!.at.clone().sub(line[Math.max(0, row - 1)]!.at).normalize();
      const flank = new THREE.Vector3().crossVectors(ahead, new THREE.Vector3(0, 1, 0)).normalize();
      const angle = (side / sides) * Math.PI * 2;
      const out = flank.clone().multiplyScalar(Math.cos(angle)).addScaledVector(new THREE.Vector3().crossVectors(flank, ahead), Math.sin(angle));
      this.vertex(part, across, along, at.clone().addScaledVector(out, width), out);
    });
  }

  lump(part: 'crest' | 'foot', across: number, along: number, size: THREE.Vector3, seed: number): void {
    const first = this.values.aPart.length;
    const spin = new THREE.Quaternion().setFromEuler(new THREE.Euler(seed, seed * 1.7, 0));
    const { array, count } = ball.getAttribute('position');
    for (let i = 0; i < count; i++) {
      const out = new THREE.Vector3().fromArray(array, i * 3).applyQuaternion(spin);
      const bump = 0.74 + 0.5 * luckOf(seed * 7 + i);
      this.vertex(part, across, along, out.clone().multiply(size).multiplyScalar(bump), out);
    }
    this.index.push(...[...ball.getIndex()!.array].map((i) => first + i));
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry().setIndex(this.index);
    const sizes = { position: 3, normal: 3, aSeat: 2, aCurl: 4, aSwell: 4, aPart: 1 } as const;
    for (const [name, size] of Object.entries(sizes)) geometry.setAttribute(name, new THREE.Float32BufferAttribute(this.values[name as keyof typeof sizes], size));
    return geometry;
  }
}

const ball = mergeVertices(new THREE.IcosahedronGeometry(1, 1).deleteAttribute('normal').deleteAttribute('uv'));

function shapes(): THREE.BufferGeometry {
  const shape = new Shape();
  const wide = (column: number): number => (column / ACROSS) * 2 - 1;
  shape.sheet(2, ACROSS, (row, column) => shape.vertex('shade', wide(column), row / 2));
  const rows = LAST * DETAIL;
  const lip = LIP * DETAIL;
  // from the lip down the back first: what hangs under the lip is then hidden by it
  const order = Array.from({ length: rows }, (_, i) => (i < lip ? lip - 1 - i : i));
  shape.sheet(rows, ACROSS, (row, column) => shape.vertex('water', wide(column), row / DETAIL), order);
  for (let i = 0; i < CLAWS; i++) {
    const across = ((i + 0.8) / (CLAWS + 0.6)) * 2 - 1;
    const long = 0.62 + 0.4 * luckOf(i + 50);
    const drift = new THREE.Vector3(0.25 * Math.sin(i * 2.1) * 0.5, 0, (luckOf(i + 90) - 0.5) * 0.5);
    const line = CLAW.map(([ahead, up, width]) => ({ at: new THREE.Vector3(ahead, up, 0).addScaledVector(drift, ahead).multiplyScalar(long), width }));
    shape.tube('crest', across, LIP, line, 5);
    for (const side of [-1, 1]) {
      const root = line[side > 0 ? 1 : 2]!.at;
      const barb = [[0, 0, 0.14], [0.3, 0, 0.1], [0.5, -0.36, 0.006]] as const;
      shape.tube('crest', across, LIP, barb.map(([ahead, up, width], step) => ({ at: root.clone().add(new THREE.Vector3(ahead, up, side * [0, 0.3, 0.42][step]!).multiplyScalar(long)), width })), 4);
    }
  }
  for (let i = 0; i < CREST_LUMPS; i++) {
    const size = 0.1 + 0.13 * luckOf(i + 130);
    shape.lump('crest', ((i + 0.5) / CREST_LUMPS) * 2 - 1, LIP - 0.5 - (i % 5) * 0.25, new THREE.Vector3(size * 1.3, size * 0.8, size), i);
  }
  for (let i = 0; i < FOOT_LUMPS; i++) {
    const isSide = i % 4 === 0;
    const size = (0.24 + 0.34 * luckOf(i + 230)) * (isSide ? 1.9 : 1);
    shape.lump('foot', isSide ? -0.96 : ((i + 0.5) / FOOT_LUMPS) * 1.96 - 0.98, isSide ? (i / FOOT_LUMPS) * LIP : LAST - luckOf(i + 40) * 0.7, new THREE.Vector3(size, size * 0.6, size * 1.1), i + 60);
  }
  shape.sheet(JET_STEPS, JET_SIDES, (row, side) => shape.vertex('jet', row / JET_STEPS, side / JET_SIDES));
  return shape.build();
}

const vertexShader = `
  attribute vec2 aSeat;
  attribute vec4 aCurl;
  attribute vec4 aSwell;
  attribute float aPart;
  attribute vec4 aPathA;
  attribute vec4 aPathB;
  attribute vec4 aPathC;
  attribute vec4 aPathD;
  attribute vec4 aShape;
  varying vec3 vFacing;
  varying vec3 vEye;
  varying vec4 vSpot;
  varying vec3 vState;
  ${shadeShader}

  const float GROUND = -0.1;
  const vec2 LEAN = vec2(0.78, 0.625);

  // everything comes a little closer to the camera, as the flat shadow does, so that the shadow never hides the water
  vec4 seen(vec3 at) {
    vec4 far = viewMatrix * vec4(at, 1.0);
    vec4 spot = projectionMatrix * far;
    vec4 near = projectionMatrix * (far + vec4(0.0, 0.0, 0.2, 0.0));
    spot.z = near.z / near.w * spot.w;
    return spot;
  }

  float ease(float from, float to, float t) { return smoothstep(from, to, t); }
  float burst(float from, float to, float t) { return 1.0 - pow(1.0 - clamp((t - from) / (to - from), 0.0, 1.0), 3.0); }

  float bulge(float across, float seconds) {
    return pow(max(0.0, 1.0 - pow(abs(across), 2.5)), 0.75) * (1.0 + 0.1 * sin(across * 7.0 + seconds * 5.0));
  }

  void rolling(float t, float seconds) {
    float calm = aShape.w;
    float high = 2.75 * mix(burst(0.0, 0.27, t) * (1.0 - ease(0.76, 1.0, t)), 1.0, calm);
    float curl = mix(ease(0.16, 0.47, t), 1.0, calm);
    float tide = clamp(seconds / aShape.z, 0.0, 1.0);
    float share = mix(min(1.0, tide * tide * (3.0 - 2.0 * tide) / 0.75), 0.5, calm);

    vec2 knots[${CONTROLS}] = vec2[${CONTROLS}](aPathA.xy, aPathA.zw, aPathB.xy, aPathB.zw, aPathC.xy, aPathC.zw, aPathD.xy, aPathD.zw);
    int first = min(${STRETCHES - 1}, int(share * ${STRETCHES}.0));
    float u = share * ${STRETCHES}.0 - float(first);
    float v = 1.0 - u;
    vec2 center = (knots[first] * v * v * v + knots[first + 1] * (3.0 * u * u * u - 6.0 * u * u + 4.0) + knots[first + 2] * (-3.0 * u * u * u + 3.0 * u * u + 3.0 * u + 1.0) + knots[first + 3] * u * u * u) / 6.0;
    vec2 ahead = normalize(-knots[first] * v * v + knots[first + 1] * (3.0 * u * u - 4.0 * u) + knots[first + 2] * (-3.0 * u * u + 2.0 * u + 1.0) + knots[first + 3] * u * u);
    vec2 side = vec2(-ahead.y, ahead.x) * sign(aShape.y);

    bool isShade = aPart < 0.5;
    bool isWater = aPart > 0.5 && aPart < 1.5;
    float across = aSeat.x;
    float ripple = isWater ? (1.0 - abs(across)) * (0.05 * sin(aSeat.y * 0.52 + 5.0 * across) + 0.022 * sin(aSeat.y * 1.2 + 11.0 * across + seconds * 3.0 * (1.0 - calm))) : 0.0;
    across = clamp(across + ripple, -1.0, 1.0);
    float moving = seconds * (1.0 - calm);
    float tall = high * bulge(across, moving);
    float rise = high * (bulge(min(1.0, across + 0.02), moving) - bulge(max(-1.0, across - 0.02), moving)) / 0.04;
    vec4 cut = mix(aSwell, aCurl, curl);
    if (isShade) cut = vec4(0.15, 0.95, 0.0, 0.0);
    float reach = 0.85 * (0.55 * high + 0.4 * tall);
    vec3 at = vec3(1.55 * across - 0.7 * across * across + LEAN.x * cut.x * reach, max(0.0, cut.y) * tall, 0.3 - 2.05 * across + LEAN.y * cut.x * reach);
    vec3 down = vec3(LEAN.x * cut.z * reach, cut.w * tall, LEAN.y * cut.z * reach);
    vec3 along = vec3(1.55 - 1.4 * across + LEAN.x * cut.x * 0.34 * rise, cut.y * rise, -2.05 + LEAN.y * cut.x * 0.34 * rise);
    vec3 facing = cross(down, along);
    float foam = 0.0;
    if (aPart > 1.5) {
      float share = tall / 2.75;
      foam = aPart < 2.5 ? share * curl * min(1.0, high / 1.6) : sqrt(share);
      vec3 offset = position * foam;
      at += vec3(LEAN.x * offset.x - LEAN.y * offset.z, offset.y, LEAN.y * offset.x + LEAN.x * offset.z);
      facing = vec3(LEAN.x * normal.x - LEAN.y * normal.z, normal.y, LEAN.y * normal.x + LEAN.x * normal.z);
    }
    at *= abs(aShape.y);
    vec3 place = vec3(center.x + ahead.x * at.x + side.x * at.z, GROUND + at.y * (isShade ? aSeat.y : 1.0), center.y + ahead.y * at.x + side.y * at.z);
    vFacing = vec3(ahead.x * facing.x + side.x * facing.z, facing.y, ahead.y * facing.x + side.y * facing.z);
    vEye = cameraPosition - place;
    vSpot = vec4(across, aSeat.y, tall / 2.75, foam);
    gl_Position = isShade ? shaded(place, GROUND) : seen(place);
  }

  void spouting(float t, float seconds) {
    float calm = aShape.w;
    float head = mix(burst(0.0, 0.4, t), 1.0, calm);
    float tail = mix(ease(0.55, 1.0, t), 0.0, calm);
    bool isShade = aPart < 0.5;
    float step = isShade ? aSeat.x * 0.5 + 0.5 : aSeat.x;
    float q = mix(tail, head, step);
    vec3 reach = aPathB.xyz - aPathA.xyz;
    vec3 ahead = normalize(vec3(reach.x, 0.0, reach.z));
    vec3 side = vec3(-ahead.z, 0.0, ahead.x);
    vec3 axis = vec3(mix(aPathA.x, aPathB.x, q), aPathB.y + (aPathA.y - aPathB.y) * pow(1.0 - q, 2.2), mix(aPathA.z, aPathB.z, q));
    float swell = pow(min(1.0, (1.0 - step) * 6.5), 0.6) * min(1.0, 0.35 + step * 7.5) * (1.0 - 0.8 * ease(0.55, 1.0, t) * (1.0 - q));
    float angle = aSeat.y * 6.2832;
    float twist = angle - q * 17.0 + seconds * 34.0 * (1.0 - calm);
    float width = aShape.y * swell * (0.3 + 0.2 * q) * (0.88 + 0.12 * cos(twist * 3.0));
    vec3 out_ = side * cos(angle) + vec3(0.0, 1.0, 0.0) * sin(angle);
    vec3 place = isShade ? axis + side * (aSeat.y * 2.0 - 1.0) * width : axis + out_ * width;
    vFacing = out_ + ahead * 0.15;
    vEye = cameraPosition - place;
    vSpot = vec4(q * 8.0, twist / 6.2832, swell, 1.0);
    gl_Position = isShade ? shaded(place, GROUND) : seen(place);
  }

  void main() {
    float t = age();
    float seconds = uTime - aLife.x;
    bool isJet = aShape.x > 0.5;
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (isOver() || (aPart > 0.5 && isJet != (aPart > 3.5))) return;
    vState = vec3(aPart, mix(1.0, smoothstep(0.0, 0.12, t) * smoothstep(1.0, 0.8, t), aShape.w) * (isJet ? 1.0 : smoothstep(1.0, 0.9, t)), seconds * (1.0 - aShape.w));
    if (isJet) spouting(t, seconds);
    else rolling(t, seconds);
  }
`;

const fragmentShader = `
  varying vec3 vFacing;
  varying vec3 vEye;
  varying vec4 vSpot;
  varying vec3 vState;
  ${noise}

  const vec3 DEEP = vec3(0.04, 0.43, 0.58);
  const vec3 MID = vec3(0.12, 0.7, 0.77);
  const vec3 PALE = vec3(0.55, 1.0, 0.96);
  const vec3 FOAM = vec3(0.97, 1.0, 0.98);
  const vec3 SUN = vec3(0.497, 0.795, -0.348);

  // the dark stripes are the clearest: the enemies show through them
  vec4 stripe(float id, float edge) {
    float luck = scatter(vec2(id, 3.0));
    if (luck < 0.45) return vec4(DEEP, 0.64);
    return luck > 0.74 && edge < 1.5 + 6.0 * scatter(vec2(id, 11.0)) ? vec4(PALE, 0.86) : vec4(MID, 0.72);
  }

  vec3 strand(float share) {
    float id = floor(share);
    float u = share - id;
    float line = fwidth(share) + 0.01;
    vec3 color = mix(DEEP, MID, smoothstep(0.0, line, u));
    color = mix(color, PALE, smoothstep(0.3 - line, 0.3, u));
    color = mix(color, MID, smoothstep(0.5 - line, 0.5, u));
    color = mix(color, DEEP, smoothstep(0.8 - line, 0.8, u));
    float white = max(smoothstep(0.05 + line, 0.05, abs(u - 0.27)), smoothstep(0.04 + line, 0.04, abs(u - 0.77)));
    return mix(color, FOAM, white);
  }

  void main() {
    float part = vState.x;
    if (part < 0.5) {
      gl_FragColor = vec4(vec3(0.02, 0.05, 0.08) * 0.22, 0.22) * vState.y;
      return;
    }
    vec3 eye = normalize(vEye);
    vec3 facing = normalize(vFacing + vec3(0.0, 0.0001, 0.0));
    if (dot(facing, eye) < 0.0) facing = -facing;
    float light = dot(facing, SUN);
    float rim = pow(max(0.0, 1.0 - max(0.0, dot(facing, eye))), 3.0);
    float shine = pow(max(0.0, dot(reflect(-eye, facing), SUN)), 24.0);
    vec3 color;
    float alpha;
    if (part < 1.5) {
      float edge = abs(vSpot.y - ${LIP}.0);
      float share = vSpot.x * 23.0;
      float id = floor(share);
      float u = share - id;
      float line = fwidth(share);
      vec4 water = mix(stripe(id - 1.0, edge), stripe(id, edge), smoothstep(-line, line, u));
      water = mix(water, stripe(id + 1.0, edge), smoothstep(1.0 - line, 1.0 + line, u));
      color = water.rgb * (0.82 + 0.3 * light);
      color = mix(color, PALE, rim * 0.5);
      alpha = water.a + 0.2 * rim;
      float froth = noise(vec2(vSpot.x * 26.0, 1.0)) * 1.1 + 0.25;
      float back = smoothstep(0.0, 0.7, vSpot.y - noise(vec2(vSpot.x * 9.0, vState.z * 2.0)) * 0.8);
      float foam = max(smoothstep(froth, froth - 0.25, edge), (1.0 - back) * 0.8);
      foam = max(foam, shine * 0.8);
      color = mix(color, FOAM, foam);
      alpha = mix(alpha, 0.95, foam) * smoothstep(0.0, 0.25, vSpot.y);
    } else if (part < 3.5) {
      float puff = part < 2.5 ? 1.0 : 0.0;
      color = mix(vec3(0.62, 0.86, 0.88), FOAM, smoothstep(-0.55, 0.45, light));
      alpha = mix(smoothstep(0.05, 0.6, dot(facing, eye)) * 0.75, 0.94, puff) * smoothstep(0.02, 0.15, vSpot.w);
    } else {
      color = strand(vSpot.y) * (0.84 + 0.26 * light);
      color = mix(color, FOAM, max(shine * 0.7, rim * 0.35));
      alpha = 0.84 * smoothstep(0.0, 0.15, vSpot.z);
    }
    alpha *= vState.y;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(color * alpha, alpha);
  }
`;

/** The rolling waves and the water jets: one drawing, moved by the graphics card. */
export class Waves extends Pool {
  constructor() {
    super(shapes(), CAPACITY, { aPathA: 4, aPathB: 4, aPathC: 4, aPathD: 4, aShape: 4 }, { vertexShader, fragmentShader });
    this.object.material.depthWrite = true;
    this.object.renderOrder = 3;
  }

  roll({ knots, lean }: Course, { size, span, tide }: WaveStyle): void {
    const [aPathA, aPathB, aPathC, aPathD] = [0, 2, 4, 6].map((i) => [...knots[i]!.toArray(), ...knots[i + 1]!.toArray()]) as [number[], number[], number[], number[]];
    this.add(span, { aPathA, aPathB, aPathC, aPathD, aShape: [0, size * lean, tide, isCalm() ? 1 : 0] });
  }

  jet(from: THREE.Vector3, to: THREE.Vector3, size: number): void {
    const still = [0, 0, 0, 0];
    this.add(JET_SPAN, { aPathA: [...from.toArray(), 0], aPathB: [...to.toArray(), 0], aPathC: still, aPathD: still, aShape: [1, size, 1, isCalm() ? 1 : 0] });
  }
}
