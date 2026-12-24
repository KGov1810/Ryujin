import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { around, between, FULL_TURN, pick, spread } from './casts/chance.ts';
import { Crystals } from './crystals.ts';
import type { CrystalElement } from './crystals.ts';
import { isCalm } from './motion.ts';
import { Pieces } from './pieces.ts';
import { Ribbons } from './ribbons.ts';
import type { RibbonElement } from './ribbons.ts';
import { Rings } from './rings.ts';
import type { RingElement } from './rings.ts';
import { Sparks } from './sparks.ts';
import { Streams } from './streams.ts';
import { Waves } from './wave.ts';

const SKY_HEIGHT = 9;
const LOB_FLIGHT = 0.24;
const LOB_ARC = 0.5;
const CALM_SHARE = 0.3;
const GROUND = './effects/ground.webp';
const PIECES = './effects/pieces.glb';
const DEBRIS_GRAVITY = 9;
const DEBRIS_REST = 0.3;
const RAGE_FLIGHT = 0.16;
const RAGE_HITS = 4;
const golds = ['#fff3b0', '#ffd84a', '#ffb51f'] as const;

interface Delayed {
  wait: number;
  run: () => void;
}

interface Tint {
  ball: string;
  drops: readonly string[];
  burst: number;
}

export const tints = {
  water: { ball: '#58bdea', drops: ['#bff0ff', '#6fd3f2', '#e8fbff', '#3fa9e0'], burst: 0.95 },
  leaf: { ball: '#8fd43f', drops: ['#dcff9a', '#8fd43f', '#4f9c2a', '#f2ffd0'], burst: 1 },
  venom: { ball: '#a844c8', drops: ['#e9a6ff', '#b04fd0', '#6d2a92', '#c9f04a'], burst: 1.3 },
  wind: { ball: '#dff0fb', drops: ['#ffffff', '#dff0fb', '#a9cfe8', '#f4fbff'], burst: 1 },
  coral: { ball: '#ff7a5c', drops: ['#ffe3c2', '#ff8d6b', '#ffffff', '#f2604c'], burst: 1 },
  spirit: { ball: '#e6d84a', drops: ['#fff0a0', '#d6e04a', '#a4c43a', '#ffffff'], burst: 0.95 },
  mercury: { ball: '#a8ece0', drops: ['#ffffff', '#dcfff8', '#8fe0d4', '#c8d2dc'], burst: 0.8 },
} as const satisfies Partial<Record<RibbonElement & RingElement, Tint>>;

export const rubble = {
  iron: ['#ffb066', '#ff7a2a', '#d7dee8', '#ffe0a8'],
  magma: ['#ffd08a', '#ff6a24', '#3a1612', '#5a1a0c'],
} as const satisfies Partial<Record<RingElement, readonly string[]>>;

const flashes = {
  lightning: ['#6fe4ff', '#d8fbff', '#9db4ff'],
} as const satisfies Partial<Record<CrystalElement & RingElement & RibbonElement, readonly string[]>>;

export const blades = {
  shadow: ['#ff4a78', '#ffd6e0', '#4a1238'],
  soul: ['#3ff0a0', '#d0ffe6', '#0f8f60'],
} as const satisfies Partial<Record<RibbonElement & RingElement, readonly string[]>>;

export type Liquid = keyof typeof tints;
export type Flash = keyof typeof flashes;

export class Effects {
  readonly object = new THREE.Group();
  readonly rings = new Rings();
  readonly ribbons = new Ribbons();
  readonly crystals = new Crystals();
  readonly sparks = new Sparks();
  readonly streams = new Streams();
  readonly waves = new Waves();
  readonly pieces = new Pieces();
  private readonly pools = [this.rings, this.streams, this.ribbons, this.crystals, this.sparks, this.pieces, this.waves];
  private readonly delayed: Delayed[] = [];
  onQuake: (at: THREE.Vector3, reach: number, seconds: number) => void = () => undefined;
  onPieces: (geometries: ReadonlyMap<string, THREE.BufferGeometry>) => void = () => undefined;
  onDim: (level: number, seconds: number) => void = () => undefined;

  constructor() {
    this.object.add(...this.pools.map((pool) => pool.object));
  }

  set relief(height: number) {
    this.rings.relief = height;
  }

  async load(): Promise<void> {
    const ground = new THREE.TextureLoader().loadAsync(GROUND).then((picture) => {
      Object.assign(picture, { flipY: false, format: THREE.RedFormat, anisotropy: 4 });
      this.rings.paint(picture);
    });
    const pieces = new GLTFLoader().loadAsync(PIECES).then(({ scene }) => {
      const geometries = new Map<string, THREE.BufferGeometry>();
      scene.traverse((node) => {
        if (node instanceof THREE.Mesh) geometries.set(node.name, node.geometry as THREE.BufferGeometry);
      });
      this.pieces.fill(geometries);
      this.onPieces(geometries);
    });
    await Promise.all([
      ground.catch((error: unknown) => console.warn('The broken ground is unavailable, spells play without it', error)),
      pieces.catch((error: unknown) => console.warn('The spell pieces are unavailable, spells play without them', error)),
    ]);
  }

  quake(at: THREE.Vector3, reach: number, seconds: number): void {
    if (!isCalm()) this.onQuake(at, reach, seconds);
  }

  dim(level: number, seconds: number): void {
    if (!isCalm()) this.onDim(level, seconds);
  }

  debris(element: CrystalElement, at: THREE.Vector3, count: number, pace: number, size: number): void {
    this.several(count, (share) => {
      const angle = (share + spread(0.05)) * FULL_TURN;
      const lift = between(2.6, 4.6);
      this.crystals.toss(element, at.clone().add(around(angle, pace * between(0.05, 0.3), 0.05)), around(angle, pace * between(0.6, 1.3), lift), size * between(0.6, 1.3), (2 * lift) / DEBRIS_GRAVITY + DEBRIS_REST, DEBRIS_GRAVITY);
    });
  }

  dust(at: THREE.Vector3, radius: number, count: number, color: string): void {
    this.several(count, (share) => {
      const angle = (share + spread(0.05)) * FULL_TURN;
      this.sparks.emit({ look: 'dust', at: at.clone().add(around(angle, radius * between(0.3, 0.6), 0.2)), velocity: around(angle, radius * between(0.5, 0.9), 0.15), color, size: between(0.55, 0.9) * Math.sqrt(radius), span: between(0.8, 1.3) });
    });
  }

  breathe(from: THREE.Vector3, to: THREE.Vector3): void {
    const reach = to.clone().sub(from);
    const length = Math.max(reach.length(), 1.4);
    const aim = reach.normalize();
    this.sparks.emit({ look: 'sun', at: from, color: '#ffa630', size: 0.62, span: 0.32 });
    this.several(30, () => {
      const velocity = aim.clone().multiplyScalar((length * between(0.5, 1.2)) / 0.42).add(new THREE.Vector3(spread(1.3), spread(0.6) + 0.4, spread(1.3)));
      this.sparks.emit({ look: 'flame', at: from, velocity, size: between(0.17, 0.32), span: between(0.3, 0.52), gravity: -1.5 });
    });
    this.several(9, () => {
      const velocity = aim.clone().multiplyScalar(length * between(1.6, 2.8)).add(new THREE.Vector3(spread(1.8), between(0.4, 1.8), spread(1.8)));
      this.sparks.emit({ look: 'shard', at: from, velocity, color: pick(['#ffd35a', '#ff8a2a']), size: 0.055, span: between(0.4, 0.65), gravity: 1 });
    });
  }

  lob(liquid: Liquid, from: THREE.Vector3, to: THREE.Vector3): void {
    const { ball, drops, burst } = tints[liquid];
    const end = to.clone();
    const gravity = (8 * LOB_ARC) / LOB_FLIGHT ** 2;
    const velocity = end.clone().sub(from).divideScalar(LOB_FLIGHT);
    velocity.y += (gravity * LOB_FLIGHT) / 2;
    this.sparks.emit({ look: 'bubble', at: from, velocity, color: ball, size: 0.3, span: LOB_FLIGHT, gravity });
    for (const turn of [0, Math.PI]) this.ribbons.trail(liquid, from, end, 0.1, turn, LOB_FLIGHT * 1.5);
    this.later(LOB_FLIGHT, () => {
      this.rings.burst(liquid, end, burst, 0.45, Math.max(0, end.y - 0.45));
      for (let i = 0; i < 3; i++) this.ribbons.orbit(liquid, end, { radius: 0.7, height: 0.55, spin: 2.4 }, 0.08, (i / 3) * FULL_TURN, 1.7, 0.42);
      this.several(9, () => this.sparks.emit({ look: 'drop', at: end, velocity: around(between(0, FULL_TURN), between(0.6, 2), between(1.2, 3)), color: pick(drops), size: between(0.06, 0.11), span: 0.42, gravity: 8 }));
    });
  }

  strike(flash: Flash, points: THREE.Vector3[]): void {
    points.slice(1).forEach((end, i) => {
      const start = points[i]!;
      this.lightning(flash, start, end, Math.max(0.04, 0.075 - i * 0.015), 0.2, Math.max(3, Math.round(start.distanceTo(end) * 2)), 0.24);
      this.shatter(flash, end, 6, 0.07);
    });
  }

  blaze(center: THREE.Vector3, radius: number, targets: THREE.Vector3[]): void {
    this.rings.burst('fire', center, radius, 0.7, center.y);
    this.later(0.12, () => this.rings.burst('fire', center, radius * 0.72, 0.6, center.y));
    this.sparks.emit({ look: 'sun', at: center.clone().setY(1.2), color: '#ff9a26', size: Math.min(radius, 3) * 0.8, span: 0.6 });
    if (!isCalm()) for (let i = 0; i < 7; i++) this.ribbons.orbit('fire', center, { radius: radius * between(0.55, 0.85), height: between(0.7, 1.5), spin: 1.1 }, between(0.16, 0.26), (i / 7) * FULL_TURN, between(0.6, 0.95), between(0.55, 0.75));
    this.several(70, () => {
      const velocity = around(between(0, FULL_TURN), radius * between(0.7, 1.7), between(0.5, 2.4));
      this.sparks.emit({ look: 'flame', at: center.clone().setY(0.4), velocity, size: between(0.2, 0.38), span: between(0.45, 0.8), gravity: 1.2 });
    });
    for (const target of targets) this.pillar(target);
  }

  surge(liquid: Liquid, center: THREE.Vector3, radius: number, targets: THREE.Vector3[]): void {
    for (const [wait, share] of [[0, 1], [0.16, 0.8], [0.32, 0.6]] as const) this.later(wait, () => this.rings.burst(liquid, center, radius * share, 0.75, center.y));
    if (!isCalm()) for (let i = 0; i < 9; i++) this.ribbons.orbit(liquid, center, { radius: radius * between(0.5, 0.95), height: between(0.5, 1.2), spin: 2.2 }, between(0.14, 0.24), (i / 9) * FULL_TURN, between(1, 1.6), between(0.7, 0.95));
    this.several(60, (share) => {
      const velocity = around(share * FULL_TURN, radius * between(1.1, 1.6), between(2.2, 4));
      this.sparks.emit({ look: 'drop', at: center.clone().setY(0.25), velocity, color: pick(tints[liquid].drops), size: between(0.08, 0.16), span: 0.7, gravity: 8 });
    });
    for (const target of targets) this.later(0.18, () => this.fountain(liquid, target));
  }

  storm(flash: Flash, targets: THREE.Vector3[]): void {
    targets.forEach((target, i) => {
      this.later(Math.min(i * 0.055, 0.9), () => {
        const sky = target.clone().add(new THREE.Vector3(spread(1.2), SKY_HEIGHT, spread(0.6)));
        this.lightning(flash, sky, target, 0.13, 0.5, 8, 0.32);
        this.rings.burst(flash, target, 1.15, 0.5, target.y);
        this.cluster(flash, target, 5, between(0.5, 0.65));
        this.shatter(flash, target, 5, 0.09);
      });
    });
  }

  rage(from: THREE.Vector3, points: readonly THREE.Vector3[]): void {
    this.sparks.emit({ look: 'sun', at: from, color: '#ffc93a', size: 0.9, span: 0.3 });
    for (const point of points.slice(0, RAGE_HITS)) {
      this.sparks.emit({ look: 'shard', at: from, velocity: point.clone().sub(from).divideScalar(RAGE_FLIGHT), color: '#ffd84a', size: 0.2, span: RAGE_FLIGHT });
      this.later(RAGE_FLIGHT, () => {
        this.sparks.emit({ look: 'sun', at: point, color: '#ffb51f', size: 1.25, span: 0.4 });
        this.several(8, (share) => this.sparks.emit({ look: 'shard', at: point, velocity: around(share * FULL_TURN, between(2.4, 3.6), between(1.4, 3)), color: pick(golds), size: between(0.12, 0.18), span: 0.45, gravity: 5 }));
      });
    }
  }

  puff(at: THREE.Vector3, energy: number): void {
    this.several(6, () => this.sparks.emit({ look: 'smoke', at: at.clone().setY(at.y + 0.4), velocity: new THREE.Vector3(spread(1.2), between(0.2, 1.4), spread(1.2)), color: pick(['#efe6d6', '#cfc2b0', '#a99c90']), size: between(0.2, 0.34), span: 0.5 }));
    for (let i = 0; i < energy * 3; i++) this.sparks.emit({ look: 'seal', at: at.clone().setY(at.y + 0.5), velocity: new THREE.Vector3(spread(0.45), between(2.4, 3.4), spread(0.45)), color: '#ffcf3f', size: 0.13, span: 0.7, gravity: 1 });
  }

  land(at: THREE.Vector3): void {
    this.rings.burst('dust', at, 1.5, 0.45, at.y);
    this.several(12, (share) => this.sparks.emit({ look: 'smoke', at: at.clone().setY(at.y + 0.1), velocity: around(share * FULL_TURN, 2.4, 0.5), color: pick(['#efe6d6', '#d9dfc0']), size: 0.26, span: 0.45 }));
  }

  alarm(at: THREE.Vector3): void {
    this.several(16, () => this.sparks.emit({ look: 'shard', at: at.clone().setY(0.8), velocity: new THREE.Vector3(spread(2.4), between(0.4, 2.8), spread(2.4)), color: pick(['#ff4a3a', '#ff9a7a']), size: 0.12, span: 0.5, gravity: 4 }));
  }

  clear(): void {
    this.delayed.length = 0;
    for (const pool of this.pools) pool.clear();
  }

  update(elapsed: number): void {
    for (const pool of this.pools) pool.update(elapsed);
    this.runDelayed(elapsed);
  }

  several(count: number, emit: (share: number) => void): void {
    const kept = isCalm() ? Math.ceil(count * CALM_SHARE) : count;
    for (let i = 0; i < kept; i++) emit(i / kept);
  }

  later(wait: number, run: () => void): void {
    this.delayed.push({ wait, run });
  }

  private runDelayed(elapsed: number): void {
    for (const item of [...this.delayed]) {
      item.wait -= elapsed;
      if (item.wait > 0) continue;
      this.delayed.splice(this.delayed.indexOf(item), 1);
      item.run();
    }
  }

  private pillar(at: THREE.Vector3): void {
    this.several(6, () => this.sparks.emit({ look: 'flame', at: at.clone().setY(at.y + 0.15), velocity: new THREE.Vector3(spread(0.6), between(1, 2.6), spread(0.6)), size: between(0.15, 0.26), span: between(0.4, 0.65), gravity: 0.5 }));
  }

  private cluster(element: CrystalElement, at: THREE.Vector3, count: number, span: number): void {
    for (let i = 0; i < count; i++) {
      const angle = ((i + Math.random() * 0.6) / count) * FULL_TURN;
      const foot = at.clone().add(around(angle, 0.3, 0));
      this.crystals.sprout(element, foot, foot.clone().add(around(angle, between(0.2, 0.4), between(0.4, 0.8))), between(0.07, 0.11), span);
    }
  }

  private fountain(liquid: Liquid, at: THREE.Vector3): void {
    this.ribbons.orbit(liquid, at, { radius: 0.6, height: 0.9, spin: 5 }, 0.09, Math.random() * FULL_TURN, 2.6, 0.5);
    this.several(4, () => this.sparks.emit({ look: 'drop', at: at.clone().setY(at.y + 0.2), velocity: new THREE.Vector3(spread(0.9), between(1.8, 3.8), spread(0.9)), color: pick(tints[liquid].drops), size: between(0.07, 0.12), span: 0.5, gravity: 7 }));
  }

  private shatter(flash: Flash, at: THREE.Vector3, count: number, size: number): void {
    this.several(count, () => this.sparks.emit({ look: 'shard', at, velocity: new THREE.Vector3(spread(2.4), between(1, 3), spread(2.4)), color: pick(flashes[flash]), size, span: 0.4, gravity: 6 }));
  }

  private lightning(flash: Flash, from: THREE.Vector3, to: THREE.Vector3, width: number, jitter: number, steps: number, span: number): void {
    let previous = from.clone();
    for (let s = 1; s <= steps; s++) {
      const next = from.clone().lerp(to, s / steps);
      if (s < steps) next.add(new THREE.Vector3(spread(jitter), spread(jitter), spread(jitter)));
      const overlap = next.clone().sub(previous).multiplyScalar(0.12);
      this.crystals.link(flash, previous.clone().sub(overlap), next.clone().add(overlap), width, span);
      this.ribbons.beam(flash, previous, next, width * 4, span);
      previous = next;
    }
  }
}
