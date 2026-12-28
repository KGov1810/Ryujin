import type { Rarity } from '@ryujin/sim';
import * as THREE from 'three';
import { easeOut, flights, luckOf, smooth } from '../ui/hatch-shots.ts';
import { HIT, settledOf } from '../ui/summon-shots.ts';
import type { Opening, Shot } from '../ui/summon-shots.ts';
import { agesOf, breathOf, impacts } from './shrine-doors.ts';
import { PORTRAIT, trackOf } from './shrine-spirit.ts';

interface Light {
  mesh: THREE.Mesh;
  power: { value: number };
  gap: { value: number };
}

interface Look {
  size: readonly [number, number];
  at: readonly [number, number, number];
  order: number;
  color: string;
  isSolid?: boolean;
  isInside?: boolean;
}

const RAYS: Readonly<Record<Rarity, number>> = { common: 0, uncommon: 0.25, rare: 0.6, epic: 0.9, legendary: 1.2 };
const FORCE: Readonly<Record<Rarity, number>> = { common: 0.75, uncommon: 0.85, rare: 1, epic: 1.1, legendary: 1.25 };
const SPARKS: Readonly<Record<Rarity, number>> = { common: 70, uncommon: 80, rare: 110, epic: 140, legendary: 170 };
const RAIN: Readonly<Record<Rarity, number>> = { common: 0, uncommon: 0, rare: 0, epic: 20, legendary: 46 };
const TRAIL = 70;
const CHIPS = 80;
const TURN = 2 * Math.PI;
const GAP = 0.078;

const gold = new THREE.Color(1, 0.8, 0.3);
const white = new THREE.Color(1, 1, 1);
const sawdust = new THREE.Color(0.62, 0.55, 0.5);

const lightShader = (color: string): { vertexShader: string; fragmentShader: string } => ({
  vertexShader: `
    varying vec2 vAt;
    void main() {
      vAt = uv * 2.0 - 1.0;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform vec3 uTone;
    uniform float uPower, uGap, uTime;
    varying vec2 vAt;
    float hash(vec2 p) {
      p = fract(p * vec2(127.13, 311.7));
      p += dot(p, p + 34.23);
      return fract(p.x * p.y);
    }
    float noise(vec2 p) {
      vec2 cell = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x), mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main() {${color}}`,
});

const looks = {
  room: {
    size: [2.3, 2.9],
    at: [0, 0.12, -0.4],
    order: 1.4,
    isInside: true,
    isSolid: true,
    color: `
      float d = length(vAt * vec2(1.0, 0.8));
      vec3 deep = uTone * (0.45 + 0.55 * uTone);
      gl_FragColor = vec4(mix(deep, mix(uTone, vec3(1.0), 0.45), exp(-d * d * 4.5)) * (1.0 - 0.25 * d), min(1.0, uPower));`,
  },
  thread: {
    size: [2, 2.66],
    at: [0, 0.13, 0.21],
    order: 1.75,
    isInside: true,
    color: `
      float x = abs(vAt.x);
      float ends = smoothstep(1.0, 0.9, abs(vAt.y)) * smoothstep(1.0, 0.7, x);
      vec3 core = (uTone * uTone * 0.3 + vec3(0.32) * smoothstep(uGap * 0.7 + 0.006, 0.0, x)) * smoothstep(uGap + 0.022, uGap, x) * min(1.0, uPower * 1.6);
      vec3 halo = mix(uTone, uTone * uTone, 0.5) * (exp(-x * 13.0) * 1.05 + exp(-x * 3.6) * 0.42) * uPower;
      gl_FragColor = vec4((core + halo) * ends, 1.0);`,
  },
  spill: {
    size: [4.4, 2.7],
    at: [0, -2.52, 0.4],
    order: 2.35,
    color: `
      float down = (1.0 - vAt.y) * 0.5;
      float x = vAt.x / (0.02 + uGap * 0.7 + down * (0.07 + uGap * 0.8));
      gl_FragColor = vec4((uTone * exp(-x * x) * 0.8 + vec3(1.0) * exp(-x * x * 5.0) * 0.25) * pow(1.0 - down, 1.3) * smoothstep(0.0, 0.03, down) * uPower, 1.0);`,
  },
  column: {
    size: [3.4, 26],
    at: [0, 0, 0],
    order: 2.4,
    color: `
      float x = vAt.x;
      float flow = 0.75 + 0.5 * noise(vec2(x * 7.0, vAt.y * 5.0 - uTime * 3.0));
      gl_FragColor = vec4((uTone * exp(-x * x * 9.0) * 0.85 * flow + vec3(1.0, 0.96, 0.82) * exp(-x * x * 70.0) * 0.6) * uPower * smoothstep(-0.13, -0.06, vAt.y), 1.0);`,
  },
  fan: {
    size: [6.4, 6.4],
    at: [0, 0.05, 0.4],
    order: 2.45,
    color: `
      vec2 p = vAt * 3.2;
      vec2 q = vec2(p.x, sign(p.y) * max(abs(p.y) - 0.75, 0.0) + p.y * 0.25);
      float d = length(q);
      float ray = smoothstep(0.35, 0.8, noise(vec2(atan(q.y, abs(q.x)) * 7.0 + sign(p.x) * 13.0, uTime * 0.7)));
      gl_FragColor = vec4(uTone * (0.35 + 0.9 * ray) * exp(-d * 1.5) * smoothstep(1.0, 0.6, length(vAt)) * smoothstep(0.0, 0.5, d) * uPower, 1.0);`,
  },
  halo: {
    size: [13, 13],
    at: PORTRAIT.toArray(),
    order: 2.6,
    color: `
      float d = length(vAt);
      float a = atan(vAt.y, vAt.x);
      vec2 slow = vec2(cos(a + uTime * 0.111), sin(a + uTime * 0.111)) * 2.3;
      vec2 back = vec2(cos(a - uTime * 0.078), sin(a - uTime * 0.078)) * 3.6;
      float ray = smoothstep(0.42, 0.78, noise(slow * 1.7)) + smoothstep(0.42, 0.78, noise(back * 1.7 + 11.0));
      float fall = smoothstep(1.0, 0.1, d);
      gl_FragColor = vec4((uTone * (0.75 * exp(-d * d * 22.0) + 0.3 * exp(-d * 5.0) + ray * fall * fall * 0.42 * uGap) + vec3(0.12) * exp(-d * d * 50.0)) * uPower, 1.0);`,
  },
  flash: {
    size: [1, 1],
    at: [0, 0, 0.2],
    order: 2.7,
    color: `
      float d = length(vAt);
      gl_FragColor = vec4((uTone * (0.9 * exp(-d * d * 5.0) + 0.25 * exp(-d * 2.5)) + vec3(0.45) * exp(-d * d * 34.0)) * uPower * 0.62 * smoothstep(1.0, 0.7, d), 1.0);`,
  },
} satisfies Record<string, Look>;

const duskShader = {
  vertexShader: `
    varying vec2 vAt;
    void main() {
      vAt = position.xy;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }`,
  fragmentShader: `
    uniform vec3 uTone;
    uniform float uPower;
    varying vec2 vAt;
    void main() {
      gl_FragColor = vec4(vec3(0.025, 0.03, 0.065) + uTone * 0.035, uPower * (0.62 + 0.2 * smoothstep(0.2, 1.2, length(vAt))));
    }`,
};

const dotShader = (color: string): { vertexShader: string; fragmentShader: string } => ({
  vertexShader: `
    attribute vec4 dye;
    attribute float size;
    uniform float uTall;
    varying vec4 vDye;
    void main() {
      vDye = dye;
      vec4 spot = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = min(90.0, size * projectionMatrix[1][1] * uTall * 0.5 / -spot.z);
      gl_Position = projectionMatrix * spot;
    }`,
  fragmentShader: `
    varying vec4 vDye;
    void main() {
      float d = length(gl_PointCoord * 2.0 - 1.0);
      ${color}
    }`,
});

const chipShader = {
  vertexShader: `
    varying vec3 vNormal;
    void main() {
      vNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform vec3 uTone;
    varying vec3 vNormal;
    void main() {
      float light = clamp(dot(normalize(vNormal), normalize(vec3(0.5, 0.6, 0.6))), 0.0, 1.0);
      gl_FragColor = vec4(mix(vec3(0.16, 0.08, 0.05), vec3(0.72, 0.48, 0.30), light) + uTone * 0.16, 1.0);
    }`,
};

class Dots {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly most: number;
  private readonly position: THREE.BufferAttribute;
  private readonly dye: THREE.BufferAttribute;
  private readonly size: THREE.BufferAttribute;
  private count = 0;

  constructor(name: string, most: number, blending: THREE.Blending, color: string) {
    this.most = most;
    const [position, dye, size] = [3, 4, 1].map((each) => new THREE.BufferAttribute(new Float32Array(most * each), each).setUsage(THREE.DynamicDrawUsage)) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute];
    [this.position, this.dye, this.size] = [position, dye, size];
    const geometry = new THREE.BufferGeometry().setAttribute('position', position).setAttribute('dye', dye).setAttribute('size', size);
    const uTall = { value: 0 };
    const viewport = new THREE.Vector4();
    this.points = Object.assign(new THREE.Points(geometry, new THREE.ShaderMaterial({ ...dotShader(color), uniforms: { uTall }, transparent: true, depthWrite: false, blending })), { name, frustumCulled: false });
    this.points.onBeforeRender = (renderer) => {
      uTall.value = renderer.getCurrentViewport(viewport).w;
    };
  }

  start(): void {
    this.count = 0;
  }

  put(x: number, y: number, z: number, size: number, color: THREE.Color, alpha: number): void {
    if (this.count >= this.most || alpha <= 0) return;
    this.position.setXYZ(this.count, x, y, z);
    this.dye.setXYZW(this.count, color.r, color.g, color.b, alpha);
    this.size.setX(this.count, size);
    this.count += 1;
  }

  end(): void {
    this.points.visible = this.count > 0;
    this.points.geometry.setDrawRange(0, this.count);
    this.position.needsUpdate = this.dye.needsUpdate = this.size.needsUpdate = this.count > 0;
  }
}

export class ShrineGlow {
  readonly group = new THREE.Group();
  private readonly uTone = { value: new THREE.Color() };
  private readonly uTime = { value: 0 };
  private readonly lights = Object.fromEntries(Object.entries(looks).map(([name, look]) => [name, this.lightOf(name, look)])) as Record<keyof typeof looks, Light>;
  private readonly dusk = { value: 0 };
  private readonly veil = Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...duskShader, uniforms: { uTone: this.uTone, uPower: this.dusk }, transparent: true, depthTest: false, depthWrite: false })), { name: 'dusk', frustumCulled: false, renderOrder: 2.5 });
  private readonly sparks = new Dots('sparks', 320, THREE.AdditiveBlending, 'gl_FragColor = vec4((vDye.rgb * exp(-d * d * 5.0) + vec3(1.0) * exp(-d * d * 26.0)) * vDye.a * smoothstep(1.0, 0.7, d), 1.0);');
  private readonly dust = new Dots('dust', 80, THREE.NormalBlending, 'gl_FragColor = vec4(vDye.rgb, vDye.a * exp(-d * d * 3.5) * smoothstep(1.0, 0.6, d));');
  private readonly chips = Object.assign(new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1), new THREE.ShaderMaterial({ ...chipShader, uniforms: { uTone: this.uTone }, transparent: true }), CHIPS), { name: 'chips', frustumCulled: false, renderOrder: 3 });
  private readonly spot = new THREE.Vector3();
  private readonly axis = new THREE.Vector3();
  private readonly grown = new THREE.Vector3();
  private readonly spin = new THREE.Quaternion();
  private readonly place = new THREE.Matrix4();

  constructor() {
    this.sparks.points.renderOrder = 3.3;
    this.group.add(...Object.values(this.lights).map(({ mesh }) => mesh), this.veil, this.sparks.points, this.dust.points, this.chips);
  }

  update(shot: Shot, tone: THREE.Color, time: number): void {
    const { doors, opening } = shot;
    const ages = agesOf(doors.hits);
    this.uTone.value.copy(tone);
    this.uTime.value = time;
    if (opening) this.shine(opening, doors.swing);
    else this.leak(shot, breathOf(time));
    this.show(this.veil, this.dusk, Math.max(0.8 * doors.hush, opening ? 0.85 * settledOf(opening) : 0));
    this.splinter(opening, ages);
    this.powder(opening, ages);
    this.sparkle(opening, tone);
  }

  private lightOf(name: string, { size, at, order, color, isInside = false, isSolid = false }: Look): Light {
    const [power, gap] = [{ value: 0 }, { value: 0 }];
    const material = new THREE.ShaderMaterial({ ...lightShader(color), uniforms: { uTone: this.uTone, uTime: this.uTime, uPower: power, uGap: gap }, transparent: true, depthWrite: false, depthTest: isInside, blending: isSolid ? THREE.NormalBlending : THREE.AdditiveBlending });
    const mesh = Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(...size), material), { name, frustumCulled: false, renderOrder: order });
    mesh.position.set(...at);
    return { mesh, power, gap };
  }

  private show(mesh: THREE.Object3D, power: { value: number }, value: number): void {
    power.value = value;
    mesh.visible = value > 0.001;
  }

  private set(name: keyof typeof looks, value: number, gap = 0): void {
    const { mesh, power, gap: open } = this.lights[name];
    this.show(mesh, power, value);
    open.value = gap;
  }

  private leak({ doors: { ajar, hush }, to, cross }: Shot, breath: number): void {
    const gap = GAP * ajar;
    this.set('room', smooth(0, 0.2, ajar));
    this.set('thread', Math.min(1.15, 0.16 + 0.42 * breath + ajar * 0.8) * (1 - 0.92 * hush) * (1 - cross), gap + 0.0008);
    this.set('fan', to ? 0.62 * Math.min(1.2, ajar * ajar) : 0);
    this.set('spill', Math.min(1, ajar * 1.1) * (to ? 1 : 0.4), gap);
    for (const name of ['column', 'halo', 'flash'] as const) this.set(name, 0);
  }

  private shine(opening: Opening, swing: number): void {
    const { rarity, time } = opening;
    const end = time - flights[rarity];
    const settled = settledOf(opening);
    this.set('thread', 0);
    this.set('room', 1.1 * Math.exp(-time / 1500) * (1 - 0.7 * settled));
    this.set('fan', 1.3 * Math.exp(-time / 420));
    this.set('spill', 1.1 * Math.exp(-time / 900) * (1 - settled), 0.3 * Math.min(1, swing));
    this.set('flash', FORCE[rarity] * Math.exp(-time / 230) + 0.5 * Math.exp(-time / 900) * (1 - settled));
    this.lights.flash.mesh.scale.setScalar(5 + 7 * easeOut(time / 500));
    this.set('column', rarity === 'legendary' ? smooth(0, 140, time) * (0.35 + 0.8 * Math.exp(-time / 900)) * (1 - 0.72 * settled) : 0);
    this.set('halo', smooth(-320, 250, end) * (0.8 + 0.5 * Math.exp(-Math.max(0, end) / 500)), RAYS[rarity]);
  }

  private splinter(opening: Opening | null, ages: number[]): void {
    this.chips.count = 0;
    ages.forEach((age, step) => {
      if (age < HIT) for (let i = 0; i < 9 + step * 3; i++) this.toss(step * 50 + i, 0, impacts[step]![1], age / 1000, 0.9, 0.03);
    });
    if (opening && opening.time < HIT) for (let i = 0; i < 34; i++) this.toss(700 + i, (luckOf(i) - 0.5) * 0.5, luckOf(i + 0.5) * 2.4 - 1.1, opening.time / 1000, 4.4, 0.075);
    this.chips.visible = this.chips.count > 0;
    this.chips.instanceMatrix.needsUpdate = this.chips.visible;
  }

  private toss(seed: number, x: number, y: number, age: number, force: number, size: number): void {
    const { chips, spot, axis, grown, spin, place } = this;
    if (chips.count >= CHIPS) return;
    const luck = (salt: number): number => luckOf(seed * 3.7 + salt);
    const angle = luck(1) * TURN;
    const out = force * (0.3 + luck(2)) * age;
    spot.set(x + 0.15 * (luck(7) - 0.5) + Math.cos(angle) * out, y + Math.sin(angle) * out * 0.8 + 0.5 * force * age - 3.6 * age * age, 0.1 + force * (0.5 + 1.4 * luck(3)) * age);
    axis.set(luck(4) - 0.5, luck(5) - 0.5, luck(6) - 0.5).normalize();
    spin.setFromAxisAngle(axis, age * 14 * luck(8) + seed);
    const wide = size * (0.35 + 0.8 * luck(9)) * (1 - smooth(0.8, 1.3, age));
    grown.set(wide, wide * 1.5, wide * 0.5);
    chips.setMatrixAt(chips.count, place.compose(spot, spin, grown));
    chips.count += 1;
  }

  private powder(opening: Opening | null, ages: number[]): void {
    const { dust } = this;
    dust.start();
    ages.forEach((since, step) => {
      const age = since / 900;
      for (let i = 0; age < 1 && i < 16; i++) {
        const luck = (salt: number): number => luckOf(step * 40 + i * 3.1 + salt);
        dust.put((luck(1) - 0.5) * 2.1, 1.35 - (0.3 + 1.5 * luck(2)) * age * age - 0.1 * luck(3), 0.32, 0.22 + 0.4 * age, sawdust, 0.3 * (1 - age) ** 1.4);
      }
    });
    const age = opening ? opening.time / 1300 : 1;
    for (let i = 0; age < 1 && i < 40; i++) {
      const luck = (salt: number): number => luckOf(i * 7.7 + salt);
      const [far, angle] = [easeOut(age), luck(1) * TURN];
      dust.put(Math.cos(angle) * 2.2 * luck(2) * far, Math.sin(angle) * 1.6 * luck(3) * far - 0.3, 0.4 + 2 * luck(4) * far, 0.7 + 1.5 * far, white, 0.07 * (1 - age) ** 1.5);
    }
    dust.end();
    dust.points.renderOrder = opening ? 2.8 : 1.78;
  }

  private sparkle(opening: Opening | null, tone: THREE.Color): void {
    this.sparks.start();
    if (opening) {
      this.spray(opening, tone);
      this.trail(opening, tone);
      this.rain(opening, tone);
    }
    this.sparks.end();
  }

  private spray({ rarity, time }: Opening, tone: THREE.Color): void {
    const age = time / 1000;
    const spread = (1 - Math.exp(-age * 2)) / 2;
    for (let i = 0; age < 2.3 && i < SPARKS[rarity]; i++) {
      const luck = (salt: number): number => luckOf(i * 3.3 + salt);
      const [angle, force] = [luck(2) * TURN, 2 + 5 * luck(3)];
      this.sparks.put(Math.cos(angle) * force * spread, (Math.sin(angle) * force * 0.8 + 1.2) * spread - 0.5 * age * age, (luck(4) * 8 - 1) * spread, 0.09 + 0.12 * luck(5), tone, 1 - age / (0.7 + 1.6 * luck(1)));
    }
  }

  private trail({ rarity, time, head }: Opening, tone: THREE.Color): void {
    if (time > flights[rarity] + 200) return;
    const { curve } = trackOf(rarity);
    for (let i = 0; i < TRAIL; i++) {
      const luck = (salt: number): number => luckOf(i * 6.1 + salt);
      const age = head - luck(1);
      if (age < 0 || age > 0.35) continue;
      const { x, y, z } = curve.getPointAt(luck(1), this.spot);
      this.sparks.put(x + (luck(2) - 0.5) * 0.5, y + (luck(3) - 0.5) * 0.5 - age, z, 0.1 + 0.1 * luck(4), tone, 1 - age / 0.35);
    }
  }

  private rain({ rarity, time }: Opening, tone: THREE.Color): void {
    const come = smooth(-500, 300, time - flights[rarity]);
    const isGold = rarity === 'legendary';
    for (let i = 0; come > 0 && i < RAIN[rarity]; i++) {
      const luck = (salt: number): number => luckOf(i * 8.9 + salt);
      const cycle = 2200 + 1800 * luck(1);
      const age = ((time + luck(2) * cycle) % cycle) / cycle;
      this.sparks.put((luck(3) - 0.5) * 4.4 + 0.15 * Math.sin(age * 9 + i), isGold ? 5.4 - 8 * age : 5.5 * age - 1.5, 1 + 4 * luck(4), 0.1 + 0.1 * luck(5), isGold ? gold : tone, Math.sin(age * Math.PI) * come);
    }
  }
}
