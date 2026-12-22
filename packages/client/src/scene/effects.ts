import * as THREE from 'three';
import { Crystals } from './crystals.ts';
import { isCalm } from './motion.ts';
import { Ribbons } from './ribbons.ts';
import { Rings } from './rings.ts';
import { Sparks } from './sparks.ts';

const SKY_HEIGHT = 9;
const BUBBLE_FLIGHT = 0.24;
const BUBBLE_ARC = 0.5;
const CALM_SHARE = 0.3;
const FULL_TURN = Math.PI * 2;

interface Delayed {
  wait: number;
  run: () => void;
}

const spread = (amount: number) => (Math.random() - 0.5) * 2 * amount;
const between = (low: number, high: number) => low + Math.random() * (high - low);
const pick = <T>(list: readonly T[]): T => list[Math.trunc(Math.random() * list.length)]!;
const around = (angle: number, pace: number, rise: number) => new THREE.Vector3(Math.cos(angle) * pace, rise, Math.sin(angle) * pace);
const water = ['#bff0ff', '#6fd3f2', '#e8fbff', '#3fa9e0'];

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

  throwBubble(from: THREE.Vector3, to: THREE.Vector3): void {
    const end = to.clone();
    const gravity = (8 * BUBBLE_ARC) / BUBBLE_FLIGHT ** 2;
    const velocity = end.clone().sub(from).divideScalar(BUBBLE_FLIGHT);
    velocity.y += (gravity * BUBBLE_FLIGHT) / 2;
    this.sparks.emit({ look: 'bubble', at: from, velocity, color: '#58bdea', size: 0.3, span: BUBBLE_FLIGHT, gravity });
    for (const turn of [0, Math.PI]) this.ribbons.trail('water', from, end, 0.1, turn, BUBBLE_FLIGHT * 1.5);
    this.later(BUBBLE_FLIGHT, () => {
      this.rings.burst('water', end, 0.95, 0.45, Math.max(0, end.y - 0.45));
      for (let i = 0; i < 3; i++) this.ribbons.orbit('water', end, { radius: 0.7, height: 0.55, spin: 2.4 }, 0.08, (i / 3) * FULL_TURN, 1.7, 0.42);
      this.several(9, () => this.sparks.emit({ look: 'drop', at: end, velocity: around(between(0, FULL_TURN), between(0.6, 2), between(1.2, 3)), color: pick(water), size: between(0.06, 0.11), span: 0.42, gravity: 8 }));
    });
  }

  strike(points: THREE.Vector3[]): void {
    points.slice(1).forEach((end, i) => {
      const start = points[i]!;
      this.lightning(start, end, 0.075 - i * 0.015, 0.2, Math.max(3, Math.round(start.distanceTo(end) * 2)), 0.24);
      this.shatter(end, 6, 0.07);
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

  flood(center: THREE.Vector3, radius: number, targets: THREE.Vector3[]): void {
    for (const [wait, share] of [[0, 1], [0.16, 0.8], [0.32, 0.6]] as const) this.later(wait, () => this.rings.burst('water', center, radius * share, 0.75, center.y));
    if (!isCalm()) for (let i = 0; i < 9; i++) this.ribbons.orbit('water', center, { radius: radius * between(0.5, 0.95), height: between(0.5, 1.2), spin: 2.2 }, between(0.14, 0.24), (i / 9) * FULL_TURN, between(1, 1.6), between(0.7, 0.95));
    this.several(60, (share) => {
      const velocity = around(share * FULL_TURN, radius * between(1.1, 1.6), between(2.2, 4));
      this.sparks.emit({ look: 'drop', at: center.clone().setY(0.25), velocity, color: pick(water), size: between(0.08, 0.16), span: 0.7, gravity: 8 });
    });
    for (const target of targets) this.later(0.18, () => this.fountain(target));
  }

  storm(targets: THREE.Vector3[]): void {
    targets.forEach((target, i) => {
      this.later(Math.min(i * 0.055, 0.9), () => {
        const sky = target.clone().add(new THREE.Vector3(spread(1.2), SKY_HEIGHT, spread(0.6)));
        this.lightning(sky, target, 0.13, 0.5, 8, 0.32);
        this.rings.burst('lightning', target, 1.15, 0.5, target.y);
        for (let c = 0; c < 5; c++) {
          const angle = ((c + Math.random() * 0.6) / 5) * FULL_TURN;
          const foot = target.clone().add(around(angle, 0.3, 0));
          this.crystals.sprout(foot, foot.clone().add(around(angle, between(0.2, 0.4), between(0.4, 0.8))), between(0.07, 0.11), between(0.5, 0.65));
        }
        this.shatter(target, 5, 0.09);
      });
    });
  }

  puff(at: THREE.Vector3, energy: number): void {
    this.several(6, () => this.sparks.emit({ look: 'smoke', at: at.clone().setY(at.y + 0.4), velocity: new THREE.Vector3(spread(1.2), between(0.2, 1.4), spread(1.2)), color: pick(['#efe6d6', '#cfc2b0', '#a99c90']), size: between(0.2, 0.34), span: 0.5 }));
    for (let i = 0; i < energy * 3; i++) this.sparks.emit({ look: 'shard', at: at.clone().setY(at.y + 0.5), velocity: new THREE.Vector3(spread(0.45), between(2.4, 3.4), spread(0.45)), color: '#ffcf3f', size: 0.1, span: 0.7, gravity: 1 });
  }

  land(at: THREE.Vector3): void {
    this.rings.burst('dust', at, 1.5, 0.45, at.y);
    this.several(12, (share) => this.sparks.emit({ look: 'smoke', at: at.clone().setY(at.y + 0.1), velocity: around(share * FULL_TURN, 2.4, 0.5), color: pick(['#efe6d6', '#d9dfc0']), size: 0.26, span: 0.45 }));
  }

  alarm(at: THREE.Vector3): void {
    this.several(16, () => this.sparks.emit({ look: 'shard', at: at.clone().setY(0.8), velocity: new THREE.Vector3(spread(2.4), between(0.4, 2.8), spread(2.4)), color: pick(['#ff4a3a', '#ff9a7a']), size: 0.12, span: 0.5, gravity: 4 }));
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

  private fountain(at: THREE.Vector3): void {
    this.ribbons.orbit('water', at, { radius: 0.6, height: 0.9, spin: 5 }, 0.09, Math.random() * FULL_TURN, 2.6, 0.5);
    this.several(4, () => this.sparks.emit({ look: 'drop', at: at.clone().setY(at.y + 0.2), velocity: new THREE.Vector3(spread(0.9), between(1.8, 3.8), spread(0.9)), color: pick(water), size: between(0.07, 0.12), span: 0.5, gravity: 7 }));
  }

  private shatter(at: THREE.Vector3, count: number, size: number): void {
    this.several(count, () => this.sparks.emit({ look: 'shard', at, velocity: new THREE.Vector3(spread(2.4), between(1, 3), spread(2.4)), color: pick(['#6fe4ff', '#d8fbff', '#9db4ff']), size, span: 0.4, gravity: 6 }));
  }

  private lightning(from: THREE.Vector3, to: THREE.Vector3, width: number, jitter: number, steps: number, span: number): void {
    let previous = from.clone();
    for (let s = 1; s <= steps; s++) {
      const next = from.clone().lerp(to, s / steps);
      if (s < steps) next.add(new THREE.Vector3(spread(jitter), spread(jitter), spread(jitter)));
      const overlap = next.clone().sub(previous).multiplyScalar(0.12);
      this.crystals.link(previous.clone().sub(overlap), next.clone().add(overlap), width, span);
      this.ribbons.beam('lightning', previous, next, width * 4, span);
      previous = next;
    }
  }
}
