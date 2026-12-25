import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { around, between, FULL_TURN, pick, spread } from './casts/chance.ts';
import { Crystals } from './crystals.ts';
import type { CrystalElement } from './crystals.ts';
import { isCalm } from './motion.ts';
import { loadPicture } from './pictures.ts';
import { Pieces } from './pieces.ts';
import { Ribbons } from './ribbons.ts';
import { Rings } from './rings.ts';
import { Sparks } from './sparks.ts';
import { Spreads } from './spreads.ts';
import { Streams } from './streams.ts';
import { Waves } from './wave.ts';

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

export class Effects {
  readonly object = new THREE.Group();
  readonly rings = new Rings();
  readonly ribbons = new Ribbons();
  readonly crystals = new Crystals();
  readonly sparks = new Sparks();
  readonly spreads = new Spreads();
  readonly streams = new Streams();
  readonly waves = new Waves();
  readonly pieces = new Pieces();
  private readonly pools = [this.rings, this.spreads, this.streams, this.ribbons, this.crystals, this.sparks, this.pieces, this.waves];
  private readonly delayed: Delayed[] = [];
  private groundArrival: Promise<void> | null = null;
  private piecesArrival: Promise<void> | null = null;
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
    this.groundArrival ??= this.loadGround().catch((error: unknown) => {
      this.groundArrival = null;
      console.warn('The broken ground is unavailable, spells play without it', error);
    });
    this.piecesArrival ??= this.loadPieces().catch((error: unknown) => {
      this.piecesArrival = null;
      console.warn('The spell pieces are unavailable, spells play without them', error);
    });
    await Promise.all([this.groundArrival, this.piecesArrival]);
  }

  private async loadGround(): Promise<void> {
    const picture = await loadPicture(GROUND);
    Object.assign(picture, { flipY: false, format: THREE.RedFormat, anisotropy: 4 });
    this.rings.paint(picture);
  }

  private async loadPieces(): Promise<void> {
    const { scene } = await new GLTFLoader().loadAsync(PIECES);
    const geometries = new Map<string, THREE.BufferGeometry>();
    scene.traverse((node) => {
      if (node instanceof THREE.Mesh) geometries.set(node.name, node.geometry as THREE.BufferGeometry);
    });
    this.pieces.fill(geometries);
    this.onPieces(geometries);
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
}
