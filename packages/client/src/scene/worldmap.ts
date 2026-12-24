import { describeCard, effortOf, hexDistance, hexKey, isReachable, neighbors, SANCTUARY, sameHex, STARTING_TEAM } from '@ryujin/sim';
import type { Card, Hex } from '@ryujin/sim';
import type { Friend } from '@ryujin/server/protocol';
import * as THREE from 'three';
import { seeded } from '../models/parts.ts';
import type { Biome } from './biomes.ts';
import { buildingOf, choose, discard, sanctuary, scatter } from './decor.ts';
import type { Spot } from './decor.ts';
import { choiceRing, duskGround, duskProps, duskSkirt, duskTowers, LAST } from './dusk.ts';
import type { Veil } from './dusk.ts';
import { distanceToLine } from './ground.ts';
import type { Marks } from './ground.ts';
import { Lands } from './lands.ts';
import type { Place } from './lands.ts';
import { breeze, halosOf } from './materials.ts';
import type { Halo } from './materials.ts';
import { FLAG_RATIO, flagHeight, flagOf, plateHeight, plateOf, plateRatio, rings } from './plates.ts';
import { floorsOf, topOf, towerAt, TowerKit } from './towers.ts';
import type { Stand } from './towers.ts';
import { hexToWorld, worldToHex } from './units.ts';
import { gainedSince, Unveil } from './unveil.ts';

const VIEW_RADIUS = 10;
const BREADTH = { perAspect: 11.2, margin: 4.8 };
const PLATE = { radius: 9, before: 0.45, height: 0.05, anchor: 0.7, order: 8, finger: 5 };
const FLAG = { above: 0.15, alone: 0.7, order: 9 };
const TILT = 0.84;
const EDGE = 48;
const HEADER = 110;
const MIN_DISTANCE = 9;
const MAX_DISTANCE = 24;
const KNOWN_REACH = 5.2;
const treesAt: Record<Place, number> = { home: 0, won: 5, open: 6, far: 6, hidden: 0 };
const WON_GLOW = '#ffb648';
const RULE_GLOW = '#a45cff';
const RING_HEIGHT = 0.08;
const GLOW = { height: 0.06, before: 0.5 };
const FRONT = { depth: 0.18, width: 0.45 };
const PATH_ROOM = 0.2;
const FAR_JUMP = 4;
const ROCK_TINT = new THREE.Color('#5d6377');
const cards = new Map<string, Card>();

function cardOf(hex: Hex): Card {
  const key = hexKey(hex);
  const card = cards.get(key) ?? describeCard(hex);
  cards.set(key, card);
  return card;
}

const isOpenWith = (won: ReadonlySet<string>, hex: Hex): boolean => isReachable(hex, (cell) => won.has(hexKey(cell)));

const survey = (won: ReadonlySet<string>): Lands =>
  new Lands((hex) => {
    if (sameHex(hex, SANCTUARY)) return 'home';
    if (won.has(hexKey(hex))) return 'won';
    if (isOpenWith(won, hex)) return 'open';
    return neighbors(hex).some((near) => isOpenWith(won, near)) ? 'far' : 'hidden';
  });

const hasRocks = ({ q, r }: Hex): boolean => (q * 5 + r * 3) % 7 === 0;

interface Plate {
  hex: Hex;
  sprite: THREE.Sprite;
  ratio: number;
  isNew: boolean;
}

interface Glows {
  mesh: THREE.InstancedMesh;
  fresh: readonly { at: number; color: THREE.Color }[];
}

interface Flames {
  mesh: THREE.InstancedMesh;
  lit: readonly { at: number; full: THREE.Matrix4 }[];
}

export class WorldMap {
  readonly object = new THREE.Group();
  readonly camera = new THREE.PerspectiveCamera(36, 1, 0.5, 120);
  private readonly biome: Biome;
  private readonly tiles = new THREE.Group();
  private readonly flags = new THREE.Group();
  private friends: readonly Friend[] = [];
  private readonly choice = choiceRing();
  private plates: readonly Plate[] = [];
  private stands: readonly Stand[] = [];
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly raycaster = new THREE.Raycaster();
  private readonly target = new THREE.Vector3();
  private readonly wanted = new THREE.Vector3();
  private readonly size = { width: 1, height: 1 };
  private distance = 19;
  private rank = 1;
  private team = STARTING_TEAM;
  private lift = 0;
  private wantedLift = 0;
  private margin = 0;
  private won: ReadonlySet<string> | null = null;
  private lands = survey(new Set());
  private past: Lands | null = null;
  private gained: ReadonlySet<string> = new Set();
  private flames: Flames | null = null;
  private glows: Glows | null = null;
  private readonly unveil = new Unveil();
  private center: Hex = SANCTUARY;
  private selected: Hex | null = null;
  private kit: TowerKit | null = null;
  private readonly skirt = duskSkirt();
  private outdated: THREE.Object3D[] = [];
  private isDrawn = false;
  private building: Generator<void> | null = null;
  private breadth = 0;

  constructor(biome: Biome) {
    this.biome = biome;
    this.object.add(this.skirt, this.tiles, this.choice, this.flags);
    this.object.visible = false;
  }

  get reach(): number {
    return this.distance;
  }

  placeAt(hex: Hex): Place {
    return this.lands.placeAt(hex);
  }

  explore(won: readonly (readonly [number, number])[], rank: number, team: number): void {
    this.rank = rank;
    this.team = team;
    const known = new Set(won.map(([q, r]) => hexKey({ q, r })));
    if (!this.won || known.size !== this.won.size || [...known].some((key) => !this.won!.has(key))) {
      const gained = gainedSince(this.won, known);
      this.past = gained.length > 0 ? this.lands : null;
      this.gained = new Set(gained);
      if (this.past) this.unveil.start();
      this.won = known;
      this.lands = survey(known);
    }
    this.rebuild();
    if (!this.kit) void this.raiseTowers();
  }

  private async raiseTowers(): Promise<void> {
    try {
      const kit = await TowerKit.load();
      if (this.kit) return;
      this.kit = kit;
      this.rebuild();
    } catch (error) {
      console.warn('The towers of the map did not load', error);
    }
  }

  welcome(friends: readonly Friend[]): void {
    this.friends = friends.filter(({ hex }) => hex !== null);
    this.raiseFlags();
  }

  private raiseFlags(): void {
    this.flags.clear();
    const crowd = new Map<string, number>();
    for (const friend of this.friends) {
      const hex = friend.hex!;
      const floor = crowd.get(hexKey(hex)) ?? 0;
      crowd.set(hexKey(hex), floor + 1);
      const flag = new THREE.Sprite(flagOf(friend));
      const stand = this.kit && this.standOf(hex, this.placeAt(hex));
      flag.position.copy(stand ? topOf(stand, this.kit!.rises) : hexToWorld(hex, FLAG.alone));
      if (stand) flag.position.y += FLAG.above;
      flag.center.set(0.5, -0.12 - floor * 0.72);
      flag.renderOrder = FLAG.order;
      this.flags.add(flag);
    }
    this.scaleSigns();
  }

  private scaleSigns(): void {
    const pixel = (2 * Math.tan((this.camera.fov * Math.PI) / 360)) / this.size.height;
    const flag = pixel * flagHeight;
    for (const { scale } of this.flags.children) scale.set(flag * FLAG_RATIO, flag, 1);
    const plate = pixel * plateHeight(this.distance, this.size.height);
    for (const { sprite, ratio } of this.plates) sprite.scale.set(plate * ratio, plate, 1);
  }

  openPlaces(): Hex[] {
    const known = [SANCTUARY, ...this.wonPlaces()];
    const open = new Map(known.flatMap(neighbors).filter((hex) => this.placeAt(hex) === 'open').map((hex) => [hexKey(hex), hex]));
    return [...open.values()];
  }

  select(hex: Hex | null): void {
    this.selected = hex;
    this.choice.visible = hex !== null;
    if (hex) this.choice.position.copy(hexToWorld(hex, RING_HEIGHT));
  }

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
    this.scaleSigns();
    if (this.breadth > 0 && this.neededBreadth() > this.breadth) this.rebuild();
  }

  private neededBreadth(): number {
    return this.camera.aspect * BREADTH.perAspect + BREADTH.margin;
  }

  drag(dx: number, dy: number): void {
    const scale = (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.distance) / this.size.height;
    const next = this.wanted.clone().add(new THREE.Vector3(-dx * scale, 0, (-dy * scale) / Math.sin(TILT)));
    if (this.distanceToKnown(next) <= Math.max(KNOWN_REACH, this.distanceToKnown(this.wanted))) this.wanted.copy(next);
    this.target.copy(this.wanted);
  }

  zoomBy(factor: number): void {
    this.distance = THREE.MathUtils.clamp(this.distance / factor, MIN_DISTANCE, MAX_DISTANCE);
    this.scaleSigns();
  }

  hexAt(clientX: number, clientY: number): Hex | null {
    const pointer = new THREE.Vector2((clientX / this.size.width) * 2 - 1, 1 - (clientY / this.size.height) * 2);
    this.raycaster.setFromCamera(pointer, this.camera);
    const { ray } = this.raycaster;
    const signed = this.plateAt(clientX, clientY) ?? (this.kit && towerAt(ray, this.stands, this.kit.rises));
    if (signed) return signed.hex;
    const point = ray.intersectPlane(this.ground, new THREE.Vector3());
    return point && worldToHex(point.x, point.z);
  }

  private plateAt(clientX: number, clientY: number): Plate | null {
    const height = plateHeight(this.distance, this.size.height);
    let nearest: { plate: Plate; depth: number } | null = null;
    for (const plate of this.plates) {
      const at = plate.sprite.position.clone().project(this.camera);
      const x = ((at.x + 1) / 2) * this.size.width;
      const y = ((1 - at.y) / 2) * this.size.height + height * (PLATE.anchor - 0.5);
      if (Math.abs(clientX - x) > (height * plate.ratio) / 2 + PLATE.finger || Math.abs(clientY - y) > height / 2 + PLATE.finger) continue;
      if (!nearest || at.z < nearest.depth) nearest = { plate, depth: at.z };
    }
    return nearest?.plate ?? null;
  }

  screenOf(hex: Hex): { x: number; y: number } {
    const p = hexToWorld(hex).project(this.camera);
    return { x: ((p.x + 1) / 2) * this.size.width, y: ((1 - p.y) / 2) * this.size.height };
  }

  isInView(hex: Hex): boolean {
    const { x, y } = this.screenOf(hex);
    return x > EDGE && x < this.size.width * (1 - this.margin) - EDGE && y > HEADER && y < this.size.height * (1 - this.wantedLift) - EDGE;
  }

  update(elapsed: number, time: number, still = false): void {
    if (!still) breeze.value = time;
    if (this.isDrawn) this.clearOutdated();
    this.target.lerp(this.wanted, Math.min(1, elapsed * 7));
    this.lift += (this.wantedLift - this.lift) * Math.min(1, elapsed * 7);
    const half = Math.tan((this.camera.fov * Math.PI) / 360) * this.distance;
    const focus = this.target.z + (this.lift * half) / Math.sin(TILT);
    const middle = this.target.x + this.margin * half * this.camera.aspect;
    this.camera.position.set(middle, Math.sin(TILT) * this.distance, focus + Math.cos(TILT) * this.distance);
    this.camera.lookAt(middle, 0, focus);
    this.camera.updateMatrixWorld();
    (this.choice.material as THREE.MeshBasicMaterial).opacity = still ? 1 : 0.85 + Math.sin(time * 4) * 0.15;
    if (this.past) this.drawBack(elapsed, still);
    if (this.building) {
      if (this.building.next().done) this.building = null;
      return;
    }
    const center = worldToHex(this.target.x, this.target.z);
    const away = hexDistance(center, this.center);
    if (away <= 2) return;
    this.center = center;
    if (away > FAR_JUMP) this.rebuild();
    else this.building = this.build();
  }

  private drawBack(elapsed: number, still: boolean): void {
    this.unveil.update(elapsed, still);
    this.showGains();
    if (!this.unveil.isOver) return;
    this.past = null;
    this.gained = new Set();
    this.building = this.build();
  }

  private showGains(): void {
    const { fire, share } = this.unveil;
    for (const { sprite, isNew } of this.plates) sprite.visible = !isNew || share.value > 0.5;
    for (const { at, color } of this.glows?.fresh ?? []) this.glows!.mesh.setColorAt(at, color.clone().multiplyScalar(share.value ** 2));
    if (this.glows?.mesh.instanceColor) this.glows.mesh.instanceColor.needsUpdate = this.glows.fresh.length > 0;
    if (!this.flames) return;
    const { mesh, lit } = this.flames;
    const size = Math.max(fire, 0.001);
    for (const { at, full } of lit) mesh.setMatrixAt(at, full.clone().scale(new THREE.Vector3(size, size, size)));
    mesh.instanceMatrix.needsUpdate = true;
  }

  private flamesOf(tiles: readonly THREE.Object3D[], stands: readonly Stand[]): Flames | null {
    const mesh = tiles.find(({ name }) => name === 'fire') as THREE.InstancedMesh | undefined;
    if (!mesh || this.gained.size === 0) return null;
    const lit = stands.filter(({ isWon }) => isWon).flatMap(({ hex }, at) => {
      if (!this.gained.has(hexKey(hex))) return [];
      const full = new THREE.Matrix4();
      mesh.getMatrixAt(at, full);
      return [{ at, full }];
    });
    return { mesh, lit };
  }

  private standOf(hex: Hex, kind: Place): Stand | null {
    if (kind === 'home' || kind === 'hidden') return null;
    const { difficulty, threat, rule, den } = cardOf(hex);
    if (kind === 'far' && !den) return { hex, tower: 'siege', floors: 2, glow: null, isWon: false, hasRule: false };
    const isWon = kind === 'won';
    const glow = isWon ? WON_GLOW : rings[effortOf(difficulty, this.rank, this.team)];
    return { hex, tower: den ? 'den' : threat, floors: floorsOf(difficulty), glow, isWon, hasRule: kind === 'open' && rule !== null };
  }

  private distanceToKnown(point: THREE.Vector3): number {
    let nearest = point.distanceTo(hexToWorld(SANCTUARY));
    for (const hex of this.wonPlaces()) nearest = Math.min(nearest, point.distanceTo(hexToWorld(hex)));
    return nearest;
  }

  private wonPlaces(): Hex[] {
    return [...(this.won ?? [])].map((key) => {
      const [q, r] = key.split(',').map(Number);
      return { q: q!, r: r! };
    });
  }

  private clearOutdated(): void {
    for (const old of this.outdated) discard(old);
    this.outdated = [];
  }

  private rebuild(): void {
    this.building = null;
    for (const _ of this.build()) continue;
  }

  private replaceTiles(tiles: readonly THREE.Object3D[]): void {
    if (this.isDrawn) this.clearOutdated();
    this.outdated.push(...this.tiles.children.filter((child) => !(child instanceof THREE.Sprite)));
    this.tiles.clear();
    this.tiles.add(...tiles);
    this.isDrawn = false;
  }

  private *build(): Generator<void> {
    this.breadth = this.neededBreadth();
    const middle = hexToWorld(this.center).x;
    const cells: { hex: Hex; kind: Place }[] = [];
    for (let q = -VIEW_RADIUS; q <= VIEW_RADIUS; q++) {
      for (let r = Math.max(-VIEW_RADIUS, -q - VIEW_RADIUS); r <= Math.min(VIEW_RADIUS, -q + VIEW_RADIUS); r++) {
        const hex = { q: this.center.q + q, r: this.center.r + r };
        if (Math.abs(hexToWorld(hex).x - middle) > this.breadth) continue;
        const kind = this.placeAt(hex);
        if (kind !== 'hidden' || hasRocks(hex)) cells.push({ hex, kind });
      }
    }
    const marks = this.lands.marksAround(this.center, VIEW_RADIUS);
    yield;
    const { past } = this;
    const veil: Veil = past ? { marks, past: past.marksAround(this.center, VIEW_RADIUS), share: this.unveil.share } : { marks, past: marks, share: { value: 1 } };
    const { x, z, width, depth } = marks.area;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2), duskGround(this.biome, veil));
    ground.position.set(x + width / 2, 0, z + depth / 2);
    ground.renderOrder = LAST.ground;
    ground.onAfterRender = () => (this.isDrawn = true);
    const stands = cells.flatMap(({ hex, kind }) => this.standOf(hex, kind) ?? []);
    const tiles: THREE.Object3D[] = [ground, ...this.plant(cells, veil)];
    const glows = this.shine(stands, marks, (hex) => past !== null && past.placeAt(hex) !== 'open');
    tiles.push(glows.mesh);
    yield;
    if (this.kit) tiles.push(...this.kit.raise(stands, duskTowers(veil, this.kit.color, this.kit.light)));
    const plates: Plate[] = [];
    for (const { hex, kind } of cells) {
      if ((kind !== 'open' && kind !== 'far') || hexDistance(hex, this.center) > PLATE.radius) continue;
      const card = cardOf(hex);
      if (kind === 'far' && !card.den) continue;
      const sprite = new THREE.Sprite(plateOf(card, effortOf(card.difficulty, this.rank, this.team), kind === 'open'));
      sprite.name = `plate ${hexKey(hex)}`;
      sprite.position.copy(hexToWorld(hex, PLATE.height)).z += PLATE.before;
      sprite.center.set(0.5, PLATE.anchor);
      sprite.renderOrder = PLATE.order;
      plates.push({ hex, sprite, ratio: plateRatio(card), isNew: past !== null && past.placeAt(hex) !== kind });
    }
    this.skirt.position.setX(x + width / 2).setZ(z + depth / 2);
    this.replaceTiles([...tiles, ...plates.map(({ sprite }) => sprite)]);
    this.stands = stands;
    this.plates = plates;
    this.flames = this.flamesOf(tiles, stands);
    this.glows = glows;
    this.showGains();
    this.raiseFlags();
    this.select(this.selected);
  }

  private shine(stands: readonly Stand[], marks: Marks, isFresh: (hex: Hex) => boolean): Glows {
    const home = { at: hexToWorld(SANCTUARY, GLOW.height).add(new THREE.Vector3(0, 0, 0.2)), radius: 1.1, color: this.biome.crafts.flame };
    const halos: Halo[] = hexDistance(SANCTUARY, this.center) > VIEW_RADIUS ? [] : [home];
    const fresh: Glows['fresh'][number][] = [];
    const add = (halo: Halo, isNew: boolean): void => {
      if (isNew) fresh.push({ at: halos.length, color: new THREE.Color(halo.color) });
      halos.push(halo);
    };
    for (const { hex, glow, isWon, hasRule } of stands) {
      const { x, z } = hexToWorld(hex);
      marks.shadow(x, z, 0.85, 0.45);
      if (!glow) continue;
      const at = new THREE.Vector3(x, GLOW.height, z + GLOW.before);
      const isNew = !isWon && isFresh(hex);
      add({ at, radius: 0.85, color: glow }, isNew);
      if (hasRule) add({ at, radius: 0.7, color: RULE_GLOW }, isNew);
    }
    return { mesh: Object.assign(halosOf(halos), { frustumCulled: false }), fresh };
  }

  private plant(cells: readonly { hex: Hex; kind: Place }[], veil: Veil): THREE.Object3D[] {
    const { biome } = this;
    const { marks } = veil;
    const [flowering, evergreen] = biome.plants();
    const groups = new Map<THREE.BufferGeometry, Spot[]>();
    const put = (geometry: THREE.BufferGeometry, spot: Spot, shade: number): void => {
      const spots = groups.get(geometry);
      if (spots) spots.push(spot);
      else groups.set(geometry, [spot]);
      marks.shadow(spot.at.x - 0.06, spot.at.z, spot.scale * 0.95, shade);
    };
    const objects: THREE.Object3D[] = [];
    for (const { hex, kind } of cells) {
      const at = hexToWorld(hex);
      if (kind === 'home') {
        put(buildingOf(sanctuary, biome), { at: at.clone().add(new THREE.Vector3(0, 0.1, -0.15)), scale: 0.58, turn: 0 }, 0.4);
        continue;
      }
      const random = seeded(Math.abs(hex.q * 7919 + hex.r * 104729) + 5);
      if (kind === 'hidden') {
        for (let i = 0; i < 3; i++) {
          const beside = new THREE.Vector3((random() - 0.5) * 1.2, 0, (random() - 0.5) * 0.8);
          put(biome.rocks()[0]!.geometry, { at: at.clone().add(beside), scale: 0.8 + random() * 0.4, turn: random() * 6.28, stretch: 1.3 + random() * 0.5, tint: ROCK_TINT }, 0);
        }
        continue;
      }
      const trees = treesAt[kind];
      for (let i = 0; i < trees; i++) {
        const angle = ((i + 0.5) / trees) * Math.PI * 2 + (random() - 0.5) * 0.6;
        const radius = 0.72 + random() * 0.14;
        const [x, z] = [Math.sin(angle) * radius, Math.cos(angle) * radius];
        const spot = { at: at.clone().add(new THREE.Vector3(x, 0, z)), scale: 0.36 + random() * 0.14, turn: random() * 6.28 };
        const draw = random();
        if (z > FRONT.depth && Math.abs(x) < FRONT.width) continue;
        if (this.lands.trailsBy(hex).some((line) => distanceToLine(spot.at.x, spot.at.z, line) < PATH_ROOM)) continue;
        if (kind === 'won') put((draw < 0.62 ? flowering! : draw < 0.8 ? choose(biome.shrubs(), random()) : choose(biome.rocks(), random())).geometry, spot, 0.45);
        else put((draw < 0.72 ? evergreen! : choose(biome.plants().slice(1), random())).geometry, spot, 0.45);
      }
    }
    const materials = duskProps(veil);
    for (const [geometry, spots] of groups) objects.push(scatter(geometry, materials, spots));
    for (const object of objects) object.traverse((node) => Object.assign(node, { frustumCulled: false, receiveShadow: false }));
    return objects;
  }
}
