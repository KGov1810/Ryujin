import * as THREE from 'three';
import { Pool, noise, tone } from './pool.ts';
import { isCalm } from './motion.ts';

const CAPACITY = 128;
const HEIGHT = 0.14;
const WIDE = 1.6;
const SEEDS = 64;
const looks = { cloud: 0, roots: 1 };

const marks = { rupture: 20, crater: 21, plates: 22, gash: 23, shade: 24 };
const FULL_TURN = Math.PI * 2;
const EARTH = ['#160c06', '#8a5f38'] as const;

export type GroundMark = keyof typeof marks;

export interface MarkStyle {
  radius: number;
  span: number;
  turn?: number;
  ground?: number;
  fill?: readonly [bottom: string, wall: string];
}

interface RingStyle {
  look: keyof typeof looks;
  deep: string;
  bright: string;
}

const styles = {
  dust: { look: 'cloud', deep: '#ebdec7', bright: '#ebdec7' },
  stone: { look: 'roots', deep: '#5e4630', bright: '#d9b98a' },
  storm: { look: 'roots', deep: '#c88a10', bright: '#fff3b0' },
  gold: { look: 'cloud', deep: '#ffc23d', bright: '#ffc23d' },
  crimson: { look: 'cloud', deep: '#d8362a', bright: '#d8362a' },
  rose: { look: 'cloud', deep: '#ff9fc4', bright: '#ff9fc4' },
  azure: { look: 'cloud', deep: '#9fdcf5', bright: '#9fdcf5' },
} as const satisfies Record<string, RingStyle>;

export type RingElement = keyof typeof styles;

const vertexShader = `
  attribute vec3 aAt;
  attribute vec3 aDeep;
  attribute vec3 aBright;
  attribute vec4 aShape;
  varying vec2 vSpot;
  varying vec3 vDeep;
  varying vec3 vBright;
  varying vec4 vState;
  varying float vSize;
  void main() {
    float t = age();
    vSize = aShape.x;
    vSpot = position.xz * 2.0;
    vDeep = aDeep;
    vBright = aBright;
    vState = vec4(t, aShape.yzw);
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    if (isOver()) return;
    gl_Position = projectionMatrix * viewMatrix * vec4(aAt + position * 2.0 * vSize, 1.0);
  }
`;

const fragmentShader = `
  varying vec2 vSpot;
  varying vec3 vDeep;
  varying vec3 vBright;
  varying vec4 vState;
  varying float vSize;
  uniform sampler2D uGround;
  ${noise}

  const float TURN = 6.2832;

  vec2 slopeX;
  vec2 slopeY;

  float ground(vec2 spot, float column, float row) {
    vec2 grid = vec2(4.0, 3.0);
    return textureGrad(uGround, (vec2(column, row) + 0.5 + clamp(spot, -0.99, 0.99) * 0.5) / grid, slopeX * 0.5 / grid, slopeY * 0.5 / grid).r;
  }

  vec4 broken(float t) {
    float column = floor(vState.y - 19.5);
    float turn = vState.z * TURN;
    mat2 facing = mat2(cos(turn), -sin(turn), sin(turn), cos(turn));
    slopeX = facing * dFdx(vSpot);
    slopeY = facing * dFdy(vSpot);
    vec2 spot = facing * vSpot;
    vec2 sun = facing * vec2(0.7, -0.7);
    float arrival = column > 2.5 ? spot.x * 0.5 + 0.5 : length(spot);
    float front = vState.w > 0.5 ? 1.2 : 1.2 * (1.0 - pow(1.0 - t, 7.0));
    float open = smoothstep(0.0, 0.18, front - arrival) * smoothstep(1.0, 0.72, t);
    float depth = ground(spot, column, 2.0);
    float behind = ground(spot + facing * vec2(0.0, -min(0.09, 0.2 / vSize)), column, 2.0);
    float width = 0.5 * open;
    float crack = smoothstep(width, width - 0.05, depth) * step(0.02, open);
    float wall = max(smoothstep(0.2, 0.46, depth) * 0.45, smoothstep(0.3, 0.5, behind));
    vec2 slope = vec2(ground(spot, column, 0.0), ground(spot, column, 1.0)) - 0.502;
    float light = -dot(slope, sun) * 2.0 * step(0.02, dot(abs(slope), vec2(1.0)));
    float shade = clamp(max(0.0, -light) * 0.75 + smoothstep(1.0, 0.54, depth) * 0.6, 0.0, 0.75) * open;
    float shine = clamp(light * 0.6, 0.0, 0.5) * open;
    vec3 fill = mix(mix(vDeep, vBright, smoothstep(0.55, 1.0, t) * 0.5), vBright, wall);
    vec4 surface = vec4(vec3(1.0, 0.95, 0.84) * shine, max(shade, shine));
    return mix(surface, vec4(fill, 1.0), crack);
  }

  void main() {
    float t = vState.x;
    float far = length(vSpot);
    if (vState.y > 23.5) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, smoothstep(1.0, mix(0.0, 0.7, t), far) * mix(0.12, 0.42, t));
      if (far > 1.0) discard;
      return;
    }
    if (vState.y > 19.5) {
      gl_FragColor = broken(t);
      if (far > 1.0 || gl_FragColor.a < 0.01) discard;
      return;
    }
    if (far > 1.0) discard;
    float front = vState.w > 0.5 ? 0.92 : 0.92 * (1.0 - pow(1.0 - t, 3.0));
    float angle = atan(vSpot.y, vSpot.x);
    vec2 around = vec2(cos(angle), sin(angle));
    float behind = front - far;
    float fade = 1.0 - t * t;
    vec3 color;
    float alpha;
    if (vState.y > 0.5) {
      float sector = TURN / 7.0;
      float turned = angle + TURN + vState.z * 6.0;
      float id = mod(floor(turned / sector), 7.0) + vState.z * 30.0;
      float bend = (noise(vec2(far * 5.0, id * 7.0)) - 0.5) * 0.34 * smoothstep(0.0, 0.3, far);
      float side = (mod(turned, sector) - sector * 0.5) * far + bend;
      float split = max(0.0, far - 0.42) * 0.42;
      float away = min(abs(side), abs(abs(side) - split));
      float width = 0.012 + 0.04 * (1.0 - far);
      float grown = step(far, front) * smoothstep(0.0, 0.06, front - far);
      float root = smoothstep(width, width * 0.55, away) * grown;
      color = mix(vDeep * 0.45, vDeep, smoothstep(width, 0.0, away));
      color = mix(color, vBright, smoothstep(width * 0.45, 0.0, away) * smoothstep(0.2, 0.0, front - far));
      alpha = root * smoothstep(1.0, 0.75, t) * 0.95;
    } else {
      color = vBright;
      alpha = smoothstep(0.35, 0.0, behind) * smoothstep(-0.04, 0.05, behind) * (0.5 + noise(around * 6.0 + vState.z * 9.0) * 0.5) * fade * 0.7;
    }
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(color * alpha, alpha);
  }
`;

const untouched = (): THREE.DataTexture => {
  const texture = new THREE.DataTexture(new Uint8Array([128, 128, 255]), 1, 3, THREE.RedFormat);
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
};

export class Rings extends Pool {
  relief = 0;

  constructor() {
    super(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).deleteAttribute('normal').deleteAttribute('uv'), CAPACITY, { aAt: 3, aDeep: 3, aBright: 3, aShape: 4 }, { vertexShader, fragmentShader });
    this.object.renderOrder = 1;
    this.object.material.uniforms['uGround'] = { value: untouched() };
  }

  paint(ground: THREE.Texture): void {
    this.object.material.uniforms['uGround']!.value = ground;
  }

  mark(kind: GroundMark, at: THREE.Vector3, { radius, span, turn = Math.random() * FULL_TURN, ground = 0, fill: [bottom, wall] = EARTH }: MarkStyle): void {
    const heading = Number.isFinite(turn) ? THREE.MathUtils.euclideanModulo(turn / FULL_TURN, 1) : 0;
    this.add(span, { aAt: [at.x, this.levelOf(radius, ground), at.z], aDeep: tone(bottom), aBright: tone(wall), aShape: [radius, marks[kind], heading, isCalm() ? 1 : 0] });
  }

  private levelOf(radius: number, ground: number): number {
    return (radius > WIDE ? Math.max(ground, this.relief) : ground) + HEIGHT;
  }

  burst(element: RingElement, center: THREE.Vector3, radius: number, span = 0.55, ground = 0): void {
    const { look, deep, bright } = styles[element];
    this.add(span, { aAt: [center.x, this.levelOf(radius, ground), center.z], aDeep: tone(deep), aBright: tone(bright), aShape: [radius, looks[look], Math.floor(Math.random() * SEEDS) / SEEDS, isCalm() ? 1 : 0] });
  }
}
