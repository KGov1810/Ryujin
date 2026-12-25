import { hexKey, isReachable, neighbors, SANCTUARY, sameHex } from '@ryujin/sim';
import type { Hex } from '@ryujin/sim';
import type { Friend } from '@ryujin/server/protocol';
import * as THREE from 'three';
import { hexToWorld, worldToHex } from './units.ts';

export type Place = 'home' | 'won' | 'open' | 'far' | 'hidden';

const TILT = 1.02;
const EDGE = 48;
const HEADER = 110;
const MIN_DISTANCE = 9;
const MAX_DISTANCE = 24;
const KNOWN_REACH = 5.2;

export class MapSight {
  readonly camera = new THREE.PerspectiveCamera(36, 1, 0.5, 120);
  protected readonly size = { width: 1, height: 1 };
  protected readonly target = new THREE.Vector3();
  protected won = new Set<string>();
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly raycaster = new THREE.Raycaster();
  private readonly wanted = new THREE.Vector3();
  private distance = 19;
  private lift = 0;
  private wantedLift = 0;
  private margin = 0;

  get reach(): number {
    return this.distance;
  }

  placeAt(hex: Hex): Place {
    if (sameHex(hex, SANCTUARY)) return 'home';
    if (this.won.has(hexKey(hex))) return 'won';
    if (this.isOpen(hex)) return 'open';
    return neighbors(hex).some((near) => this.isOpen(near)) ? 'far' : 'hidden';
  }

  explore(won: readonly (readonly [number, number])[], _rank: number, _team: number): void {
    this.won = new Set(won.map(([q, r]) => hexKey({ q, r })));
  }

  welcome(_friends: readonly Friend[]): void {}

  openPlaces(): Hex[] {
    const known = [SANCTUARY, ...[...this.won].map((key) => key.split(',').map(Number)).map(([q, r]) => ({ q: q!, r: r! }))];
    const open = new Map(known.flatMap(neighbors).filter((hex) => this.isOpen(hex)).map((hex) => [hexKey(hex), hex]));
    return [...open.values()];
  }

  select(_hex: Hex | null): void {}

  glideTo(hex: Hex, instantly = false): void {
    this.wanted.copy(hexToWorld(hex));
    if (!instantly) return;
    this.target.copy(this.wanted);
    this.lift = this.wantedLift;
  }

  resize(width: number, height: number, bottom: number, right = 0): void {
    Object.assign(this.size, { width, height });
    this.wantedLift = bottom / height;
    this.margin = right / width;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  drag(dx: number, dy: number): void {
    const scale = (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.distance) / this.size.height;
    const next = this.wanted.clone().add(new THREE.Vector3(-dx * scale, 0, (-dy * scale) / Math.sin(TILT)));
    if (this.distanceToKnown(next) <= Math.max(KNOWN_REACH, this.distanceToKnown(this.wanted))) this.wanted.copy(next);
    this.target.copy(this.wanted);
  }

  zoomBy(factor: number): void {
    this.distance = THREE.MathUtils.clamp(this.distance / factor, MIN_DISTANCE, MAX_DISTANCE);
  }

  hexAt(clientX: number, clientY: number): Hex | null {
    const pointer = new THREE.Vector2((clientX / this.size.width) * 2 - 1, 1 - (clientY / this.size.height) * 2);
    this.raycaster.setFromCamera(pointer, this.camera);
    const point = this.raycaster.ray.intersectPlane(this.ground, new THREE.Vector3());
    return point && worldToHex(point.x, point.z);
  }

  screenOf(hex: Hex): { x: number; y: number } {
    const p = hexToWorld(hex).project(this.camera);
    return { x: ((p.x + 1) / 2) * this.size.width, y: ((1 - p.y) / 2) * this.size.height };
  }

  isInView(hex: Hex): boolean {
    const { x, y } = this.screenOf(hex);
    return x > EDGE && x < this.size.width * (1 - this.margin) - EDGE && y > HEADER && y < this.size.height * (1 - this.wantedLift) - EDGE;
  }

  glide(elapsed: number): void {
    this.target.lerp(this.wanted, Math.min(1, elapsed * 7));
    this.lift += (this.wantedLift - this.lift) * Math.min(1, elapsed * 7);
    const half = Math.tan((this.camera.fov * Math.PI) / 360) * this.distance;
    const focus = this.target.z + (this.lift * half) / Math.sin(TILT);
    const middle = this.target.x + this.margin * half * this.camera.aspect;
    this.camera.position.set(middle, Math.sin(TILT) * this.distance, focus + Math.cos(TILT) * this.distance);
    this.camera.lookAt(middle, 0, focus);
    this.camera.updateMatrixWorld();
  }

  private isOpen(hex: Hex): boolean {
    return isReachable(hex, (cell) => this.won.has(hexKey(cell)));
  }

  private distanceToKnown(point: THREE.Vector3): number {
    let nearest = point.distanceTo(hexToWorld(SANCTUARY));
    for (const key of this.won) {
      const [q, r] = key.split(',').map(Number);
      nearest = Math.min(nearest, point.distanceTo(hexToWorld({ q: q!, r: r! })));
    }
    return nearest;
  }
}
