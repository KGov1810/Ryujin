import * as THREE from 'three';
import { Pool, noise, tone } from './pool.ts';
import { isCalm } from './motion.ts';

const CAPACITY = 128;
const HEIGHT = 0.14;
const WIDE = 1.6;
const SEEDS = 64;
const looks = { flames: 0, ripples: 1, cracks: 2, cloud: 3, slabs: 4, bands: 5, roots: 6, swirl: 7, frost: 8, bog: 9, eclipse: 10, rifts: 11, petals: 12, crater: 13, rays: 14 };

const marks = { rupture: 20, crater: 21, plates: 22, gash: 23, shade: 24 };
const FULL_TURN = Math.PI * 2;
const EARTH = ['#160c06', '#8a5f38'] as const;

export type RingLook = keyof typeof looks;
export type GroundMark = keyof typeof marks;

export interface MarkStyle {
  radius: number;
  span: number;
  turn?: number;
  ground?: number;
  fill?: readonly [bottom: string, wall: string];
}

interface RingStyle {
  look: RingLook;
  deep: string;
  bright: string;
}

const styles = {
  fire: { look: 'flames', deep: '#d9240a', bright: '#ff8c14' },
  water: { look: 'ripples', deep: '#45b8fa', bright: '#c7f5ff' },
  lightning: { look: 'cracks', deep: '#4d9eff', bright: '#ebffff' },
  dust: { look: 'cloud', deep: '#ebdec7', bright: '#ebdec7' },
  stone: { look: 'cracks', deep: '#5e4630', bright: '#d9b98a' },
  leaf: { look: 'ripples', deep: '#4f9c2a', bright: '#dcff9a' },
  wind: { look: 'ripples', deep: '#a9cfe8', bright: '#ffffff' },
  ice: { look: 'cracks', deep: '#4f86f0', bright: '#cfe6ff' },
  venom: { look: 'ripples', deep: '#8a35b0', bright: '#f0b8ff' },
  iron: { look: 'cracks', deep: '#7a2408', bright: '#ff9436' },
  moon: { look: 'ripples', deep: '#5a48d8', bright: '#fff1c2' },
  coral: { look: 'ripples', deep: '#f2604c', bright: '#ffe3c2' },
  magma: { look: 'flames', deep: '#7a1206', bright: '#ff6a1e' },
  storm: { look: 'cracks', deep: '#c88a10', bright: '#fff3b0' },
  shadow: { look: 'ripples', deep: '#4a1238', bright: '#ff4a78' },
  spirit: { look: 'ripples', deep: '#8a9a1f', bright: '#fff0a0' },
  mercury: { look: 'ripples', deep: '#3f9f95', bright: '#dcfff8' },
  comet: { look: 'flames', deep: '#3a3fd0', bright: '#ffb07a' },
  soul: { look: 'ripples', deep: '#0f8f60', bright: '#c4ffe0' },
  sun: { look: 'ripples', deep: '#f0a010', bright: '#fff6c0' },
  void: { look: 'ripples', deep: '#4a1590', bright: '#e6b4ff' },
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
    vSize = abs(aShape.x);
    vSpot = position.xz * 2.0;
    if (aShape.x < 0.0) vSpot.x = -vSpot.x;
    vDeep = aDeep;
    vBright = aBright;
    vState = vec4(t, aShape.yz, aShape.w + (aShape.x < 0.0 ? 2.0 : 0.0));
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
  const float SEEDS = 64.0;

  vec3 hexagon(vec2 p) {
    vec2 grid = vec2(1.0, 1.7320508);
    vec4 cell = floor(vec4(p, p - vec2(0.5, 0.8660254)) / grid.xyxy) + 0.5;
    vec4 near = vec4(p - cell.xy * grid, p - vec2(0.5, 0.8660254) - cell.zw * grid);
    return dot(near.xy, near.xy) < dot(near.zw, near.zw) ? vec3(near.xy, scatter(cell.xy)) : vec3(near.zw, scatter(cell.zw + 40.5));
  }

  float flowers(float angle, float far, float count, float place, float size) {
    float sector = TURN / count;
    float turned = mod(angle, sector) - sector * 0.5;
    vec2 p = far * vec2(cos(turned), sin(turned)) - vec2(place, 0.0);
    float petal = 0.5 + 0.5 * cos(atan(p.y, p.x) * 5.0);
    return length(p) / max(0.001, size * (0.5 + 0.5 * petal));
  }

  float patches(vec2 p) {
    return noise(p) * 0.6 + noise(mat2(0.8, 0.6, -0.6, 0.8) * p * 2.3 + 11.0) * 0.4;
  }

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
    bool inward = vState.w > 1.5;
    float front = inward || vState.w > 0.5 ? 0.92 : 0.92 * (1.0 - pow(1.0 - t, 3.0));
    float angle = atan(vSpot.y, vSpot.x);
    vec2 around = vec2(cos(angle), sin(angle));
    float behind = front - far;
    float fade = 1.0 - t * t;
    vec3 color;
    float alpha;
    float cover = 1.0;
    if (vState.y < 0.5) {
      vec2 lick = around * (9.0 + far * 4.0) + vState.z * 20.0;
      float tongue = noise(lick + t * 3.0) * 0.65 + noise(lick * 2.3 - t * 6.0) * 0.35;
      float heat = 1.0 - behind / (0.03 + tongue * tongue * 0.75);
      heat *= smoothstep(-0.03, 0.01, behind);
      color = mix(vDeep, vBright, smoothstep(0.1, 0.5, heat));
      color = mix(color, vec3(1.0, 0.95, 0.7), smoothstep(0.65, 1.0, heat));
      alpha = smoothstep(0.0, 0.18, heat) * fade * 0.92;
      cover = 0.9;
    } else if (vState.y < 1.5) {
      float wobble = (noise(around * 5.0 + vState.z * 20.0 + t * 2.0) - 0.5) * 0.06;
      behind += wobble;
      float crest = smoothstep(0.035, 0.0, abs(behind - 0.02));
      float ripple = pow(0.5 + 0.5 * sin(behind * 52.0), 4.0) * smoothstep(0.42, 0.05, behind);
      float inside = smoothstep(-0.01, 0.02, behind) * smoothstep(0.45, 0.0, behind);
      color = mix(vDeep, vBright, ripple);
      color = mix(color, vec3(1.0), crest);
      alpha = max(crest, inside * (0.5 + ripple * 0.4)) * fade * 0.9;
    } else if (vState.y < 2.5) {
      float sector = 6.2832 / 7.0;
      float turned = angle + vState.z * 6.0;
      float branch = abs(mod(turned, sector) - sector * 0.5) * far;
      float crack = smoothstep(0.045, 0.01, branch + (noise(vSpot * 9.0 + vState.z * 9.0) - 0.5) * 0.12) * step(far, front);
      float edge = smoothstep(0.05, 0.0, abs(behind));
      color = mix(vDeep, vBright, max(crack, edge));
      alpha = max(crack * (1.0 - far * 0.6), edge * 0.8) * fade;
      cover = 0.6;
    } else if (vState.y > 13.5) {
      float sector = TURN / 16.0;
      float turned = angle + TURN + vState.z * 6.0;
      float tip = (mod(floor(turned / sector), 2.0) < 0.5 ? 1.0 : 0.72) * front;
      float halfWay = 0.44 * sector * clamp((tip - far) / max(0.01, tip - 0.3), 0.0, 1.0);
      float ray = smoothstep(0.0, 0.03, (halfWay - abs(mod(turned, sector) - sector * 0.5)) * far) * step(0.33, far);
      float disc = smoothstep(0.02, 0.0, abs(far - 0.27) - 0.025);
      float core = smoothstep(0.3, 0.0, far) * 0.35;
      color = mix(vDeep, vBright, smoothstep(1.0, 0.35, far));
      alpha = max(max(ray, disc), core) * fade * 0.9;
      cover = 0.5;
    } else if (vState.y > 12.5) {
      float rough = noise(around * 7.0 + vState.z * 20.0);
      float rim = smoothstep(0.1, 0.03, abs(far - 0.5 - (rough - 0.5) * 0.08));
      float sector = TURN / 12.0;
      float turned = angle + TURN + vState.z * 6.0;
      float id = scatter(vec2(mod(floor(turned / sector), 12.0), floor(vState.z * SEEDS + 0.5)));
      float reach = 0.51 + (0.17 + id * 0.3) * smoothstep(0.1, 0.8, front);
      float streak = smoothstep(0.0, 0.03, (0.3 * sector * (1.0 - smoothstep(0.5, reach, far)) - abs(mod(turned, sector) - sector * 0.5)) * far) * step(0.5, far);
      float bowl = smoothstep(0.52, 0.4, far);
      float ember = smoothstep(0.55, 0.85, noise(vSpot * 7.0 + vState.z * 9.0)) * bowl * (1.0 - t);
      color = mix(vDeep * 0.35, vDeep, smoothstep(0.1, 0.5, far));
      color = mix(color, vBright, max(max(rim, streak), ember));
      alpha = max(max(rim, streak * 0.9), bowl * 0.8) * fade * smoothstep(0.0, 0.06, t);
    } else if (vState.y > 11.5) {
      float open = smoothstep(0.0, 0.22, t);
      float turned = angle + TURN + vState.z * 6.0 + t * 0.35;
      float outer = flowers(turned, far, 8.0, 0.76, 0.2 * open);
      float inner = flowers(turned + 0.4, far, 5.0, 0.4, 0.16 * smoothstep(0.08, 0.32, t));
      float bloom = min(outer, inner);
      float vine = smoothstep(0.018, 0.006, abs(far - 0.76 - 0.025 * sin(turned * 16.0))) * open;
      color = mix(vDeep, vBright, smoothstep(1.0, 0.45, bloom));
      color = mix(color, vec3(1.0, 0.72, 0.12), smoothstep(0.3, 0.2, bloom));
      alpha = max(smoothstep(1.0, 0.9, bloom), vine * 0.7) * fade * 0.95;
    } else if (vState.y > 10.5) {
      float sector = TURN / 5.0;
      float turned = angle + TURN + vState.z * 6.0;
      float bend = (noise(vec2(far * 6.0, floor(turned / sector) * 7.0 + vState.z * 30.0)) - 0.5) * 0.22;
      float away = abs((mod(turned, sector) - sector * 0.5) * far + bend * far);
      float width = 0.02 + 0.075 * (1.0 - far) * smoothstep(0.0, 0.15, far);
      float open = step(far, front) * smoothstep(0.0, 0.1, front - far);
      float crust = smoothstep(width + 0.045, width + 0.02, away) * open;
      float melt = smoothstep(width, width * 0.35, away) * open;
      float pulse = 0.8 + 0.2 * noise(vec2(far * 9.0 - t * 8.0, vState.z * 9.0));
      color = mix(vDeep * 0.4, vBright, melt);
      color = mix(color, vec3(1.0, 0.93, 0.6), smoothstep(0.75, 1.0, melt) * pulse);
      alpha = crust * smoothstep(1.0, 0.75, t) * 0.95;
    } else if (vState.y > 9.5) {
      float disc = 0.8 * smoothstep(0.0, 0.7, front);
      float shade = smoothstep(disc + 0.01, disc - 0.02, far);
      float edge = far - disc;
      float line = smoothstep(0.035, 0.012, abs(edge));
      float flare = step(0.0, edge) * smoothstep(0.2, 0.0, edge) * (0.25 + 0.75 * noise(around * 7.0 + vState.z * 20.0 + t));
      color = mix(vDeep * 0.12, mix(vDeep, vBright, 0.55), flare);
      color = mix(color, vBright, line);
      alpha = max(shade * 0.65, max(line, flare)) * fade;
    } else if (vState.y > 8.5) {
      float shore = front * (0.82 + (noise(around * 2.6 + vState.z * 20.0) - 0.5) * 0.4);
      float pool = smoothstep(0.0, 0.05, shore - far);
      float rim = pool * smoothstep(0.1, 0.03, shore - far);
      vec2 grid = vSpot * vSize / 0.75 + vState.z * 40.0;
      vec2 cell = floor(grid);
      float luck = scatter(cell);
      float life = fract(t * 2.2 + luck);
      vec2 middle = vec2(0.5) + (vec2(scatter(cell + 7.0), scatter(cell + 19.0)) - 0.5) * 0.35;
      float size = 0.32 * sqrt(life);
      float away = length(fract(grid) - middle);
      float bubble = smoothstep(size, size - 0.04, away) * step(life, 0.86) * step(0.35, luck);
      float skin = bubble * smoothstep(size - 0.12, size - 0.03, away);
      float shine = smoothstep(0.08, 0.03, length(fract(grid) - middle - vec2(-0.1, -0.1) * life)) * bubble;
      float slick = patches(vSpot * vSize * 1.1 + vec2(t * 1.5, vState.z * 9.0));
      color = mix(vDeep * 0.55, vDeep, smoothstep(0.35, 0.65, slick));
      color = mix(color, mix(vDeep, vBright, 0.45), bubble);
      color = mix(color, vBright, max(max(skin, shine), rim * 0.8));
      alpha = pool * smoothstep(1.0, 0.7, t) * 0.8;
    } else if (vState.y > 7.5) {
      float sector = TURN / 6.0;
      float fold = abs(mod(angle + TURN + vState.z * 6.0, sector) - sector * 0.5);
      vec2 p = far * vec2(cos(fold), sin(fold));
      float arm = smoothstep(0.016, 0.004, p.y);
      float along = p.x - p.y * 0.75;
      float barb = smoothstep(0.2, 0.06, abs(fract(along * 7.0) - 0.5)) * step(p.y, 0.34 * (1.05 - along) * (0.45 + 0.55 * scatter(vec2(floor(along * 7.0), floor(vState.z * SEEDS + 0.5))))) * step(0.12, along);
      float grown = smoothstep(0.0, 0.05, front - far);
      float sheet = grown * (0.22 + 0.3 * smoothstep(0.35, 0.75, patches(vSpot * vSize * 1.1 + vState.z * 30.0)));
      float rim = smoothstep(0.05, 0.0, abs(behind));
      float ice = max(max(arm, barb) * grown, rim);
      color = mix(mix(vDeep, vBright, 0.6), vec3(1.0), ice);
      alpha = max(sheet, ice * 0.95) * smoothstep(1.0, 0.7, t);
      cover = 0.85;
    } else if (vState.y > 6.5) {
      float flow = vState.w > 2.5 || (vState.w > 0.5 && vState.w < 1.5) ? 0.0 : t;
      float spin = angle + log(far + 0.08) * 2.6 - flow * 7.0 + vState.z * 6.0;
      float arm = 0.5 + 0.5 * cos(spin * 3.0);
      float wisp = noise(vec2(cos(spin), sin(spin)) * 2.2 + far * 5.0 + flow * (inward ? 6.0 : -6.0));
      float blade = smoothstep(0.52, 0.95, arm + (wisp - 0.5) * 0.45);
      float inside = smoothstep(-0.02, 0.08, behind) * smoothstep(0.03, 0.2, far);
      color = mix(vDeep, vBright, blade);
      color = mix(color, vec3(1.0), smoothstep(0.98, 1.1, arm + wisp * 0.12) * 0.5);
      alpha = blade * inside * smoothstep(1.0, 0.8, far) * fade * 0.9;
    } else if (vState.y > 5.5) {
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
    } else if (vState.y > 4.5) {
      float first = smoothstep(0.03, 0.014, abs(behind - 0.02));
      float second = smoothstep(0.02, 0.008, abs(behind - 0.13)) * step(0.0, front - 0.13);
      color = mix(vDeep, vBright, first);
      color = mix(color, vec3(1.0), first * (1.0 - t) * 0.6);
      alpha = max(first, second * 0.8) * fade;
      cover = 0.8;
    } else if (vState.y > 3.5) {
      float scale = vSize / 0.95;
      vec3 tile = hexagon(vSpot * scale + vState.z * 20.0);
      float side = max(abs(tile.x), dot(abs(tile.xy), vec2(0.5, 0.8660254)));
      float up = smoothstep(0.0, 0.1, front - length(vSpot - tile.xy / scale)) * step(length(vSpot - tile.xy / scale), 0.9);
      float slab = smoothstep(0.46, 0.43, side) * up * step(0.12, tile.z);
      float lip = slab * smoothstep(0.33, 0.4, side);
      float light = 0.55 + 0.45 * tile.z;
      color = mix(mix(vDeep, vBright, 0.35) * light, vBright, lip * step(0.0, -tile.y - tile.x * 0.3));
      color = mix(color, vDeep * 0.5, lip * step(0.0, tile.y + tile.x * 0.3) * 0.7);
      alpha = slab * smoothstep(1.0, 0.7, t) * 0.95;
    } else {
      color = vBright;
      alpha = smoothstep(0.35, 0.0, behind) * smoothstep(-0.04, 0.05, behind) * (0.5 + noise(around * 6.0 + vState.z * 9.0) * 0.5) * fade * 0.7;
    }
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(color * alpha, alpha * cover);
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

  static lookOf(element: RingElement): RingLook {
    return styles[element].look;
  }

  paint(ground: THREE.Texture): void {
    this.object.material.uniforms['uGround']!.value = ground;
  }

  mark(kind: GroundMark, at: THREE.Vector3, { radius, span, turn = Math.random() * FULL_TURN, ground = 0, fill: [bottom, wall] = EARTH }: MarkStyle): void {
    const heading = Number.isFinite(turn) ? THREE.MathUtils.euclideanModulo(turn / FULL_TURN, 1) : 0;
    this.add(span, { aAt: [at.x, this.levelOf(radius, ground), at.z], aDeep: tone(bottom), aBright: tone(wall), aShape: [radius, marks[kind], heading, isCalm() ? 1 : 0] });
  }

  private levelOf(radius: number, ground: number): number {
    return (Math.abs(radius) > WIDE ? Math.max(ground, this.relief) : ground) + HEIGHT;
  }

  burst(element: RingElement, center: THREE.Vector3, radius: number, span = 0.55, ground = 0, look: RingLook = styles[element].look): void {
    const { deep, bright } = styles[element];
    this.add(span, { aAt: [center.x, this.levelOf(radius, ground), center.z], aDeep: tone(deep), aBright: tone(bright), aShape: [radius, looks[look], Math.floor(Math.random() * SEEDS) / SEEDS, isCalm() ? 1 : 0] });
  }
}
