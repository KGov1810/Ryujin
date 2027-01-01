import { describeCard, effortOf, hexKey, isReachable, neighbors, SANCTUARY, sameHex, STARTING_TEAM } from '@ryujin/sim';
import type { Card, DailyEvent, EventId, Hex } from '@ryujin/sim';
import type { Friend } from '@ryujin/server/protocol';
import * as THREE from 'three';
import { plateHeight, plateRatio, rings } from './plates.ts';
import { floorsOf, sanctuaryAt, topOf, towerAt } from './stands.ts';
import type { Rises, Stand } from './stands.ts';
import { hexToWorld, worldToHex } from './units.ts';

export type Place = 'home' | 'won' | 'open' | 'far' | 'hidden';

const TILT = 0.84;
const EDGE = 48;
const HEADER = 110;
const DISTANCE = { least: 7, first: 15.5, most: 20 };
const KNOWN_REACH = 5.2;
const PLATE_SPOT = { height: 0.05, before: 0.36 };
const FINGER = 5;
export const PLATE = { radius: 9, anchor: 0.7 };
export const MEDAL = { height: 42, above: 0.1, alone: 0.7 };
const WON_GLOW = '#ffb648';
const cards = new Map<string, Card>();

function cardOf(hex: Hex, event: EventId | null = null): Card {
  const key = `${hexKey(hex)}:${event ?? ''}`;
  const card = cards.get(key) ?? describeCard(hex, event);
  cards.set(key, card);
  return card;
}

export const isMarked = (hex: Hex, place: Place): boolean => place === 'open' || (place === 'far' && cardOf(hex).den);

export const plateSpot = (hex: Hex): THREE.Vector3 => hexToWorld(hex, PLATE_SPOT.height).add(new THREE.Vector3(0, 0, PLATE_SPOT.before));

export class MapSight {
  rises: Rises | null = null;
  readonly camera = new THREE.PerspectiveCamera(36, 1, 0.5, 120);
  protected readonly size = { width: 1, height: 1 };
  protected readonly target = new THREE.Vector3();
  protected won = new Set<string>();
  protected events: readonly DailyEvent[] = [];
  protected rank = 1;
  protected team = STARTING_TEAM;
  protected climbed: readonly number[] = [];
  protected asked: number | null = null;
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly raycaster = new THREE.Raycaster();
  private readonly wanted = new THREE.Vector3();
  private distance = DISTANCE.first;
  private covered = { bottom: 0, right: 0 };

  get reach(): number {
    return this.distance;
  }

  placeAt(hex: Hex): Place {
    if (sameHex(hex, SANCTUARY)) return 'home';
    if (this.won.has(hexKey(hex))) return 'won';
    if (this.isOpen(hex)) return 'open';
    return neighbors(hex).some((near) => this.isOpen(near)) ? 'far' : 'hidden';
  }

  cardAt(hex: Hex): Card {
    return cardOf(hex, this.events.find((daily) => sameHex(daily.hex, hex))?.event);
  }

  explore(won: readonly (readonly [number, number])[], rank: number, team: number, events: readonly DailyEvent[] = [], climbed: readonly number[] = [], asked: number | null = null): void {
    this.climbed = climbed;
    this.asked = asked;
    this.rank = rank;
    this.team = team;
    this.events = events;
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
    const { width, height } = this.size;
    const { bottom, right } = this.covered;
    const half = Math.tan((this.camera.fov * Math.PI) / 360) * this.distance;
    this.wanted.copy(hexToWorld(hex)).add(new THREE.Vector3((right / width) * half * this.camera.aspect, 0, (((bottom - HEADER) / height) * half) / Math.sin(TILT)));
    if (instantly) this.target.copy(this.wanted);
  }

  resize(width: number, height: number, bottom: number, right = 0): void {
    Object.assign(this.size, { width, height });
    this.covered = { bottom, right };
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
    this.distance = THREE.MathUtils.clamp(this.distance / factor, DISTANCE.least, DISTANCE.most);
  }

  hexAt(clientX: number, clientY: number): Hex | null {
    const pointer = new THREE.Vector2((clientX / this.size.width) * 2 - 1, 1 - (clientY / this.size.height) * 2);
    this.raycaster.setFromCamera(pointer, this.camera);
    const { ray } = this.raycaster;
    const around = this.cellsAround();
    const sign = this.medalAt(clientX, clientY) ?? this.plateAt(clientX, clientY, around);
    if (sign) return sign;
    const tower = this.rises && towerAt(ray, around.flatMap((hex) => this.standOf(hex) ?? []), this.rises);
    const [front] = [tower, sanctuaryAt(ray)].filter((touched) => touched !== null).sort((one, other) => one.distance - other.distance);
    if (front) return front.hex;
    const point = ray.intersectPlane(this.ground, new THREE.Vector3());
    return point && worldToHex(point.x, point.z);
  }

  protected standOf(hex: Hex, place = this.placeAt(hex)): Stand | null {
    if (place === 'home' || place === 'hidden') return null;
    const { difficulty, threat, rule, den } = this.cardAt(hex);
    if (place === 'far' && !den) return { hex, tower: 'siege', floors: 2, glow: null, isWon: false, hasRule: false };
    const isWon = place === 'won';
    const glow = isWon ? WON_GLOW : rings[effortOf(difficulty, this.rank, this.team)];
    return { hex, tower: den ? 'den' : threat, floors: floorsOf(difficulty), glow, isWon, hasRule: place === 'open' && rule !== null };
  }

  private cellsAround(): Hex[] {
    const { q, r } = worldToHex(this.target.x, this.target.z);
    const cells: Hex[] = [];
    for (let x = -PLATE.radius; x <= PLATE.radius; x++) for (let y = -PLATE.radius; y <= PLATE.radius; y++) if (Math.abs(x + y) <= PLATE.radius) cells.push({ q: q + x, r: r + y });
    return cells;
  }

  protected medalSpot(hex: Hex): THREE.Vector3 {
    const stand = this.rises && this.standOf(hex);
    return stand ? topOf(stand, this.rises!).add(new THREE.Vector3(0, MEDAL.above, 0)) : hexToWorld(hex, MEDAL.alone);
  }

  private medalAt(clientX: number, clientY: number): Hex | null {
    const touched = this.events.find(({ hex }) => {
      if (this.placeAt(hex) !== 'open') return false;
      const at = this.medalSpot(hex).project(this.camera);
      const [x, y] = [((at.x + 1) / 2) * this.size.width, ((1 - at.y) / 2) * this.size.height - MEDAL.height / 2];
      return Math.hypot(clientX - x, clientY - y) < MEDAL.height / 2 + FINGER;
    });
    return touched?.hex ?? null;
  }

  private plateAt(clientX: number, clientY: number, around: readonly Hex[]): Hex | null {
    const height = plateHeight(this.distance, this.size.height);
    let nearest: { hex: Hex; depth: number } | null = null;
    for (const hex of around) {
      if (!isMarked(hex, this.placeAt(hex))) continue;
      const at = plateSpot(hex).project(this.camera);
      const x = ((at.x + 1) / 2) * this.size.width;
      const y = ((1 - at.y) / 2) * this.size.height + height * (PLATE.anchor - 0.5);
      if (Math.abs(clientX - x) > (height * plateRatio(this.cardAt(hex))) / 2 + FINGER || Math.abs(clientY - y) > height / 2 + FINGER) continue;
      if (!nearest || at.z < nearest.depth) nearest = { hex, depth: at.z };
    }
    return nearest?.hex ?? null;
  }

  screenOf(hex: Hex): { x: number; y: number } {
    const p = hexToWorld(hex).project(this.camera);
    return { x: ((p.x + 1) / 2) * this.size.width, y: ((1 - p.y) / 2) * this.size.height };
  }

  isInView(hex: Hex): boolean {
    const { x, y } = this.screenOf(hex);
    return x > EDGE && x < this.size.width - this.covered.right - EDGE && y > HEADER && y < this.size.height - this.covered.bottom - EDGE;
  }

  glide(elapsed: number): void {
    this.target.lerp(this.wanted, Math.min(1, elapsed * 7));
    this.camera.position.set(this.target.x, Math.sin(TILT) * this.distance, this.target.z + Math.cos(TILT) * this.distance);
    this.camera.lookAt(this.target);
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
