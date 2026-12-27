import { isStruck, LIGHTNING, sameHex, TICKS_PER_SECOND } from '@ryujin/sim';
import type { Battle, Hex, Level } from '@ryujin/sim';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V } from '../models/parts.ts';
import { SCENERY } from './backdrop.ts';
import { around, between, FULL_TURN, pick } from './casts/chance.ts';
import type { Effects } from './effects.ts';
import { painted, strut } from './glider.ts';
import { isCalm } from './motion.ts';
import { hexToWorld } from './units.ts';

const WARNING = 2 * TICKS_PER_SECOND;
const FOOT = V(0, 0, -0.76);
export const TIP = 2.36;
const HORNS = 3;
const INLAY = { inner: 0.8, outer: 0.88, height: 0.018 };
const EMBLEM = [[0.1, -0.44], [-0.2, 0.06], [-0.02, 0.06], [-0.1, 0.46], [0.22, -0.1], [0.03, -0.1]] as const;
const BRONZE = '#c08a4a';
const COPPER = '#8a5533';
const PALE = '#a9c6ff';
const ARCS = 9;
const WRAPPING = 6;
const ARC_STEPS = 7;
const FORKS = 3;
const FORK_STEPS = 4;
const BOLT_STEPS = 11;
const BOLT_SPAN = 0.55;
const FLASH_SPAN = 0.7;
const FRESH = 0.3;
const SPLINTERS = ['#ffffff', '#bfe0ff', '#7f9dff'] as const;
const parts = { plate: 0, flare: 1, arc: 2, bolt: 3, fork: 4, aura: 5 } as const;

interface Charge {
  age: number;
  left: number;
  warning: number;
}

function chargeOf(level: Level, turn: number, tick: number, alpha: number): Charge {
  const rods = level.rods ?? [];
  const since = tick - LIGHTNING.first - turn * LIGHTNING.every;
  const period = rods.length * LIGHTNING.every;
  const age = since < 0 ? since : since % period;
  const wait = (since < 0 ? -since : period - age) - alpha;
  const isOn = isStruck(level, rods[turn]!, tick);
  return {
    age: isOn ? (age + alpha) / TICKS_PER_SECOND : -1,
    left: isOn ? Math.max(0, 1 - (age + alpha) / LIGHTNING.ticks) : 0,
    warning: !isOn && wait < WARNING ? 1 - Math.max(0, wait) / WARNING : 0,
  };
}

function flat(points: readonly (readonly [number, number])[], height: number, tone: string): THREE.BufferGeometry {
  return painted(new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, height, 0), () => new THREE.Color(tone));
}

function rod(): THREE.BufferGeometry {
  const tone = (value: string) => () => new THREE.Color(value);
  const at = (shape: THREE.BufferGeometry, y: number): THREE.BufferGeometry => shape.translate(FOOT.x, y, FOOT.z);
  const coil = (y: number, radius: number): THREE.BufferGeometry => painted(at(new THREE.TorusGeometry(radius, 0.022, 4, 9).rotateX(Math.PI / 2), y), tone('#e2b266'));
  const horns = Array.from({ length: HORNS }, (_, i) => {
    const angle = (i / HORNS) * FULL_TURN + 0.5;
    const out = (radius: number, y: number): THREE.Vector3 => V(FOOT.x + Math.sin(angle) * radius, y, FOOT.z + Math.cos(angle) * radius);
    return [strut(out(0.03, TIP - 0.42), out(0.17, TIP - 0.26), 0.022, BRONZE), strut(out(0.17, TIP - 0.26), out(0.15, TIP + 0.02), 0.016, '#f0cd86')];
  }).flat();
  const corner = (i: number, radius: number): [number, number] => [Math.sin((i / 6) * FULL_TURN) * radius, Math.cos((i / 6) * FULL_TURN) * radius];
  const sides = Array.from({ length: 6 }, (_, i) => [
    flat([corner(i, INLAY.inner), corner(i, INLAY.outer), corner(i + 1, INLAY.outer), corner(i + 1, INLAY.inner)], INLAY.height, BRONZE),
    painted(new THREE.CylinderGeometry(0.055, 0.07, 0.05, 6).translate(corner(i, 0.86)[0], 0.03, corner(i, 0.86)[1]), tone(PALE)),
  ]).flat();
  return mergeGeometries([
    painted(at(new THREE.CylinderGeometry(0.16, 0.22, 0.14, 8), 0.05), tone('#9d99c4')),
    painted(at(new THREE.CylinderGeometry(0.08, 0.13, 0.12, 8), 0.17), tone(BRONZE)),
    painted(at(new THREE.CylinderGeometry(0.03, 0.05, TIP - 0.5, 7, 1, true), (TIP - 0.3) / 2), ({ y }) => new THREE.Color(COPPER).lerp(new THREE.Color(BRONZE), y / TIP)),
    coil(0.62, 0.066),
    coil(0.7, 0.066),
    coil(1.3, 0.06),
    coil(1.38, 0.06),
    painted(at(new THREE.SphereGeometry(0.07, 7, 5), TIP - 0.44), tone('#f0cd86')),
    painted(at(new THREE.OctahedronGeometry(0.11).scale(1, 1.9, 1), TIP), ({ y }) => new THREE.Color('#2b52c9').lerp(new THREE.Color('#9fd0ff'), THREE.MathUtils.smoothstep(y, TIP - 0.2, TIP + 0.2))),
    ...horns,
    ...sides,
    flat(EMBLEM, INLAY.height, PALE),
  ]);
}

function sparkShape(): THREE.InstancedBufferGeometry {
  const spots: number[] = [];
  const kinds: number[] = [];
  const index: number[] = [];
  const strip = (part: number, strand: number, steps: number): void => {
    for (let step = 0; step <= steps; step++) {
      const first = spots.length / 3;
      for (const side of [-1, 1]) {
        spots.push(step, side, strand);
        kinds.push(part);
      }
      if (step > 0) index.push(first - 2, first - 1, first, first, first - 1, first + 1);
    }
  };
  strip(parts.plate, 0, 1);
  strip(parts.aura, 0, 1);
  strip(parts.flare, 0, 1);
  for (let i = 0; i < ARCS; i++) strip(parts.arc, i, ARC_STEPS);
  strip(parts.bolt, 0, BOLT_STEPS);
  for (let i = 0; i < FORKS; i++) strip(parts.fork, i, FORK_STEPS);
  return new THREE.InstancedBufferGeometry()
    .setIndex(index)
    .setAttribute('position', new THREE.Float32BufferAttribute(spots, 3))
    .setAttribute('part', new THREE.Float32BufferAttribute(kinds, 1)) as THREE.InstancedBufferGeometry;
}

const real = (value: number): string => value.toFixed(3);

const vertexShader = `
  attribute float part;
  attribute vec4 place;
  attribute vec4 charge;
  uniform float uTime;
  varying vec2 vAt;
  varying vec4 vCharge;
  varying vec3 vLook;

  const vec3 FOOT = vec3(${real(FOOT.x)}, ${real(FOOT.y)}, ${real(FOOT.z)});

  float luck(float n) { return fract(sin(n * 12.9898 + place.w * 4.137) * 43758.5453); }

  vec3 boltAt(float step) {
    vec3 tip = place.xyz + FOOT + vec3(0.0, ${real(TIP)}, 0.0);
    if (step < 0.5) return place.xyz + FOOT + vec3(0.0, 0.06, 0.0);
    float high = (step - 1.0) / ${real(BOLT_STEPS - 1)};
    vec2 sway = (vec2(luck(step), luck(step + 40.0)) - 0.5) * min(1.0, high * 5.0) * vec2(1.5, 0.7);
    return tip + vec3(1.3 * high + sway.x, 8.5 * high, -1.4 * high + sway.y);
  }

  vec3 forkAt(float strand, float step) {
    vec3 root = boltAt(3.0 + strand * 2.0);
    float turn = luck(strand + 70.0) > 0.5 ? 1.0 : -1.0;
    vec2 sway = vec2(luck(strand * 9.0 + step + 90.0), luck(strand * 9.0 + step + 130.0)) - 0.5;
    return root + min(step, 1.0) * vec3(turn * (0.3 * step + sway.x * 0.4), -0.34 * step, sway.y * 0.5);
  }

  vec3 arcAt(float strand, float step, float beat) {
    float seed = strand * 17.0 + beat * 3.7;
    float along = step / ${real(ARC_STEPS)};
    float jag = (luck(seed + step * 2.3 + 7.0) - 0.5) * sin(along * 3.1416);
    if (charge.x < 0.0) {
      float turn = 6.2832 * (luck(seed) + along * 0.6);
      return place.xyz + FOOT + vec3(0.0, ${real(TIP)}, 0.0) + vec3(sin(turn) * 0.2, (along - 0.5) * 0.5, cos(turn) * 0.2) * (0.7 + 0.6 * charge.z) * (1.0 + jag);
    }
    float turn = 6.2832 * (strand + luck(seed)) / ${real(ARCS)} + along * (1.1 + luck(seed + 1.0));
    bool isLow = charge.w < 0.5 || strand > ${real(WRAPPING - 0.5)};
    float girth = isLow ? 0.84 : 0.8 - 0.24 * along;
    float height = isLow ? 0.06 + 0.34 * sin(along * 3.1416) * luck(seed + 2.0) : 0.15 + (0.3 + luck(seed + 3.0) * 0.5) + along * (0.5 + 0.5 * luck(seed + 4.0));
    return place.xyz + vec3(sin(turn) * girth, height + jag * 0.3, cos(turn) * girth) * vec3(1.0 + jag * 0.35, 1.0, 1.0 + jag * 0.35);
  }

  void lay(vec3 here, vec3 before, vec3 after, float width) {
    vec3 seen = (modelViewMatrix * vec4(here, 1.0)).xyz;
    vec3 way = (modelViewMatrix * vec4(after - before, 0.0)).xyz + vec3(0.0, 0.0001, 0.0);
    gl_Position = projectionMatrix * vec4(seen + normalize(cross(way, seen)) * position.y * width, 1.0);
  }

  void main() {
    vAt = position.xy;
    vCharge = charge;
    vLook = vec3(part, 1.0, uTime);
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    float step = position.x;
    float strand = position.z;
    float flash = charge.x < 0.0 ? 0.0 : max(0.0, 1.0 - charge.x / ${real(FLASH_SPAN)});
    if (part > 4.5) {
      if (charge.x < 0.0 || charge.w < 0.5) return;
      vAt = vec2(position.x * 2.0 - 1.0, position.y);
      vLook.y = (0.88 + 0.12 * sin(uTime * 5.0 + place.w)) * min(1.0, charge.y * 12.0);
      gl_Position = projectionMatrix * (modelViewMatrix * vec4(place.xyz + vec3(0.0, 0.9, 0.0), 1.0) + vec4(vAt * vec2(1.4, 1.5), -0.3, 0.0));
    } else if (part < 0.5) {
      vAt = vec2(position.x * 2.0 - 1.0, position.y) * (flash > 0.0 ? 1.9 : 1.02);
      vLook.y = flash;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(place.xyz + vec3(vAt.x, 0.05, vAt.y), 1.0);
    } else if (part < 1.5) {
      vAt = vec2(position.x * 2.0 - 1.0, position.y);
      float size = charge.x < 0.0 ? 0.26 + 0.42 * charge.z : 0.46 + 0.7 * flash;
      vLook.y = charge.x < 0.0 ? 0.35 + 0.65 * charge.z : 0.8;
      gl_Position = projectionMatrix * (modelViewMatrix * vec4(place.xyz + FOOT + vec3(0.0, ${real(TIP)}, 0.0), 1.0) + vec4(vAt * size, 0.25, 0.0));
    } else if (part < 2.5) {
      if (charge.x < 0.0 && strand > 2.5 || charge.w < 0.5 && strand > 5.5) return;
      float pace = uTime * (4.0 + luck(strand + 200.0) * 2.0) + strand * 0.61;
      float beat = floor(pace);
      vLook.y = uTime > 0.0 ? 0.3 + 0.7 * sin(3.1416 * fract(pace)) : 1.0;
      if (charge.x < 0.0) vLook.y *= charge.z;
      float width = (charge.x < 0.0 ? 0.03 : charge.w > 0.5 ? 0.085 : 0.07) * (0.35 + sin(3.1416 * step / ${real(ARC_STEPS)}));
      lay(arcAt(strand, step, beat), arcAt(strand, max(0.0, step - 1.0), beat), arcAt(strand, min(${real(ARC_STEPS)}, step + 1.0), beat), width);
    } else {
      float fade = charge.x < 0.0 ? 0.0 : 1.0 - smoothstep(0.15, ${real(BOLT_SPAN)}, charge.x);
      if (fade <= 0.0) return;
      vLook.y = fade;
      if (part < 3.5) lay(boltAt(step), boltAt(max(0.0, step - 1.0)), boltAt(min(${real(BOLT_STEPS)}, step + 1.0)), (0.1 + 0.16 * min(1.0, step * 0.5)) * (0.4 + 0.6 * fade));
      else lay(forkAt(strand, step), forkAt(strand, max(0.0, step - 1.0)), forkAt(strand, min(${real(FORK_STEPS)}, step + 1.0)), 0.12 * (1.0 - step / ${real(FORK_STEPS)}) * (0.4 + 0.6 * fade));
    }
  }
`;

const fragmentShader = `
  varying vec2 vAt;
  varying vec4 vCharge;
  varying vec3 vLook;

  const vec3 DEEP = vec3(0.17, 0.32, 1.0);
  const vec3 BRIGHT = vec3(0.62, 0.84, 1.0);

  void main() {
    vec3 color = vec3(1.0);
    float alpha = 0.0;
    float cover = 1.0;
    if (vLook.x < 0.5) {
      vec2 side = abs(vAt);
      float hex = max(side.x, side.x * 0.5 + side.y * 0.866);
      float isOn = step(0.0, vCharge.x);
      float turn = fract(atan(vAt.x, -vAt.y) / 6.2832);
      float ring = smoothstep(0.045, 0.02, abs(hex - 0.72));
      float glow = smoothstep(0.13, 0.0, abs(hex - 0.72));
      float share = mix(vCharge.z, vCharge.y, isOn);
      float lit = smoothstep(share + 0.006, share - 0.006, turn);
      float t = vLook.z;
      float web = abs(sin(vAt.x * 5.0 + 1.7 * sin(vAt.y * 4.0 + t * 1.3)) + sin(vAt.y * 5.6 + 1.9 * sin(vAt.x * 3.4 - t * 1.1)) + 0.8 * sin((vAt.x + vAt.y) * 3.1 + t * 0.9));
      float thread = smoothstep(0.17, 0.0, web) * smoothstep(0.74, 0.62, hex) * isOn;
      float inside = smoothstep(0.76, 0.7, hex);
      color = mix(DEEP, BRIGHT, max(ring, thread * 0.8));
      color = mix(color, vec3(1.0), ring * lit * 0.6 * isOn + thread * 0.35);
      alpha = max(inside * isOn * (0.2 + 0.24 * smoothstep(0.2, 0.75, hex)), max(thread * 0.72, lit * max(ring, glow * 0.45) * mix(0.75, 1.0, isOn)));
      float away = length(vAt) / 1.9;
      float burst = vLook.y * vLook.y * (1.0 - smoothstep(0.0, 1.0, away)) * 0.72;
      color = mix(color, vec3(0.86, 0.94, 1.0), burst);
      alpha = max(alpha, burst);
    } else if (vLook.x > 4.5) {
      float away = length(vAt);
      float shine = max(0.0, 1.0 - away);
      alpha = smoothstep(0.0, 0.75, shine) * 0.6 * vLook.y;
      color = mix(DEEP, BRIGHT, smoothstep(0.1, 0.7, shine));
      cover = 0.45;
    } else if (vLook.x < 1.5) {
      float away = length(vAt);
      float ray = max(0.0, 1.0 - 7.0 * abs(vAt.x * vAt.y)) * (1.0 - away);
      float shine = max(0.0, 1.0 - away);
      alpha = min(1.0, shine * shine * 0.9 + max(0.0, ray) * 0.45) * vLook.y;
      color = mix(DEEP * 1.2, vec3(0.92, 0.97, 1.0), smoothstep(0.35, 0.85, shine));
      cover = 0.55;
    } else {
      float far = abs(vAt.y);
      float isBolt = step(2.5, vLook.x);
      float core = smoothstep(mix(0.4, 0.5, isBolt), mix(0.12, 0.2, isBolt), far);
      float glow = max(0.0, 1.0 - far);
      color = mix(mix(DEEP, BRIGHT, glow * glow), vec3(1.0), core);
      alpha = max(core, mix(glow * 0.85, smoothstep(1.0, 0.55, far) * 0.8, isBolt)) * vLook.y;
      cover = mix(0.8, 1.0, isBolt);
    }
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(color * alpha, alpha * cover);
  }
`;

export class Lightning {
  readonly object = new THREE.Group();
  private readonly level: Level;
  private readonly effects: Effects;
  private readonly places: THREE.Vector3[];
  private readonly time = { value: 0 };
  private readonly sparks: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly struck = new Map<number, number>();

  constructor(level: Level, effects: Effects, rise: (hex: Hex) => number) {
    this.level = level;
    this.effects = effects;
    const rods = level.rods ?? [];
    this.places = rods.map((hex) => hexToWorld(hex, rise(hex)));
    const poles = new THREE.InstancedMesh(rod(), new THREE.MeshLambertMaterial({ vertexColors: true }), Math.max(1, rods.length));
    poles.count = rods.length;
    this.places.forEach((at, i) => poles.setMatrixAt(i, new THREE.Matrix4().setPosition(at)));
    Object.assign(poles, { castShadow: true, receiveShadow: true });
    poles.layers.set(SCENERY);
    const shape = sparkShape();
    for (const name of ['place', 'charge']) shape.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, rods.length) * 4), 4).setUsage(THREE.DynamicDrawUsage));
    shape.instanceCount = 0;
    this.sparks = new THREE.Mesh(shape, new THREE.ShaderMaterial({ uniforms: { uTime: this.time }, vertexShader, fragmentShader, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    Object.assign(this.sparks, { frustumCulled: false, renderOrder: 3 });
    this.object.add(poles, this.sparks);
  }

  update({ tick, dragons }: Battle, alpha: number, time: number): void {
    const { geometry } = this.sparks;
    const [place, charge] = [geometry.getAttribute('place'), geometry.getAttribute('charge')];
    this.time.value = isCalm() ? 0 : time;
    geometry.instanceCount = 0;
    this.places.forEach((at, turn) => {
      const { age, left, warning } = chargeOf(this.level, turn, tick, alpha);
      if (age < 0 && warning === 0) return;
      const stands = dragons.some(({ hex }) => sameHex(hex, this.level.rods![turn]!));
      const strike = Math.trunc((tick - LIGHTNING.first - turn * LIGHTNING.every) / (this.places.length * LIGHTNING.every));
      const slot = geometry.instanceCount++;
      place.setXYZW(slot, at.x, at.y, at.z, strike * this.places.length + turn);
      charge.setXYZW(slot, age, left, warning, stands ? 1 : 0);
      if (age < 0 || this.struck.get(turn) === strike) return;
      this.struck.set(turn, strike);
      if (age < FRESH) this.splinter(at, stands);
    });
    place.needsUpdate = charge.needsUpdate = true;
  }

  clear(): void {
    this.sparks.geometry.instanceCount = 0;
    this.struck.clear();
  }

  private splinter(at: THREE.Vector3, stands: boolean): void {
    const { effects } = this;
    const tip = at.clone().add(FOOT).setY(at.y + TIP);
    effects.several(8, (share) => effects.sparks.emit({ look: 'shard', at: tip, velocity: around(share * FULL_TURN, between(1.4, 2.6), between(0.6, 2.2)), color: pick(SPLINTERS), size: between(0.09, 0.15), span: between(0.35, 0.55), gravity: 5 }));
    if (stands) effects.several(8, (share) => effects.sparks.emit({ look: 'shard', at: at.clone().add(around(share * FULL_TURN, 0.7, 0.2)), velocity: around(share * FULL_TURN, 0.2, between(1.2, 2.2)), color: pick(SPLINTERS), size: between(0.08, 0.13), span: between(0.45, 0.7) }));
  }
}
