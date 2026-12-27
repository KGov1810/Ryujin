import { fromOffset, hexKey, isTideHigh, TIDE } from '@ryujin/sim';
import type { Battle, Hex, Level, PlacedDragon } from '@ryujin/sim';
import * as THREE from 'three';
import { around, between, FULL_TURN } from './casts/chance.ts';
import type { Effects } from './effects.ts';
import { createGround, noise, smooth } from './ground.ts';
import { paint } from './marsh.ts';
import { isCalm } from './motion.ts';
import { hexToWorld } from './units.ts';

const RISING = 30;
const EBBING = 26;
const HALFWAY = 0.5;
const ALMOST = 0.99;
const MESH = 0.25;
const FENCE = { near: 0.45, far: 1.05 };
const INLAND = 3.2;
const HEART = 1.7;
const DEPTH = 0.58;
const REACH = 1.2;
const FAR_AWAY = 9;
const WAIST = 0.45;
const BREATH = 0.8;

interface Cell {
  at: THREE.Vector3;
  isShoal: boolean;
}

function cellsOf(level: Level): Cell[] {
  const shoals = new Set((level.shoals ?? []).map(hexKey));
  return Array.from({ length: level.rows * level.columns }, (_, i) => {
    const hex = fromOffset(i % level.columns, Math.trunc(i / level.columns));
    return { at: hexToWorld(hex), isShoal: shoals.has(hexKey(hex)) };
  });
}

export function shoalsOf(level: Level): (x: number, z: number) => number {
  const cells = cellsOf(level);
  if (!cells.some(({ isShoal }) => isShoal)) return () => -Infinity;
  return (x, z) => {
    let [shoal, dry] = [Infinity, Infinity];
    for (const { at, isShoal } of cells) {
      const away = (at.x - x) ** 2 + (at.z - z) ** 2;
      if (isShoal) shoal = Math.min(shoal, away);
      else dry = Math.min(dry, away);
    }
    return Math.sqrt(dry) - Math.sqrt(shoal);
  };
}

function tideAt(moment: number): number {
  const since = moment - TIDE.first;
  if (since < -RISING) return 0;
  const age = THREE.MathUtils.euclideanModulo(since, TIDE.every);
  if (age < TIDE.ticks) return 1;
  const share = Math.max((age - TIDE.every) / RISING + 1, 0);
  if (isCalm()) return share > 0 ? HALFWAY : 0;
  if (share > 0) return Math.min(ALMOST, share ** 0.75 + 0.07 * Math.sin(share * Math.PI * 3));
  return Math.max(0, ALMOST - (age - TIDE.ticks) / EBBING);
}

const vertexShader = `
  attribute vec3 aSea;
  attribute vec2 aBeside;
  uniform float uTide, uTime;
  varying vec3 vSea;
  varying vec2 vBeside;
  varying vec2 vSpot;
  void main() {
    vSea = aSea;
    vBeside = aBeside;
    vSpot = position.xz;
    float front = uTide * ${REACH.toFixed(1)} - aSea.y;
    float swell = smoothstep(0.0, 0.7, aSea.x) * smoothstep(0.0, 0.4, front) * aSea.z;
    float height = swell * (${DEPTH.toFixed(2)} * uTide + 0.025 * sin(uTime * 1.7 + position.x * 1.3 + position.z * 0.9));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position + vec3(0.0, height, 0.0), 1.0);
  }
`;

const fragmentShader = `
  uniform float uTide, uTime;
  varying vec3 vSea;
  varying vec2 vBeside;
  varying vec2 vSpot;
  void main() {
    float ragged = sin(vSpot.x * 5.1 + vSpot.y * 2.3) + sin(vSpot.y * 6.7 - vSpot.x * 3.1 + 1.7);
    float shore = vSea.x - 0.05 - 0.025 * ragged;
    float curl = sin(vSpot.x * 11.0 + 2.0 * sin(vSpot.y * 6.0)) + sin(vSpot.y * 13.0 - vSpot.x * 4.0);
    float front = (uTide * ${REACH.toFixed(1)} - vSea.y) * 2.2 + (0.09 * ragged + 0.05 * curl) * (1.0 - uTide);
    float inside = min(shore, front);
    if (inside < 0.0 || vSea.z < 0.01) discard;
    vec2 p = vSpot * 2.7;
    p += 0.7 * vec2(sin(p.y * 1.2 + uTime * 0.9), cos(p.x * 1.1 - uTime * 0.7));
    p += 0.35 * vec2(sin(p.y * 2.6 - uTime * 1.1), cos(p.x * 2.3 + uTime * 0.8));
    float net = smoothstep(0.34, 0.04, abs(sin(p.x) + cos(p.y)));
    float body = smoothstep(0.0, 0.9, inside);
    vec3 color = mix(${paint('#8fefe2')}, ${paint('#1fb3c6')}, body);
    color = mix(color, ${paint('#d8fff6')}, net * 0.42);
    float alpha = mix(0.6, 0.8, body);
    float lace = 0.5 + 0.5 * sin(vSpot.x * 13.0 + sin(vSpot.y * 9.0) * 2.0) * sin(vSpot.y * 12.0 - vSpot.x * 5.0);
    float rim = smoothstep(0.2 + 0.12 * lace, 0.1, shore) * smoothstep(0.0, 0.03, shore);
    float wave = smoothstep(0.26 + 0.18 * lace, 0.08, front) * smoothstep(0.0, 0.05, front) * (1.0 - step(1.0, uTide));
    float away = length(vBeside);
    float risen = smoothstep(0.7, 1.0, uTide);
    float rings = smoothstep(0.55, 0.95, sin(away * 17.0 - uTime * 4.5)) * smoothstep(0.86, 0.5, away) * 0.45;
    float collar = smoothstep(0.07, 0.02, abs(away - 0.42 - 0.03 * sin(atan(vBeside.y, vBeside.x) * 7.0 + uTime * 1.3)));
    float foam = max(max(rim, wave) * 0.95, max(rings, collar * 0.6) * risen);
    color *= 1.0 + 0.55 * smoothstep(0.73, 0.67, away) * risen;
    color = mix(color, ${paint('#ffffff')}, foam);
    gl_FragColor = vec4(color, mix(alpha, 0.96, foam) * vSea.z);
    #include <colorspace_fragment>
  }
`;

interface Sheet {
  shape: THREE.BufferGeometry;
  cells: readonly string[];
}

function sheetOf(level: Level, rise: (hex: Hex) => number): Sheet {
  const land = createGround(level, 0);
  const depthAt = shoalsOf(level);
  const shoals = (level.shoals ?? []).map((hex) => ({ key: hexKey(hex), at: hexToWorld(hex, rise(hex)) }));
  const [columns, rows] = [Math.ceil(14.4 / MESH), Math.ceil(18.6 / MESH)];
  const position: number[] = [];
  const sea: number[] = [];
  const cells: string[] = [];
  const index: number[] = [];
  const known = new Map<number, number>();
  const spot = (corner: number): [number, number] => [-1.7 + (corner % (columns + 1)) * MESH, -1.8 + Math.trunc(corner / (columns + 1)) * MESH];
  const isWet = (corner: number): boolean => depthAt(...spot(corner)) > 0 && land.edge(...spot(corner)) < FENCE.far;
  const vertex = (corner: number): number => {
    const old = known.get(corner);
    if (old !== undefined) return old;
    const [x, z] = spot(corner);
    const away = ({ at }: (typeof shoals)[number]): number => (at.x - x) ** 2 + (at.z - z) ** 2;
    const home = shoals.reduce((best, cell) => (away(cell) < away(best) ? cell : best));
    const [depth, edge] = [depthAt(x, z), land.edge(x, z)];
    const [coming, welling] = [Math.max(0, FENCE.near - edge) / INLAND, 0.86 * (1 - THREE.MathUtils.clamp(depth / HEART, 0, 1))];
    position.push(x, home.at.y + 0.03, z);
    sea.push(depth, Math.min(1, Math.min(coming, welling) + noise(x * 1.7, z * 1.7) * 0.14), 1 - smooth(FENCE.near, FENCE.far, edge));
    known.set(corner, cells.push(home.key) - 1);
    return cells.length - 1;
  };
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const first = row * (columns + 1) + column;
      const corners = [first, first + columns + 1, first + columns + 2, first + 1];
      if (!corners.some(isWet)) continue;
      const [a, b, c, d] = corners.map(vertex) as [number, number, number, number];
      index.push(a, b, c, a, c, d);
    }
  }
  const shape = new THREE.BufferGeometry()
    .setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
    .setAttribute('aSea', new THREE.Float32BufferAttribute(sea, 3))
    .setAttribute('aBeside', new THREE.Float32BufferAttribute(new Float32Array(cells.length * 2).fill(FAR_AWAY), 2))
    .setIndex(index);
  return { shape, cells };
}

export class Tide {
  readonly object: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly cells: readonly string[];
  private readonly shoals: ReadonlySet<string>;
  private readonly size: number;
  private readonly effects: Effects;
  private readonly rise: (hex: Hex) => number;
  private standing = '';
  private wasHigh = false;
  private breath = 0;

  constructor(level: Level, effects: Effects, rise: (hex: Hex) => number) {
    const { shape, cells } = sheetOf(level, rise);
    this.cells = cells;
    this.shoals = new Set(cells);
    this.size = shape.getIndex()!.count;
    this.effects = effects;
    this.rise = rise;
    const material = new THREE.ShaderMaterial({ uniforms: { uTide: { value: 0 }, uTime: { value: 0 } }, vertexShader, fragmentShader, transparent: true, depthWrite: false });
    this.object = Object.assign(new THREE.Mesh(shape, material), { frustumCulled: false, renderOrder: -0.5 });
    this.show(0);
  }

  update({ tick, dragons }: Battle, alpha: number, elapsed: number, time: number): void {
    const tide = tideAt(tick + Math.min(alpha, 0.99));
    this.show(tide);
    this.object.material.uniforms['uTime']!.value = isCalm() ? 0 : time;
    const isHigh = isTideHigh(tick);
    const soaked = tide > 0 ? dragons.filter(({ hex }) => this.shoals.has(hexKey(hex))) : [];
    this.surround(soaked);
    if (isCalm()) return;
    if (isHigh && !this.wasHigh) for (const dragon of soaked) this.splash(dragon);
    this.wasHigh = isHigh;
    if (!isHigh) return;
    this.breath += elapsed;
    if (this.breath < BREATH) return;
    this.breath = 0;
    for (const dragon of soaked) this.sigh(dragon);
  }

  clear(): void {
    this.show(0);
    this.surround([]);
    this.wasHigh = false;
    this.breath = 0;
  }

  private show(tide: number): void {
    this.object.material.uniforms['uTide']!.value = tide;
    this.object.geometry.setDrawRange(0, tide > 0 ? this.size : 0);
  }

  private surround(soaked: readonly PlacedDragon[]): void {
    const standing = soaked.map(({ hex }) => hexKey(hex)).join(' ');
    if (standing === this.standing) return;
    this.standing = standing;
    const places = new Map(soaked.map(({ hex }) => [hexKey(hex), hexToWorld(hex)]));
    const position = this.object.geometry.getAttribute('position');
    const beside = this.object.geometry.getAttribute('aBeside');
    this.cells.forEach((key, i) => {
      const at = places.get(key);
      if (at) beside.setXY(i, position.getX(i) - at.x, position.getZ(i) - at.z);
      else beside.setXY(i, FAR_AWAY, FAR_AWAY);
    });
    beside.needsUpdate = true;
  }

  private splash({ hex }: PlacedDragon): void {
    const { effects } = this;
    const at = hexToWorld(hex, this.rise(hex) + WAIST);
    effects.several(10, (share) => effects.sparks.emit({ look: 'drop', at: at.clone().add(around(share * FULL_TURN, 0.4, 0)), velocity: around(share * FULL_TURN, between(0.8, 1.5), between(1.6, 2.8)), color: '#bdf7f2', size: between(0.12, 0.2), span: between(0.4, 0.6), gravity: 8 }));
  }

  private sigh({ hex }: PlacedDragon): void {
    this.effects.sparks.emit({ look: 'bubble', at: hexToWorld(hex, this.rise(hex) + WAIST).add(around(between(0, FULL_TURN), 0.5, 0)), velocity: new THREE.Vector3(0, between(0.3, 0.5), 0), color: '#8fe9ee', size: between(0.1, 0.16), span: between(0.9, 1.2) });
  }
}
