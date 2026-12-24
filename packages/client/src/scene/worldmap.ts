import { describeCard, effortOf, hexDistance, hexKey, isReachable, neighbors, SANCTUARY, sameHex, STARTING_TEAM } from '@ryujin/sim';
import type { Card, Effort, Hex, ThreatId } from '@ryujin/sim';
import type { Friend } from '@ryujin/server/protocol';
import * as THREE from 'three';
import { seeded } from '../models/parts.ts';
import type { Biome } from './biomes.ts';
import { buildingOf, choose, discard, sanctuary, scatter } from './decor.ts';
import type { Spot } from './decor.ts';
import { duskGround, duskProps, duskSkirt, duskTowers, LAST } from './dusk.ts';
import type { Veil } from './dusk.ts';
import { distanceToLine, FAR, Marks, noise, smooth } from './ground.ts';
import { HexHighlight } from './highlight.ts';
import { breeze, halosOf } from './materials.ts';
import type { Halo } from './materials.ts';
import { floorsOf, TowerKit } from './towers.ts';
import type { Stand } from './towers.ts';
import { hexToWorld, worldToHex } from './units.ts';

export type Place = 'home' | 'won' | 'open' | 'far' | 'hidden';

const VIEW_RADIUS = 10;
const BADGE_RADIUS = 9;
const TILT = 0.84;
const EDGE = 48;
const HEADER = 110;
const MIN_DISTANCE = 9;
const MAX_DISTANCE = 24;
const SPACING = 1.732;
const KNOWN_REACH = 5.2;
const FLAG = { width: 256, height: 88, pixels: 38 };
const looks: Record<Place, { wild: number; mist: number; trees: number }> = {
  home: { wild: 0, mist: 0, trees: 0 },
  won: { wild: 0, mist: 0, trees: 5 },
  open: { wild: 1, mist: 0, trees: 6 },
  far: { wild: 1, mist: 0.74, trees: 6 },
  hidden: { wild: 1, mist: 1, trees: 0 },
};
const rings: Record<Effort, string> = { easy: '#8fdc7c', fair: '#ffd84a', hard: '#ff9838', brutal: '#ff5140' };
const WON_GLOW = '#ffb648';
const RULE_GLOW = '#a45cff';
const GLOW = { height: 0.06, before: 0.5 };
const FRONT = { depth: 0.18, width: 0.45 };
const PATH_ROOM = 0.2;
const cards = new Map<string, Card>();
const badges = new Map<string, THREE.SpriteMaterial>();
const flags = new Map<string, THREE.SpriteMaterial>();

const glyphs: Record<ThreatId, (pen: CanvasRenderingContext2D) => void> = {
  horde: (pen) => {
    for (const [x, y] of [[0, -10], [-11, 9], [11, 9]] as const) {
      pen.beginPath();
      pen.arc(x, y, 7.5, 0, Math.PI * 2);
      pen.fill();
    }
  },
  stampede: (pen) => {
    pen.lineWidth = 7;
    for (const x of [-11, 5]) {
      pen.beginPath();
      pen.moveTo(x, -13);
      pen.lineTo(x + 10, 0);
      pen.lineTo(x, 13);
      pen.stroke();
    }
  },
  raid: (pen) => {
    pen.beginPath();
    pen.moveTo(0, -15);
    pen.lineTo(20, 12);
    pen.lineTo(0, 4);
    pen.lineTo(-20, 12);
    pen.fill();
  },
  siege: (pen) => {
    pen.beginPath();
    pen.moveTo(-14, -14);
    pen.lineTo(14, -14);
    pen.lineTo(14, 3);
    pen.quadraticCurveTo(12, 14, 0, 19);
    pen.quadraticCurveTo(-12, 14, -14, 3);
    pen.fill();
  },
};

function cardOf(hex: Hex): Card {
  const key = hexKey(hex);
  const card = cards.get(key) ?? describeCard(hex);
  cards.set(key, card);
  return card;
}

const hasRocks = ({ q, r }: Hex): boolean => (q * 5 + r * 3) % 7 === 0;

function disc(pen: CanvasRenderingContext2D, x: number, y: number, radius: number, fill: string, stroke: string, width: number): void {
  pen.beginPath();
  pen.arc(x, y, radius, 0, Math.PI * 2);
  pen.fillStyle = fill;
  pen.fill();
  pen.lineWidth = width;
  pen.strokeStyle = stroke;
  pen.stroke();
}

function antlers(pen: CanvasRenderingContext2D): void {
  pen.lineWidth = 6;
  pen.lineCap = 'round';
  for (const side of [-1, 1]) {
    pen.beginPath();
    pen.moveTo(side * 4, 8);
    pen.quadraticCurveTo(side * 20, 4, side * 19, -17);
    pen.moveTo(side * 14, -1);
    pen.lineTo(side * 6, -13);
    pen.stroke();
  }
  pen.beginPath();
  pen.moveTo(-7, 4);
  pen.lineTo(7, 4);
  pen.lineTo(0, 20);
  pen.fill();
}

function pictureOf(canvas: HTMLCanvasElement, opacity = 1): THREE.SpriteMaterial {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true, opacity });
}

function flagOf({ name, rank }: Friend): THREE.SpriteMaterial {
  const key = `${rank}:${name}`;
  const known = flags.get(key);
  if (known) return known;
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: FLAG.width, height: FLAG.height });
  const pen = canvas.getContext('2d')!;
  pen.beginPath();
  pen.roundRect(4, 4, FLAG.width - 8, 58, 14);
  pen.moveTo(FLAG.width / 2 - 13, 61);
  pen.lineTo(FLAG.width / 2, 84);
  pen.lineTo(FLAG.width / 2 + 13, 61);
  pen.fillStyle = '#1b6f78';
  pen.fill();
  pen.lineWidth = 4;
  pen.strokeStyle = '#8fe6e0';
  pen.stroke();
  pen.fillStyle = '#ffffff';
  pen.font = '600 34px Grenze, serif';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillText(name, FLAG.width / 2, 33, FLAG.width - 34);
  const material = pictureOf(canvas);
  material.sizeAttenuation = false;
  flags.set(key, material);
  return material;
}

function badgeOf({ difficulty, threat, rule, den }: Card, effort: Effort, reachable: boolean): THREE.SpriteMaterial {
  const key = `${difficulty}:${den ? 'den' : threat}:${effort}:${rule !== null}:${reachable}`;
  const known = badges.get(key);
  if (known) return known;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 176;
  const pen = canvas.getContext('2d')!;
  disc(pen, 80, 80, 60, den ? '#8c1f2a' : rule ? '#5a3a86' : '#1e2233', rings[effort], 11);
  pen.fillStyle = '#ffffff';
  pen.font = `600 ${difficulty > 99 ? 52 : 74}px Grenze, serif`;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillText(String(difficulty), 80, 82);
  disc(pen, 136, 134, 33, '#f4f6f8', rings[effort], 7);
  pen.fillStyle = pen.strokeStyle = '#1e2233';
  pen.translate(136, 134);
  (den ? antlers : glyphs[threat])(pen);
  const material = pictureOf(canvas, reachable ? 1 : 0.72);
  badges.set(key, material);
  return material;
}

export class WorldMap {
  readonly object = new THREE.Group();
  readonly camera = new THREE.PerspectiveCamera(36, 1, 0.5, 120);
  private readonly biome: Biome;
  private readonly tiles = new THREE.Group();
  private readonly flags = new THREE.Group();
  private friends: readonly Friend[] = [];
  private readonly cursor = new HexHighlight('#ffd84a', 0.55, 0.96, 0.1);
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
  private won = new Set<string>();
  private center: Hex = SANCTUARY;
  private selected: Hex | null = null;
  private kit: TowerKit | null = null;
  private readonly skirt = duskSkirt();
  private outdated: THREE.Object3D[] = [];
  private isDrawn = false;

  constructor(biome: Biome) {
    this.biome = biome;
    this.object.add(this.skirt, this.tiles, this.cursor.object, this.flags);
    this.object.visible = false;
  }

  get reach(): number {
    return this.distance;
  }

  placeAt(hex: Hex): Place {
    if (sameHex(hex, SANCTUARY)) return 'home';
    if (this.won.has(hexKey(hex))) return 'won';
    if (this.isOpen(hex)) return 'open';
    return neighbors(hex).some((near) => this.isOpen(near)) ? 'far' : 'hidden';
  }

  explore(won: readonly (readonly [number, number])[], rank: number, team: number): void {
    this.rank = rank;
    this.team = team;
    this.won = new Set(won.map(([q, r]) => hexKey({ q, r })));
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
    this.flags.clear();
    const crowd = new Map<string, number>();
    for (const friend of this.friends) {
      const hex = friend.hex!;
      const floor = crowd.get(hexKey(hex)) ?? 0;
      crowd.set(hexKey(hex), floor + 1);
      const flag = new THREE.Sprite(flagOf(friend));
      flag.position.copy(hexToWorld(hex, 0.7));
      flag.center.set(0.5, -0.12 - floor * 0.72);
      flag.renderOrder = 9;
      this.flags.add(flag);
    }
    this.scaleFlags();
  }

  private scaleFlags(): void {
    const height = (2 * Math.tan((this.camera.fov * Math.PI) / 360) * FLAG.pixels) / this.size.height;
    for (const flag of this.flags.children) flag.scale.set((height * FLAG.width) / FLAG.height, height, 1);
  }

  openPlaces(): Hex[] {
    const known = [SANCTUARY, ...[...this.won].map((key) => key.split(',').map(Number)).map(([q, r]) => ({ q: q!, r: r! }))];
    const open = new Map(known.flatMap(neighbors).filter((hex) => this.isOpen(hex)).map((hex) => [hexKey(hex), hex]));
    return [...open.values()];
  }

  select(hex: Hex | null): void {
    this.selected = hex;
    this.cursor.show(hex ? [hex] : []);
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
    this.scaleFlags();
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
    (this.cursor.object.material as THREE.MeshBasicMaterial).opacity = 0.75 + Math.sin(time * 4) * 0.2;
    const center = worldToHex(this.target.x, this.target.z);
    if (hexDistance(center, this.center) > 2) {
      this.center = center;
      this.rebuild();
    }
  }

  private standOf(hex: Hex, kind: Place): Stand | null {
    if (kind === 'home' || kind === 'hidden') return null;
    const { difficulty, threat, rule, den } = cardOf(hex);
    if (kind === 'far' && !den) return { hex, tower: 'siege', floors: 2, glow: null, isWon: false, hasRule: false };
    const isWon = kind === 'won';
    const glow = isWon ? WON_GLOW : rings[effortOf(difficulty, this.rank, this.team)];
    return { hex, tower: den ? 'den' : threat, floors: floorsOf(difficulty), glow, isWon, hasRule: kind === 'open' && rule !== null };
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

  private trails(cells: readonly Hex[]): [number, number][][] {
    return cells.flatMap((hex) => {
      if (this.placeAt(hex) !== 'won') return [];
      const near = neighbors(hex)
        .filter((cell) => sameHex(cell, SANCTUARY) || this.won.has(hexKey(cell)))
        .sort((a, b) => hexDistance(a, SANCTUARY) - hexDistance(b, SANCTUARY))[0];
      if (!near) return [];
      const [from, to] = [hexToWorld(hex), hexToWorld(near)];
      const bend = (noise(hex.q * 3.7, hex.r * 5.3) - 0.5) * 0.5;
      const middle = from.clone().lerp(to, 0.5).add(new THREE.Vector3((to.z - from.z) * bend, 0, (from.x - to.x) * bend));
      return [[[from.x, from.z], [middle.x, middle.z], [to.x, to.z]] as [number, number][]];
    });
  }

  private markLand(trails: readonly [number, number][][]): Marks {
    const middle = hexToWorld(this.center);
    const reach = (VIEW_RADIUS + 1.5) * SPACING;
    type Cell = { place: Place; x: number; z: number };
    const cellsByKey = new Map<string, Cell>();
    const cellOf = (hex: Hex): Cell => {
      const key = hexKey(hex);
      const { x, z } = hexToWorld(hex);
      const cell = cellsByKey.get(key) ?? { place: hexDistance(hex, this.center) > VIEW_RADIUS ? 'hidden' : this.placeAt(hex), x, z };
      cellsByKey.set(key, cell);
      return cell;
    };
    const known = new Map<string, Cell[]>();
    const around = (hex: Hex): Cell[] => {
      const key = hexKey(hex);
      const cell = known.get(key) ?? [hex, ...neighbors(hex)].map(cellOf);
      known.set(key, cell);
      return cell;
    };
    return new Marks({ x: middle.x - reach, z: middle.z - reach, width: reach * 2, depth: reach * 2 }, 3, (x, z) => {
      if (around(worldToHex(x, z)).every(({ place }) => place === 'hidden')) return { path: FAR, shade: 0, wild: 1, mist: 1 };
      const [px, pz] = [x + (noise(x * 1.3, z * 1.3) - 0.5) * 0.8, z + (noise(x * 1.3 + 9, z * 1.3) - 0.5) * 0.8];
      const near = around(worldToHex(px, pz));
      if (near.every(({ place }) => place === 'hidden')) return { path: FAR, shade: 0, wild: 1, mist: 1 };
      let [sum, wild, mist, clearing] = [0, 0, 0, 0];
      for (const { place, x: cx, z: cz } of near) {
        const away = Math.hypot(px - cx, pz - cz);
        const weight = Math.max(0, 1.32 - away) ** 2;
        sum += weight;
        wild += weight * looks[place].wild;
        mist += weight * looks[place].mist;
        if (place === 'open') clearing = Math.max(clearing, smooth(0.95, 0.45, away));
      }
      const path = near.some(({ place }) => place === 'won') ? Math.min(FAR, ...trails.map((line) => distanceToLine(x, z, line))) + 0.45 : FAR;
      return { path, shade: 0, wild: (wild / sum) * (1 - clearing * 0.6), mist: mist / sum };
    });
  }

  private clearOutdated(): void {
    for (const old of this.outdated) discard(old);
    this.outdated = [];
  }

  private rebuild(): void {
    if (this.isDrawn) this.clearOutdated();
    this.outdated.push(...this.tiles.children.filter((child) => !(child instanceof THREE.Sprite)));
    this.tiles.clear();
    this.isDrawn = false;
    const cells: { hex: Hex; kind: Place }[] = [];
    for (let q = -VIEW_RADIUS; q <= VIEW_RADIUS; q++) {
      for (let r = Math.max(-VIEW_RADIUS, -q - VIEW_RADIUS); r <= Math.min(VIEW_RADIUS, -q + VIEW_RADIUS); r++) {
        const hex = { q: this.center.q + q, r: this.center.r + r };
        const kind = this.placeAt(hex);
        if (kind !== 'hidden' || hasRocks(hex)) cells.push({ hex, kind });
      }
    }
    const trails = this.trails(cells.map(({ hex }) => hex));
    const marks = this.markLand(trails);
    const veil: Veil = { marks, past: marks, share: { value: 1 } };
    const { x, z, width, depth } = marks.area;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2), duskGround(this.biome, veil));
    ground.position.set(x + width / 2, 0, z + depth / 2);
    ground.renderOrder = LAST.ground;
    ground.onAfterRender = () => (this.isDrawn = true);
    const stands = cells.flatMap(({ hex, kind }) => this.standOf(hex, kind) ?? []);
    this.skirt.position.setX(x + width / 2).setZ(z + depth / 2);
    this.tiles.add(ground, ...this.plant(cells, trails, veil), this.shine(stands, marks));
    if (this.kit) this.tiles.add(...this.kit.raise(stands, duskTowers(veil, this.kit.color, this.kit.light)));
    for (const { hex, kind } of cells) {
      if ((kind !== 'open' && kind !== 'far') || hexDistance(hex, this.center) > BADGE_RADIUS) continue;
      const card = cardOf(hex);
      if (kind === 'far' && !card.den) continue;
      const badge = new THREE.Sprite(badgeOf(card, effortOf(card.difficulty, this.rank, this.team), kind === 'open'));
      badge.position.copy(hexToWorld(hex, 0.1)).setZ(hexToWorld(hex).z + 0.62);
      badge.scale.setScalar(0.8);
      badge.renderOrder = 8;
      this.tiles.add(badge);
    }
    this.select(this.selected);
  }

  private shine(stands: readonly Stand[], marks: Marks): THREE.InstancedMesh {
    const home = { at: hexToWorld(SANCTUARY, GLOW.height).add(new THREE.Vector3(0, 0, 0.2)), radius: 1.1, color: this.biome.crafts.flame };
    const halos: Halo[] = hexDistance(SANCTUARY, this.center) > VIEW_RADIUS ? [] : [home];
    for (const { hex, glow, hasRule } of stands) {
      const { x, z } = hexToWorld(hex);
      marks.shadow(x, z, 0.85, 0.45);
      if (!glow) continue;
      const at = new THREE.Vector3(x, GLOW.height, z + GLOW.before);
      halos.push({ at, radius: 0.85, color: glow });
      if (hasRule) halos.push({ at, radius: 0.7, color: RULE_GLOW });
    }
    return Object.assign(halosOf(halos), { frustumCulled: false });
  }

  private plant(cells: readonly { hex: Hex; kind: Place }[], trails: readonly [number, number][][], veil: Veil): THREE.Object3D[] {
    const { biome } = this;
    const { marks } = veil;
    const [flowering, evergreen] = biome.plants();
    const groups = new Map<THREE.BufferGeometry, Spot[]>();
    const put = (geometry: THREE.BufferGeometry, spot: Spot, shade: number): void => {
      groups.set(geometry, [...(groups.get(geometry) ?? []), spot]);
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
          put(biome.rocks()[0]!.geometry, { at: at.clone().add(beside), scale: 0.8 + random() * 0.4, turn: random() * 6.28, stretch: 1.9 + random() * 0.7 }, 0);
        }
        continue;
      }
      const { trees } = looks[kind];
      for (let i = 0; i < trees; i++) {
        const angle = ((i + 0.5) / trees) * Math.PI * 2 + (random() - 0.5) * 0.6;
        const radius = 0.72 + random() * 0.14;
        const [x, z] = [Math.sin(angle) * radius, Math.cos(angle) * radius];
        const spot = { at: at.clone().add(new THREE.Vector3(x, 0, z)), scale: 0.36 + random() * 0.14, turn: random() * 6.28 };
        const draw = random();
        if (z > FRONT.depth && Math.abs(x) < FRONT.width) continue;
        if (trails.some((line) => distanceToLine(spot.at.x, spot.at.z, line) < PATH_ROOM)) continue;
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
