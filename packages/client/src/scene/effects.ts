import * as THREE from 'three';
import { Crystals } from './crystals.ts';
import type { CrystalElement } from './crystals.ts';
import { isCalm } from './motion.ts';
import { Ribbons } from './ribbons.ts';
import type { RibbonElement } from './ribbons.ts';
import { Rings } from './rings.ts';
import type { RingElement } from './rings.ts';
import { Sparks } from './sparks.ts';

const SKY_HEIGHT = 9;
const LOB_FLIGHT = 0.24;
const LOB_ARC = 0.5;
const WAVE_STEP = 0.045;
const FROST = 1.2;
const FALL = 0.3;
const MANY = 14;
const CALM_SHARE = 0.3;
const RAGE_FLIGHT = 0.16;
const RAGE_HITS = 4;
const golds = ['#fff3b0', '#ffd84a', '#ffb51f'] as const;
const FULL_TURN = Math.PI * 2;

interface Delayed {
  wait: number;
  run: () => void;
}

const spread = (amount: number) => (Math.random() - 0.5) * 2 * amount;
const between = (low: number, high: number) => low + Math.random() * (high - low);
const pick = <T>(list: readonly T[]): T => list[Math.trunc(Math.random() * list.length)]!;
const around = (angle: number, pace: number, rise: number) => new THREE.Vector3(Math.cos(angle) * pace, rise, Math.sin(angle) * pace);

const boulders = ['#b9aea2', '#9c9188', '#c9b79f'] as const;
const ROCK_SECONDS = 1;
const ROCK_WEIGHT = 20;

interface Tint {
  ball: string;
  drops: readonly string[];
  burst: number;
}

const tints = {
  water: { ball: '#58bdea', drops: ['#bff0ff', '#6fd3f2', '#e8fbff', '#3fa9e0'], burst: 0.95 },
  leaf: { ball: '#8fd43f', drops: ['#dcff9a', '#8fd43f', '#4f9c2a', '#f2ffd0'], burst: 1 },
  venom: { ball: '#a844c8', drops: ['#e9a6ff', '#b04fd0', '#6d2a92', '#c9f04a'], burst: 1.3 },
  wind: { ball: '#dff0fb', drops: ['#ffffff', '#dff0fb', '#a9cfe8', '#f4fbff'], burst: 1 },
  coral: { ball: '#ff7a5c', drops: ['#ffe3c2', '#ff8d6b', '#ffffff', '#f2604c'], burst: 1 },
  magma: { ball: '#ff6a24', drops: ['#ffd08a', '#ff8a2a', '#d9320c', '#3a1612'], burst: 1.1 },
  spirit: { ball: '#e6d84a', drops: ['#fff0a0', '#d6e04a', '#a4c43a', '#ffffff'], burst: 0.95 },
  mercury: { ball: '#a8ece0', drops: ['#ffffff', '#dcfff8', '#8fe0d4', '#c8d2dc'], burst: 0.8 },
} as const satisfies Partial<Record<RibbonElement & RingElement, Tint>>;

const rubble = {
  stone: ['#8d8479', '#b8a58c', '#6f6a68', '#7f9a55'],
  iron: ['#ffb066', '#ff7a2a', '#d7dee8', '#ffe0a8'],
  magma: ['#ffd08a', '#ff6a24', '#3a1612', '#5a1a0c'],
} as const satisfies Partial<Record<RingElement, readonly string[]>>;

const flashes = {
  lightning: ['#6fe4ff', '#d8fbff', '#9db4ff'],
  storm: ['#fff3b0', '#ffd93a', '#ffffff'],
} as const satisfies Partial<Record<CrystalElement & RingElement & RibbonElement, readonly string[]>>;

const blades = {
  shadow: ['#ff4a78', '#ffd6e0', '#4a1238'],
  soul: ['#3ff0a0', '#d0ffe6', '#0f8f60'],
} as const satisfies Partial<Record<RibbonElement & RingElement, readonly string[]>>;

export type Liquid = keyof typeof tints;
export type Flash = keyof typeof flashes;
export type Blade = keyof typeof blades;
export type Rubble = keyof typeof rubble;

export class Effects {
  readonly object = new THREE.Group();
  private readonly rings = new Rings();
  private readonly ribbons = new Ribbons();
  private readonly crystals = new Crystals();
  private readonly sparks = new Sparks();
  private readonly pools = [this.rings, this.ribbons, this.crystals, this.sparks];
  private readonly delayed: Delayed[] = [];

  constructor() {
    this.object.add(...this.pools.map((pool) => pool.object));
  }

  set relief(height: number) {
    this.rings.relief = height;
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

  fumes(center: THREE.Vector3, radius: number): void {
    this.several(46, () => {
      const at = center.clone().add(around(between(0, FULL_TURN), radius * Math.sqrt(Math.random()), between(0.1, 0.5)));
      this.sparks.emit({ look: 'smoke', at, velocity: new THREE.Vector3(spread(0.4), between(0.2, 0.9), spread(0.4)), color: pick(['#a844c8', '#6d2a92', '#7f9c2a']), size: between(0.35, 0.7), span: between(0.8, 1.5) });
    });
    this.several(14, () => {
      const at = center.clone().add(around(between(0, FULL_TURN), radius * Math.sqrt(Math.random()), 0.2));
      this.sparks.emit({ look: 'bubble', at, velocity: new THREE.Vector3(0, between(0.8, 1.6), 0), color: '#b04fd0', size: between(0.1, 0.2), span: between(0.5, 1) });
    });
  }

  quake(kind: Rubble, center: THREE.Vector3, radius: number, waves = 1): void {
    this.rings.burst('dust', center, radius, 0.5, center.y);
    for (let i = 0; i < waves; i++) this.later(i * 0.16, () => this.rings.burst(kind, center, radius * (1 - i * 0.18), 0.55, center.y));
    this.several(14 * waves, (share) => {
      const velocity = around(share * FULL_TURN * waves, radius * between(0.7, 1.5), between(2, 4.2));
      this.sparks.emit({ look: 'shard', at: center.clone().setY(center.y + 0.2), velocity, color: pick(rubble[kind]), size: between(0.09, 0.17), span: between(0.45, 0.65), gravity: 9 });
    });
  }

  hurl(center: THREE.Vector3, radius: number, rocks: readonly THREE.Vector3[], strays: number): void {
    const beside = Array.from({ length: strays }, () => center.clone().add(around(between(0, FULL_TURN), radius * between(0.3, 1), 0)));
    for (const to of [...rocks, ...beside]) {
      const from = center.clone().add(around(between(0, FULL_TURN), radius * between(0.1, 0.4), 0.3));
      const velocity = to.clone().sub(from).divideScalar(ROCK_SECONDS);
      velocity.y += (ROCK_WEIGHT * ROCK_SECONDS) / 2;
      this.sparks.emit({ look: 'rock', at: from, velocity, color: pick(boulders), size: between(0.3, 0.42), span: ROCK_SECONDS, gravity: ROCK_WEIGHT });
      this.later(ROCK_SECONDS, () => this.rings.burst('dust', to, 0.8, 0.4, to.y));
    }
  }

  gust(from: THREE.Vector3, to: THREE.Vector3, strong: boolean): void {
    for (const turn of strong ? [0, 2, 4] : [0]) this.ribbons.trail('wind', from, to, strong ? 0.22 : 0.15, turn, 0.3);
    this.ribbons.beam('wind', from.clone().lerp(to, 0.35), to, strong ? 0.4 : 0.22, 0.2);
    this.several(4, () => this.sparks.emit({ look: 'shard', at: to, velocity: new THREE.Vector3(spread(1.8), between(0.4, 1.8), spread(1.8)), color: pick(tints.wind.drops), size: 0.07, span: 0.35, gravity: 2 }));
    if (!strong) return;
    this.later(0.12, () => {
      this.rings.burst('wind', to, 1.4, 0.5, Math.max(0, to.y - 0.45));
      for (let i = 0; i < 4; i++) this.ribbons.orbit('wind', to, { radius: 0.9, height: 1, spin: 5 }, 0.12, (i / 4) * FULL_TURN, 2, 0.55);
    });
  }

  spear(from: THREE.Vector3, to: THREE.Vector3): void {
    this.crystals.link('ice', from.clone().lerp(to, 0.45), to, 0.12, 0.24);
    this.ribbons.beam('ice', from, to, 0.24, 0.22);
    this.several(6, () => this.sparks.emit({ look: 'shard', at: to, velocity: new THREE.Vector3(spread(2.2), between(0.8, 2.6), spread(2.2)), color: pick(['#ffffff', '#d6f2ff', '#9cc4ff']), size: 0.08, span: 0.4, gravity: 6 }));
  }

  freeze(at: THREE.Vector3): void {
    const foot = at.clone().setY(Math.max(0, at.y - 0.4));
    this.rings.burst('ice', foot, 1.05, 0.6, foot.y);
    this.cluster('ice', foot, 7, FROST);
  }

  blizzard(center: THREE.Vector3, radius: number, targets: THREE.Vector3[]): void {
    for (const wait of [0, 0.2]) this.later(wait, () => this.rings.burst('ice', center, radius, 0.9, center.y));
    if (!isCalm()) for (let i = 0; i < 8; i++) this.ribbons.orbit('ice', center, { radius: radius * between(0.4, 0.95), height: between(0.8, 2), spin: 3 }, between(0.1, 0.18), (i / 8) * FULL_TURN, between(1, 1.8), between(0.9, 1.3));
    this.several(90, () => {
      const angle = between(0, FULL_TURN);
      const at = center.clone().add(around(angle, radius * Math.sqrt(Math.random()), between(1.5, 3.4)));
      this.sparks.emit({ look: 'smoke', at, velocity: around(angle + Math.PI / 2, between(1.4, 2.8), between(-2.6, -1.4)), color: pick(['#ffffff', '#d6ecff']), size: between(0.18, 0.36), span: between(0.7, 1.3) });
    });
    for (const target of targets) this.later(between(0.05, 0.25), () => this.cluster('ice', target, 6, FROST));
  }

  moonbeam(from: THREE.Vector3, to: THREE.Vector3): void {
    this.ribbons.beam('moon', from, to, 0.5, 0.3);
    this.ribbons.beam('moon', from, to, 0.18, 0.36);
    this.sparks.emit({ look: 'sun', at: to, color: '#8f80ff', size: 0.6, span: 0.35 });
    this.several(6, () => this.sparks.emit({ look: 'shard', at: to, velocity: new THREE.Vector3(spread(1.6), between(0.8, 2.4), spread(1.6)), color: pick(['#fff1c2', '#c9b8ff', '#8f80ff']), size: 0.08, span: 0.45, gravity: 2 }));
  }

  eclipse(center: THREE.Vector3, places: THREE.Vector3[]): void {
    for (const [wait, radius] of [[0, 3], [0.14, 6], [0.28, 9]] as const) this.later(wait, () => this.rings.burst('moon', center, radius, 0.9, center.y));
    this.sparks.emit({ look: 'sun', at: center.clone().setY(2.4), color: '#7a68ff', size: 2.6, span: 0.9 });
    for (const place of places) {
      this.later(0.2, () => {
        if (!isCalm()) for (let i = 0; i < 3; i++) this.ribbons.orbit('moon', place, { radius: 1.1, height: 1.6, spin: 4 }, 0.12, (i / 3) * FULL_TURN, 2.2, 0.9);
        this.several(8, () => this.sparks.emit({ look: 'shard', at: place.clone().add(around(between(0, FULL_TURN), 0.8, 0.2)), velocity: new THREE.Vector3(0, between(1.4, 2.8), 0), color: pick(['#fff1c2', '#c9b8ff']), size: 0.1, span: between(0.6, 1) }));
      });
    }
  }

  jet(from: THREE.Vector3, to: THREE.Vector3, reach: number, hits: THREE.Vector3[]): void {
    const aim = to.clone().setY(from.y).sub(from).normalize();
    const end = from.clone().addScaledVector(aim, reach).setY(to.y);
    this.ribbons.beam('coral', from, end, 0.55, 0.34);
    for (const turn of [0, Math.PI]) this.ribbons.trail('coral', from, end, 0.24, turn, 0.42);
    this.several(18, (share) => {
      const at = from.clone().lerp(end, share);
      this.sparks.emit({ look: 'drop', at, velocity: new THREE.Vector3(spread(1.2), between(1, 2.6), spread(1.2)), color: pick(tints.coral.drops), size: between(0.07, 0.13), span: 0.45, gravity: 7 });
    });
    for (const hit of hits.slice(0, 6)) this.later(0.1, () => this.fountain('coral', hit));
  }

  tide(road: { at: THREE.Vector3; order: number }[]): void {
    for (const { at: place, order } of road) {
      this.later(order * WAVE_STEP, () => {
        this.rings.burst('coral', place, 1.5, 0.7, place.y);
        if (!isCalm()) for (const turn of [0, Math.PI]) this.ribbons.orbit('coral', place, { radius: 1.05, height: 1.9, spin: 3 }, 0.26, turn + order, 2.2, 0.75);
        this.several(5, () => this.sparks.emit({ look: 'smoke', at: place.clone().add(new THREE.Vector3(spread(0.7), 0.4, spread(0.7))), velocity: new THREE.Vector3(spread(0.6), between(0.8, 1.8), spread(0.6)), color: pick(['#ffffff', '#ffe3c2']), size: between(0.3, 0.55), span: 0.6 }));
        this.several(9, () => this.sparks.emit({ look: 'drop', at: place.clone().add(new THREE.Vector3(spread(0.8), 0.2, spread(0.8))), velocity: new THREE.Vector3(spread(1.2), between(2.6, 5), spread(1.2)), color: pick(tints.coral.drops), size: between(0.13, 0.24), span: 0.65, gravity: 9 }));
      });
    }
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

  erupt(points: THREE.Vector3[]): void {
    for (const point of points) {
      this.later(between(0, 0.12), () => {
        this.rings.burst('magma', point, 1.1, 0.6, Math.max(0, point.y - 0.4));
        this.pillar(point);
        this.several(6, () => this.sparks.emit({ look: 'shard', at: point, velocity: new THREE.Vector3(spread(1.6), between(3, 5.4), spread(1.6)), color: pick(rubble.magma), size: between(0.1, 0.17), span: 0.7, gravity: 9 }));
      });
    }
  }

  slash(blade: Blade, at: THREE.Vector3): void {
    const angle = between(0, FULL_TURN);
    for (const turn of [0, 2.2]) this.ribbons.orbit(blade, at, { radius: 1.05, height: 0.4, spin: 9 }, 0.16, angle + turn, 2.4, 0.26);
    this.several(6, () => this.sparks.emit({ look: 'shard', at, velocity: new THREE.Vector3(spread(3), between(0.6, 2.4), spread(3)), color: pick(blades[blade]), size: 0.1, span: 0.34, gravity: 3 }));
  }

  reap(blade: Blade, center: THREE.Vector3, points: THREE.Vector3[]): void {
    for (const [wait, radius] of [[0, 4], [0.14, 8]] as const) this.later(wait, () => this.rings.burst(blade, center, radius, 0.8, center.y));
    points.forEach((point, i) => this.later(0.1 + Math.min(i * 0.05, 0.6), () => {
      this.rings.burst(blade, point, 1, 0.5, point.y);
      this.slash(blade, point.clone().setY(point.y + 0.5));
    }));
  }

  meteor(at: THREE.Vector3, size: number, wait = 0): void {
    this.later(wait, () => {
      const sky = at.clone().add(new THREE.Vector3(-2.6, 7, -1.4));
      const velocity = at.clone().sub(sky).divideScalar(FALL);
      this.sparks.emit({ look: 'sun', at: sky, velocity, color: '#ffb07a', size: size * 0.75, span: FALL });
      this.ribbons.beam('comet', sky.clone().lerp(at, 0.35), at, size * 0.8, FALL * 1.6);
      this.several(8, (share) => this.sparks.emit({ look: 'flame', at: sky.clone().lerp(at, share * 0.8), velocity: velocity.clone().multiplyScalar(0.4), size: size * between(0.3, 0.6), span: FALL * between(1, 1.7) }));
      this.later(FALL, () => {
        this.rings.burst('comet', at, size * 1.5, 0.55, Math.max(0, at.y - 0.4));
        this.several(Math.round(7 * size), () => this.sparks.emit({ look: 'shard', at, velocity: around(between(0, FULL_TURN), between(1, 3) * size, between(1.6, 3.6)), color: pick(['#ffd0a8', '#ffb07a', '#4a50e0']), size: between(0.08, 0.15), span: 0.5, gravity: 8 }));
      });
    });
  }

  ray(from: THREE.Vector3, to: THREE.Vector3, heat: number): void {
    this.ribbons.beam('sun', from, to, 0.3 + heat * 0.5, 0.3);
    this.ribbons.beam('sun', from, to, 0.12 + heat * 0.12, 0.32);
    this.sparks.emit({ look: 'sun', at: to, color: '#ffd23a', size: 0.4 + heat * 0.5, span: 0.28 });
    this.several(2, () => this.sparks.emit({ look: 'shard', at: to, velocity: new THREE.Vector3(spread(1.8), between(0.8, 2.6), spread(1.8)), color: pick(['#fffbe0', '#ffcf3a']), size: 0.08, span: 0.35, gravity: 3 }));
  }

  dawn(center: THREE.Vector3, points: THREE.Vector3[]): void {
    for (const [wait, radius] of [[0, 4], [0.12, 8], [0.24, 12]] as const) this.later(wait, () => this.rings.burst('sun', center, radius, 0.9, center.y));
    this.sparks.emit({ look: 'sun', at: center.clone().setY(3), color: '#ffcf3a', size: 3, span: 0.9 });
    points.slice(0, MANY).forEach((point, i) => this.later(0.1 + i * 0.025, () => {
      this.ribbons.beam('sun', point.clone().setY(SKY_HEIGHT), point, 0.7, 0.45);
      this.rings.burst('sun', point, 1.1, 0.5, point.y);
    }));
  }

  gloom(from: THREE.Vector3, to: THREE.Vector3): void {
    this.ribbons.beam('void', from, to, 0.46, 0.34);
    for (const turn of [0, Math.PI]) this.ribbons.trail('void', from, to, 0.14, turn, 0.4);
    this.rings.burst('void', to, 0.95, 0.45, Math.max(0, to.y - 0.4));
  }

  drag(center: THREE.Vector3, points: THREE.Vector3[]): void {
    for (const [wait, radius] of [[0, 9], [0.12, 6], [0.24, 3]] as const) this.later(wait, () => this.rings.burst('void', center, radius, 0.8, center.y));
    for (const point of points.slice(0, MANY)) this.ribbons.orbit('void', point, { radius: 0.8, height: 0.8, spin: 6 }, 0.12, between(0, FULL_TURN), 2.2, 0.5);
  }

  implode(points: THREE.Vector3[], place: THREE.Vector3): void {
    for (const point of points.slice(0, MANY)) this.ribbons.trail('void', point, place, 0.2, between(0, FULL_TURN), 0.5);
    this.sparks.emit({ look: 'sun', at: place.clone().setY(place.y + 0.8), color: '#7a2bff', size: 2, span: 0.8 });
    if (!isCalm()) for (let i = 0; i < 6; i++) this.ribbons.orbit('void', place, { radius: between(1, 2.2), height: between(0.6, 1.6), spin: 7 }, 0.18, (i / 6) * FULL_TURN, 2.4, 0.8);
    for (const [wait, radius] of [[0.2, 3.4], [0.34, 2.2]] as const) this.later(wait, () => this.rings.burst('void', place, radius, 0.7, place.y));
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

  private several(count: number, emit: (share: number) => void): void {
    const kept = isCalm() ? Math.ceil(count * CALM_SHARE) : count;
    for (let i = 0; i < kept; i++) emit(i / kept);
  }

  private later(wait: number, run: () => void): void {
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
