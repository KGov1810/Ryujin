import type { Rarity } from '@ryujin/sim';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import cedar from '../icons/cedar.webp?url';
import type { Shot } from '../ui/summon-shots.ts';
import { ShrineDoors, rawColor } from './shrine-doors.ts';
import { ShrineGlow } from './shrine-glow.ts';
import { ShrineSpirit } from './shrine-spirit.ts';

export interface Target {
  x: number;
  y: number;
  width: number;
}

export interface Frame {
  distance: number;
  shiftX: number;
  shiftY: number;
}

export const tones: Readonly<Record<Rarity, string>> = { common: '#c3ccda', uncommon: '#6fd67c', rare: '#5fb0ff', epic: '#b679ff', legendary: '#ffc93a' };
const MOON = new THREE.Color(0.55, 0.72, 1);
const dyes = Object.fromEntries(Object.entries(tones).map(([rarity, tone]) => [rarity, rawColor(tone)])) as Readonly<Record<Rarity, THREE.Color>>;
const BALANCED_POWER: Readonly<Record<Rarity, number>> = { common: 0.7, uncommon: 0.85, rare: 0.95, epic: 1, legendary: 1 };

interface Bank {
  width: number;
  foot: number;
  slide: number;
  line: number;
}

interface View {
  height: number;
  sky: number;
  slide: number;
  banks: readonly [Bank, Bank];
  heart: number;
  dusk: readonly [number, number];
  night: number;
}

const FIELD = 35;
const SLOPE = Math.tan(THREE.MathUtils.degToRad(FIELD / 2));
const BEHIND = -4;
const ALL_STONE_BEHIND = -1.7;
const NEAR = 0.1;

const SKY_RATIO = 1180 / 3072;
const CLOUD_RATIO = 389 / 1536;
const CLOUD_START = 8.5 / 14;
const CREST_FROM_TOP = 0.35;
const FAR_BANK = { width: 1250 / 1560, foot: 215 / 1560, line: 0.4763 };
const LOOPS_PER_SECOND = { far: 0.0016, banks: [0.006, 0.0042] } as const;

function inHalfOpenings(unit: number, middle: number, view: View): View {
  const bank = ({ width, foot, slide, line }: Bank): Bank => ({ width: width / unit, foot: (foot - middle) / unit, slide: slide / width, line });
  return { ...view, sky: view.sky / unit, banks: [bank(view.banks[0]), bank(view.banks[1])], dusk: [(view.dusk[0] - middle) / unit, (view.dusk[1] - middle) / unit] };
}

const WIDE = inHalfOpenings(46, 296, {
  height: 1.3,
  sky: 1560,
  slide: 240 / 1250,
  banks: [{ width: 760, foot: 520, slide: 40, line: 0.6377 }, { width: 1100, foot: 590, slide: -260, line: 0.6377 }],
  heart: 0.5,
  dusk: [408, 500],
  night: 0.96,
});

const FRONT = inHalfOpenings(76.5, 380, {
  height: 1,
  sky: 1950,
  slide: 240 / 1562.5,
  banks: [{ width: 900, foot: 772, slide: 40, line: 0.5571 }, { width: 1500, foot: 905, slide: -330, line: 0.5571 }],
  heart: 0.35,
  dusk: [665, 790],
  night: 0.78,
});

const { clamp, lerp, smoothstep } = THREE.MathUtils;

const srgb = (hex: string): string => `vec3(${[1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(4)).join(', ')})`;

const stoneShader = {
  vertexShader: `
    varying vec2 vSpot;
    void main() {
      vSpot = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform sampler2D uColor, uReach;
    uniform vec3 uGate, uFire;
    varying vec2 vSpot;
    const vec3 MOON = vec3(0.84, 0.985, 1.6);
    void main() {
      vec3 color = texture2D(uColor, vSpot).rgb;
      vec2 reach = texture2D(uReach, vSpot).rg;
      vec3 bare = color / MOON + 0.01;
      vec3 hue = bare / dot(bare, vec3(0.2126, 0.7152, 0.0722));
      gl_FragColor = vec4(color + (reach.r * uGate + reach.g * uFire) * hue, 1.0);
      #include <colorspace_fragment>
    }`,
};

const layered = `
  uniform sampler2D uClouds;
  uniform vec3 uTone;
  uniform float uGlow;
  varying vec2 vAt;
  float bell(vec2 at) { return exp(-dot(at, at)); }
  float spread() { return uGlow * bell(vAt / vec2(2.745, 3.4)); }
`;

const backShader = {
  vertexShader: `
    uniform vec4 uScreen, uSkyPlace, uFarPlace;
    varying vec2 vAt, vSky, vFar;
    void main() {
      vAt = uScreen.xy + position.xy * uScreen.zw;
      vSky = vAt * uSkyPlace.xy + uSkyPlace.zw;
      vFar = vAt * uFarPlace.xy + uFarPlace.zw;
      gl_Position = vec4(position.xy, 1.0, 1.0);
    }`,
  fragmentShader: `
    ${layered}
    uniform sampler2D uSky;
    uniform float uHeart, uRest, uBall, uTint;
    varying vec2 vSky, vFar;
    const vec3 LOW = ${srgb('#121938')};
    const vec3 HIGH = ${srgb('#4d619f')};
    const vec3 NIGHT = ${srgb('#0b1026')};
    const float HORIZON = ${(-FRONT.height).toFixed(1)};
    vec3 dyed(vec3 color) {
      float grey = dot(color, vec3(0.3, 0.59, 0.11));
      float moon = smoothstep(-0.2, -0.05, color.r - color.b) * smoothstep(0.4, 0.55, grey);
      float below = vAt.y - HORIZON;
      float dim = mix(0.34, 0.24, smoothstep(-0.3, 1.2, below));
      float crest = smoothstep(dim, dim + 0.24, grey) * (0.15 + 0.85 * exp(-max(below, 0.0) / 2.4));
      vec3 deepTone = uTone * uTone;
      vec3 night = mix(color * vec3(0.62, 0.68, 0.8), deepTone * 0.4, 0.6 * exp(-abs(below) / 0.8));
      return mix(mix(night, mix(deepTone, uTone, 0.5) * 0.56, crest), color * 0.4 + uTone * 0.08, moon);
    }
    void main() {
      vec3 color = texture2D(uSky, vSky).rgb;
      vec4 cloud = texture2D(uClouds, vFar);
      color = color * (1.0 - cloud.a) + LOW * cloud.a + (HIGH - LOW + uTone * 0.5 * spread()) * cloud.r;
      vec2 heart = vec2(vAt.x / 1.25, (vAt.y - 0.1) / 1.5);
      color = mix(color, NIGHT, uHeart * bell(heart * heart));
      color = mix(color, dyed(color), uTint);
      color += ${srgb('#6f93ff')} * 0.26 * uRest * bell(vAt / vec2(1.0, 1.15));
      vec2 ball = vAt / vec2(1.0, 1.12) / uBall;
      color = mix(color, uTone * 0.92, 0.9 * uGlow * bell(ball / 1.098));
      color += uGlow * (uTone * 0.3 * exp(-length(ball) / 1.569) + mix(uTone, vec3(1.0), 0.8) * 0.45 * bell(ball / 0.601));
      gl_FragColor = vec4(color, 1.0);
    }`,
};

const frontShader = {
  vertexShader: `
    uniform vec4 uScreen, uFirstPlace, uSecondPlace;
    uniform float uTop;
    varying vec2 vAt, vFirst, vSecond;
    void main() {
      vec2 corner = vec2(position.x, position.y > 0.0 ? uTop : -1.0);
      vAt = uScreen.xy + corner * uScreen.zw;
      vFirst = vAt * uFirstPlace.xy + uFirstPlace.zw;
      vSecond = vAt * uSecondPlace.xy + uSecondPlace.zw;
      gl_Position = vec4(corner, 0.0, 1.0);
    }`,
  fragmentShader: `
    ${layered}
    uniform float uAdvance, uBanks, uNight, uVeil;
    uniform vec2 uDusk;
    varying vec2 vFirst, vSecond;
    vec4 pile = vec4(0.0);
    void lay(vec4 layer) { pile = layer + pile * (1.0 - layer.a); }
    vec4 bank(vec4 cloud, vec3 low, vec3 high, float touch) {
      return vec4(low * cloud.a + (high - low + uTone * touch * uAdvance * spread()) * cloud.r, cloud.a) * uBanks;
    }
    void main() {
      lay(bank(texture2D(uClouds, vFirst), mix(${srgb('#1b2550')}, ${srgb('#1a2249')}, uAdvance), mix(${srgb('#8da2df')}, ${srgb('#7288c8')}, uAdvance), 0.3) * mix(0.96, 0.93, uAdvance));
      lay(bank(texture2D(uClouds, vSecond), mix(${srgb('#161d3f')}, ${srgb('#12183a')}, uAdvance), mix(${srgb('#6f86c8')}, ${srgb('#5e72b6')}, uAdvance), 0.2));
      lay(vec4(mix(${srgb('#181b2e')}, ${srgb('#0a0d1e')}, uAdvance), 1.0) * uNight * smoothstep(uDusk.x, uDusk.y, vAt.y));
      lay(vec4(vec3(0.0), uVeil));
      gl_FragColor = pile;
    }`,
};

export function frameOf(target: Target, screen: { width: number; height: number }, height: number): Frame {
  return {
    distance: screen.height / (target.width * SLOPE),
    shiftX: screen.width / 2 - target.x,
    shiftY: screen.height / 2 + (height * target.width) / 2 - target.y,
  };
}

const nextFrame = (): Promise<unknown> => new Promise(requestAnimationFrame);

async function pictureOf(path: string, premultiplyAlpha: PremultiplyAlpha = 'none'): Promise<THREE.Texture> {
  const loader = new THREE.ImageBitmapLoader().setOptions({ premultiplyAlpha });
  const texture = new THREE.Texture(await loader.loadAsync(path));
  texture.flipY = false;
  texture.needsUpdate = true;
  return texture;
}

const premultipliedPictureOf = (name: string): Promise<THREE.Texture> => pictureOf(`./summon/${name}.webp`, 'premultiply');

async function wrapOf(name: string): Promise<THREE.Texture> {
  return Object.assign(await premultipliedPictureOf(name), { colorSpace: THREE.SRGBColorSpace, anisotropy: 4 });
}

async function layerOf(name: string, wrapS: THREE.Wrapping): Promise<THREE.Texture> {
  return Object.assign(await premultipliedPictureOf(name), { wrapS, minFilter: THREE.LinearFilter, generateMipmaps: false });
}

async function modelOf(): Promise<{ object: THREE.Group; mesh: THREE.Mesh }> {
  const { scene: object } = await new GLTFLoader().loadAsync('./summon/shrine.glb');
  let mesh: THREE.Mesh | undefined;
  object.traverse((node) => {
    if (node instanceof THREE.Mesh) mesh ??= node;
  });
  if (!mesh) throw new Error('No mesh in ./summon/shrine.glb');
  return { object, mesh };
}

const placed = (): { value: THREE.Vector4 } => ({ value: new THREE.Vector4() });
const amount = (): { value: number } => ({ value: 0 });

function layBank(place: THREE.Vector4, width: number, height: number, foot: number, slide: number, line: number): void {
  place.set(1 / width, 1 / height, CLOUD_START + slide, line - foot / height);
}

export class Shrine {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FIELD, 1, NEAR);
  private readonly screen = { width: 1, height: 1 };
  private readonly opening: Target = { x: 0, y: 0, width: 1 };
  private readonly tone = new THREE.Color();
  private readonly other = new THREE.Color();
  private readonly fire = new THREE.Color('#ffb15c');
  private readonly stone = { uGate: { value: new THREE.Color() }, uFire: { value: new THREE.Color() } };
  private readonly shared = { uScreen: placed(), uTone: { value: new THREE.Color() }, uGlow: amount() };
  private readonly back = { uSkyPlace: placed(), uFarPlace: placed(), uHeart: amount(), uRest: amount(), uBall: amount(), uTint: amount() };
  private readonly front = { uFirstPlace: placed(), uSecondPlace: placed(), uTop: amount(), uAdvance: amount(), uBanks: amount(), uNight: amount(), uVeil: amount(), uDusk: { value: new THREE.Vector2() } };
  private readonly mesh: THREE.Mesh;
  private readonly glow = new THREE.Color();
  private readonly doors: ShrineDoors;
  private readonly spirit: ShrineSpirit;
  private readonly lights = new ShrineGlow();
  private readonly textures: readonly THREE.Texture[];

  static async load(): Promise<Shrine> {
    const [model, color, reach, sky, clouds, wood, seal, strip] = await Promise.all([modelOf(), wrapOf('shrine'), wrapOf('shrine-light'), layerOf('sky', THREE.ClampToEdgeWrapping), layerOf('clouds', THREE.RepeatWrapping), pictureOf(new URL(cedar, import.meta.url).href), pictureOf('./souls/hatch/seal.webp'), pictureOf('./souls/hatch/dragon.webp')]);
    return new Shrine(model.object, model.mesh, color, reach, sky, clouds, wood, seal, strip);
  }

  private constructor(object: THREE.Object3D, mesh: THREE.Mesh, color: THREE.Texture, reach: THREE.Texture, sky: THREE.Texture, clouds: THREE.Texture, wood: THREE.Texture, seal: THREE.Texture, strip: THREE.Texture) {
    this.textures = [color, reach, sky, clouds, wood, seal, strip];
    this.mesh = mesh;
    mesh.material = new THREE.ShaderMaterial({ ...stoneShader, uniforms: { ...this.stone, uColor: { value: color }, uReach: { value: reach } } });
    const uClouds = { value: clouds };
    const quad = new THREE.PlaneGeometry(2, 2);
    const back = new THREE.Mesh(quad, new THREE.ShaderMaterial({ ...backShader, uniforms: { ...this.shared, ...this.back, uClouds, uSky: { value: sky } }, depthWrite: false }));
    const front = new THREE.Mesh(quad, new THREE.ShaderMaterial({ ...frontShader, uniforms: { ...this.shared, ...this.front, uClouds }, transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false }));
    Object.assign(back, { frustumCulled: false, renderOrder: 1 });
    Object.assign(front, { frustumCulled: false, renderOrder: 2 });
    this.doors = new ShrineDoors(wood, seal);
    this.spirit = new ShrineSpirit(strip);
    this.scene.add(object, back, front, this.doors.group, this.spirit.group, this.lights.group);
  }

  async prepare(renderer: THREE.WebGLRenderer, isWanted: () => boolean): Promise<boolean> {
    await renderer.compileAsync(this.scene, this.camera);
    for (const texture of this.textures) {
      await nextFrame();
      if (!isWanted()) return false;
      renderer.initTexture(texture);
    }
    return true;
  }

  release(): void {
    for (const texture of this.textures) texture.dispose();
  }

  resize(width: number, height: number): void {
    this.screen.width = Math.max(1, width);
    this.screen.height = Math.max(1, height);
    this.camera.aspect = this.screen.width / this.screen.height;
  }

  update(shot: Shot, wide: Target, front: Target, time: number): void {
    const { opening } = this;
    opening.x = lerp(wide.x, front.x, shot.advance);
    opening.y = lerp(wide.y, front.y, shot.advance);
    opening.width = Math.max(1, lerp(wide.width, front.width * shot.near, shot.advance));
    const ahead = this.moveCamera(shot);
    this.light(shot, ahead, time);
    this.placeLayers(shot, time);
    this.glow.copy(shot.from ? dyes[shot.from] : MOON).lerp(shot.to ? dyes[shot.to] : MOON, shot.blend);
    this.doors.group.visible = this.mesh.visible;
    this.doors.update(shot, this.glow, time);
    this.spirit.update(shot.opening, this.glow, this.camera.position);
    this.lights.update(shot, this.glow, time);
  }

  private moveCamera({ advance, cross }: Shot): number {
    const { camera, screen } = this;
    const height = lerp(WIDE.height, FRONT.height, advance);
    const { distance, shiftX, shiftY } = frameOf(this.opening, screen, height);
    const z = lerp(distance, BEHIND, cross);
    const ahead = Math.max(0, z / distance);
    camera.position.set(0, height * ahead, z);
    camera.far = distance + 10;
    camera.setViewOffset(screen.width, screen.height, shiftX, shiftY, screen.width, screen.height);
    this.mesh.visible = z > ALL_STONE_BEHIND;
    return ahead;
  }

  private light({ from, to, blend, light, lanterns, tint }: Shot, ahead: number, time: number): void {
    const { tone, stone, shared, back } = this;
    const shares = [from ? 1 - blend : 0, to ? blend : 0] as const;
    const colored = shares[0] + shares[1];
    const [first, last] = [from ?? to, to ?? from];
    if (first && last) tone.set(tones[first]).lerp(this.other.set(tones[last]), blend);
    const near = smoothstep(ahead, 0, 0.5);
    const power = (shares[0] * (from ? BALANCED_POWER[from] : 0) + shares[1] * (to ? BALANCED_POWER[to] : 0)) * light * near;
    stone.uGate.value.copy(tone).multiplyScalar(6 * power);
    stone.uFire.value.copy(this.fire).multiplyScalar(4 * lanterns * (1 + 0.05 * Math.sin(time * 2.3) + 0.03 * Math.sin(time * 5.9)));
    shared.uTone.value.copyLinearToSRGB(tone);
    shared.uGlow.value = power;
    back.uRest.value = (1 - colored) * light * near * (1 + 0.2 * Math.sin(time * 1.4));
    back.uBall.value = 1 / Math.max(0.25, ahead);
    back.uTint.value = tint * colored;
  }

  private placeLayers({ advance, cross, veil }: Shot, time: number): void {
    const { opening, screen, back, front } = this;
    const unit = opening.width / 2;
    this.shared.uScreen.value.set((screen.width / 2 - opening.x) / unit, (screen.height / 2 - opening.y) / unit, screen.width / 2 / unit, -screen.height / 2 / unit);
    const reach = (2 * Math.max(opening.x, screen.width - opening.x)) / unit;
    const horizon = -lerp(WIDE.height, FRONT.height, advance);
    const sky = Math.max(reach, lerp(WIDE.sky, FRONT.sky, advance)) * (1 + 0.3 * cross);
    back.uSkyPlace.value.set(1 / sky, 1 / (sky * SKY_RATIO), 0.5, 0.5 - horizon / (sky * SKY_RATIO));
    const far = sky * FAR_BANK.width;
    layBank(back.uFarPlace.value, far, far * CLOUD_RATIO, horizon + sky * FAR_BANK.foot, lerp(WIDE.slide, FRONT.slide, advance) + ((time * LOOPS_PER_SECOND.far) % 1), FAR_BANK.line);
    back.uHeart.value = lerp(WIDE.heart, FRONT.heart, advance) * clamp(1 - cross * 1.4, 0, 1);

    const rush = 1 + 2.5 * cross;
    front.uBanks.value = 1 - smoothstep(cross, 0.1, 0.65);
    const dusk = front.uDusk.value.set(lerp(WIDE.dusk[0], FRONT.dusk[0], advance), lerp(WIDE.dusk[1], FRONT.dusk[1], advance));
    let top = dusk.x;
    for (const i of [0, 1] as const) {
      const [a, b] = [WIDE.banks[i], FRONT.banks[i]];
      const own = lerp(a.width, b.width, advance);
      const line = lerp(a.line, b.line, advance);
      const width = Math.max(reach, own);
      const height = Math.sqrt(own * width) * CLOUD_RATIO;
      const grownDownwards = (line - CREST_FROM_TOP) * (height - own * CLOUD_RATIO);
      const foot = horizon + (lerp(a.foot, b.foot, advance) + grownDownwards - horizon) * rush;
      layBank((i ? front.uSecondPlace : front.uFirstPlace).value, width * rush, height * rush, foot, lerp(a.slide, b.slide, advance) + ((time * LOOPS_PER_SECOND.banks[i]) % 1), line);
      if (front.uBanks.value > 0) top = Math.min(top, foot - line * height * rush);
    }
    front.uTop.value = veil > 0 ? 1 : clamp(1 - (2 * (opening.y + top * unit)) / screen.height, -1, 1);
    front.uAdvance.value = advance;
    front.uNight.value = lerp(WIDE.night, FRONT.night, advance);
    front.uVeil.value = veil;
  }
}
