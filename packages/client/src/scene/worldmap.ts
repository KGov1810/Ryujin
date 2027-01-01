import { biomeAt, effortOf, hexDistance, hexKey, isReachable, neighbors, SANCTUARY, sameHex } from '@ryujin/sim';
import type { DailyEvent, Hex } from '@ryujin/sim';
import type { Friend } from '@ryujin/server/protocol';
import * as THREE from 'three';
import { seeded } from '../models/parts.ts';
import { biomes } from './biomes.ts';
import type { Biome } from './biomes.ts';
import { buildingOf, choose, discard, sanctuary, scatter } from './decor.ts';
import type { Spot } from './decor.ts';
import { choiceRing, duskGround, duskProps, duskSkirt, duskTowers, LAST } from './dusk.ts';
import type { Veil } from './dusk.ts';
import { distanceToLine } from './ground.ts';
import type { Marks } from './ground.ts';
import { Lands } from './lands.ts';
import { isMarked, MapSight, MEDAL, PLATE, plateSpot } from './map-sight.ts';
import type { Place } from './map-sight.ts';
import { breeze, halosOf } from './materials.ts';
import type { Halo } from './materials.ts';
import { pagodaPieces } from './pagoda.ts';
import { FLAG_RATIO, flagHeight, flagOf, medalOf, plateHeight, plateOf, plateRatio } from './plates.ts';
import { questLantern } from './quest-lantern.ts';
import { SIZE, topOf } from './stands.ts';
import type { Stand } from './stands.ts';
import { TowerKit } from './towers.ts';
import { hexToWorld, worldToHex } from './units.ts';
import { gainedSince, Unveil } from './unveil.ts';

const VIEW_RADIUS = 10;
const BREADTH = { perAspect: 11.2, margin: 4.8 };
const PLATE_ORDER = 8;
const MEDAL_ORDER = 9;
const FLAG = { above: 0.15, alone: 0.7, overMedal: 1.3, order: 10 };
const treesAt: Record<Place, number> = { home: 0, won: 5, open: 6, far: 6, hidden: 0 };
const RULE_GLOW = '#a45cff';
const RING_HEIGHT = 0.08;
const GLOW = { height: 0.06, before: 0.36, plain: 0.62, rule: 0.5 };
const FRONT = { depth: 0.18, width: 0.45 };
const PATH_ROOM = 0.2;
const FAR_JUMP = 4;
const ROCK_TINT = new THREE.Color('#5d6377');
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

export class WorldMap extends MapSight {
  readonly object = new THREE.Group();
  private readonly biome: Biome;
  private readonly tiles = new THREE.Group();
  private readonly flags = new THREE.Group();
  private readonly medals = new THREE.Group();
  private friends: readonly Friend[] = [];
  private readonly choice = choiceRing();
  private plates: readonly Plate[] = [];
  private isExplored = false;
  private lands = survey(new Set());
  private past: Lands | null = null;
  private gained: ReadonlySet<string> = new Set();
  private flames: Flames | null = null;
  private glows: Glows | null = null;
  private readonly unveil = new Unveil();
  private center: Hex = SANCTUARY;
  private selected: Hex | null = null;
  private kit: TowerKit | null = null;
  private pagoda: TowerKit | null = null;
  private readonly skirt = duskSkirt();
  private outdated: THREE.Object3D[] = [];
  private isDrawn = false;
  private building: Generator<void> | null = null;
  private breadth = 0;

  constructor(biome: Biome) {
    super();
    this.biome = biome;
    this.object.add(this.skirt, this.tiles, this.choice, this.medals, this.flags);
    this.object.visible = false;
  }

  override placeAt(hex: Hex): Place {
    return this.lands.placeAt(hex);
  }

  override explore(won: readonly (readonly [number, number])[], rank: number, team: number, events: readonly DailyEvent[] = [], climbed: readonly number[] = [], asked: number | null = null): void {
    const before = this.isExplored ? this.won : null;
    super.explore(won, rank, team, events, climbed, asked);
    this.isExplored = true;
    const known = this.won;
    if (!before || known.size !== before.size || [...known].some((key) => !before.has(key))) {
      const gained = gainedSince(before, known);
      if (gained.length > 0 && !this.past) this.unveil.start();
      this.gained = new Set(gained.length > 0 ? [...this.gained, ...gained] : []);
      this.past = gained.length > 0 ? (this.past ?? this.lands) : null;
      this.lands = survey(known);
    }
    this.rebuild();
    if (!this.kit) void this.raiseTowers();
    if (!this.pagoda) void this.raisePagoda();
  }

  private async raiseTowers(): Promise<void> {
    try {
      const kit = await TowerKit.load();
      if (this.kit) return;
      this.kit = kit;
      this.rises = kit.rises;
      this.rebuild();
    } catch (error) {
      console.warn('The towers of the map did not load', error);
    }
  }

  private async raisePagoda(): Promise<void> {
    try {
      const pagoda = await TowerKit.load('pagoda');
      if (this.pagoda) return;
      this.pagoda = pagoda;
      this.building = this.build();
    } catch (error) {
      console.warn('The pagoda of the map did not load', error);
    }
  }

  override welcome(friends: readonly Friend[]): void {
    this.friends = friends.filter(({ hex }) => hex !== null);
    this.raiseSigns();
  }

  private raiseSigns(): void {
    this.medals.clear();
    this.flags.clear();
    const crowd = new Map<string, number>();
    for (const { hex, event } of this.events) {
      if (this.placeAt(hex) !== 'open') continue;
      const medal = new THREE.Sprite(medalOf(event));
      medal.name = `medal ${hexKey(hex)}`;
      medal.position.copy(this.medalSpot(hex));
      medal.center.set(0.5, 0);
      medal.renderOrder = MEDAL_ORDER;
      this.medals.add(medal);
      crowd.set(hexKey(hex), FLAG.overMedal);
    }
    for (const friend of this.friends) {
      const hex = friend.hex!;
      const floor = crowd.get(hexKey(hex)) ?? 0;
      crowd.set(hexKey(hex), floor + 1);
      const flag = new THREE.Sprite(flagOf(friend));
      const stand = this.rises && this.standOf(hex);
      flag.position.copy(stand ? topOf(stand, this.rises!) : hexToWorld(hex, FLAG.alone));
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
    const medal = pixel * MEDAL.height;
    for (const { scale } of this.medals.children) scale.set(medal, medal, 1);
    for (const { scale } of this.flags.children) scale.set(flag * FLAG_RATIO, flag, 1);
    const plate = pixel * plateHeight(this.reach, this.size.height);
    for (const { sprite, ratio } of this.plates) sprite.scale.set(plate * ratio, plate, 1);
  }

  override select(hex: Hex | null): void {
    this.selected = hex;
    this.choice.visible = hex !== null;
    if (hex) this.choice.position.copy(hexToWorld(hex, RING_HEIGHT));
  }

  override resize(width: number, height: number, bottom: number, right = 0): void {
    super.resize(width, height, bottom, right);
    this.scaleSigns();
    if (this.breadth > 0 && this.neededBreadth() > this.breadth) this.rebuild();
  }

  private neededBreadth(): number {
    return this.camera.aspect * BREADTH.perAspect + BREADTH.margin;
  }

  override zoomBy(factor: number): void {
    super.zoomBy(factor);
    this.scaleSigns();
  }

  update(elapsed: number, time: number, still = false): void {
    if (!still) breeze.value = time;
    if (this.isDrawn) this.clearOutdated();
    this.glide(elapsed);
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
    const blend = this.lands.blendOver(marks);
    const veil: Veil = past ? { marks, past: past.marksAround(this.center, VIEW_RADIUS), blend, share: this.unveil.share } : { marks, past: marks, blend, share: { value: 1 } };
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
    if (this.pagoda && hexDistance(SANCTUARY, this.center) <= VIEW_RADIUS) tiles.push(...this.pagoda.draw(pagodaPieces(this.climbed), duskTowers(veil, this.pagoda.color, this.pagoda.light)));
    const plates: Plate[] = [];
    for (const { hex, kind } of cells) {
      if (!isMarked(hex, kind) || hexDistance(hex, this.center) > PLATE.radius) continue;
      const card = this.cardAt(hex);
      const sprite = new THREE.Sprite(plateOf(card, effortOf(card.difficulty, this.rank, this.team), kind === 'open'));
      sprite.name = `plate ${hexKey(hex)}`;
      sprite.position.copy(plateSpot(hex));
      sprite.center.set(0.5, PLATE.anchor);
      sprite.renderOrder = PLATE_ORDER;
      if (kind === 'open' && this.asked !== null && card.difficulty >= this.asked) sprite.add(questLantern(plateRatio(card)));
      plates.push({ hex, sprite, ratio: plateRatio(card), isNew: past !== null && !isMarked(hex, past.placeAt(hex)) });
    }
    this.skirt.position.setX(x + width / 2).setZ(z + depth / 2);
    this.replaceTiles([...tiles, ...plates.map(({ sprite }) => sprite)]);
    this.plates = plates;
    this.flames = this.flamesOf(tiles, stands);
    this.glows = glows;
    this.showGains();
    this.raiseSigns();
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
      marks.shadow(x, z, 0.6, 0.45);
      if (!glow) continue;
      const at = new THREE.Vector3(x, GLOW.height, z + GLOW.before);
      const isNew = !isWon && isFresh(hex);
      add({ at, radius: GLOW.plain, color: glow }, isNew);
      if (hasRule) add({ at, radius: GLOW.rule, color: RULE_GLOW }, isNew);
    }
    return { mesh: Object.assign(halosOf(halos), { frustumCulled: false }), fresh };
  }

  private plant(cells: readonly { hex: Hex; kind: Place }[], veil: Veil): THREE.Object3D[] {
    const { biome } = this;
    const { marks } = veil;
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
        put(buildingOf(sanctuary, biome), { at: at.clone().add(new THREE.Vector3(0, 0.1, -0.15).multiplyScalar(SIZE.sanctuary)), scale: 0.58 * SIZE.sanctuary, turn: 0 }, 0.4);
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
      const local = biomes[biomeAt(hex)];
      const [tamed, wild] = local.plants();
      for (let i = 0; i < trees; i++) {
        const angle = ((i + 0.5) / trees) * Math.PI * 2 + (random() - 0.5) * 0.6;
        const radius = 0.72 + random() * 0.14;
        const [x, z] = [Math.sin(angle) * radius, Math.cos(angle) * radius];
        const spot = { at: at.clone().add(new THREE.Vector3(x, 0, z)), scale: 0.27 + random() * 0.1, turn: random() * 6.28 };
        const draw = random();
        if (z > FRONT.depth && Math.abs(x) < FRONT.width) continue;
        if (this.lands.trailsBy(hex).some((line) => distanceToLine(spot.at.x, spot.at.z, line) < PATH_ROOM)) continue;
        if (kind === 'won') put((draw < 0.62 ? tamed! : draw < 0.8 ? choose(local.shrubs(), random()) : choose(local.rocks(), random())).geometry, spot, 0.45);
        else put((draw < 0.72 ? wild! : choose(local.plants().slice(1), random())).geometry, spot, 0.45);
      }
    }
    const materials = duskProps(veil);
    for (const [geometry, spots] of groups) objects.push(scatter(geometry, materials, spots));
    for (const object of objects) object.traverse((node) => Object.assign(node, { frustumCulled: false, receiveShadow: false }));
    return objects;
  }
}
