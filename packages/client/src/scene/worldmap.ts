import { describeCard, effortOf, hexDistance, hexKey, neighbors, SANCTUARY, sameHex, STARTING_TEAM } from '@ryujin/sim';
import type { Card, Effort, Hex, ThreatId } from '@ryujin/sim';
import type { Friend } from '@ryujin/server/protocol';
import * as THREE from 'three';
import { seeded } from '../models/parts.ts';
import type { Biome } from './biomes.ts';
import { banner, buildingOf, choose, discard, hunterGate, sanctuary, scatter } from './decor.ts';
import type { Spot } from './decor.ts';
import { distanceToLine, FAR, Marks, noise, smooth } from './ground.ts';
import { HexHighlight } from './highlight.ts';
import { MapSight } from './map-sight.ts';
import type { Place } from './map-sight.ts';
import { breeze, groundMaterial, halosOf, propMaterials } from './materials.ts';
import { createBoard } from './pictures.ts';
import { hexToWorld, worldToHex } from './units.ts';

const VIEW_RADIUS = 10;
const BADGE_RADIUS = 7;
const SPACING = 1.732;
const BADGE = 176;
const FLAG = { width: 256, height: 88, pixels: 38 };
const looks: Record<Place, { wild: number; mist: number; trees: number }> = {
  home: { wild: 0, mist: 0, trees: 0 },
  won: { wild: 0, mist: 0, trees: 3 },
  open: { wild: 1, mist: 0, trees: 6 },
  far: { wild: 1, mist: 0.62, trees: 5 },
  hidden: { wild: 1, mist: 1, trees: 0 },
};
const rings: Record<Effort, string> = { easy: '#8fdc7c', fair: '#ffd84a', hard: '#ff9838', brutal: '#ff5140' };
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
  const canvas = createBoard(FLAG.width, FLAG.height);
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
  const canvas = createBoard(BADGE, BADGE);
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

export class WorldMap extends MapSight {
  readonly object = new THREE.Group();
  private readonly biome: Biome;
  private readonly tiles = new THREE.Group();
  private readonly flags = new THREE.Group();
  private readonly cursor = new HexHighlight('#ffd84a', 0.55, 0.96, 0.1);
  private rank = 1;
  private team = STARTING_TEAM;
  private center: Hex = SANCTUARY;
  private selected: Hex | null = null;

  constructor(biome: Biome) {
    super();
    this.biome = biome;
    this.object.add(this.tiles, this.cursor.object, this.flags);
    this.object.visible = false;
  }

  override explore(won: readonly (readonly [number, number])[], rank: number, team: number): void {
    super.explore(won, rank, team);
    this.rank = rank;
    this.team = team;
    this.rebuild();
  }

  override welcome(friends: readonly Friend[]): void {
    this.flags.clear();
    const crowd = new Map<string, number>();
    for (const friend of friends) {
      const { hex } = friend;
      if (!hex) continue;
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

  override select(hex: Hex | null): void {
    this.selected = hex;
    this.cursor.show(hex ? [hex] : []);
  }

  override resize(width: number, height: number, bottom: number, right = 0): void {
    super.resize(width, height, bottom, right);
    this.scaleFlags();
  }

  update(elapsed: number, time: number, still = false): void {
    if (!still) breeze.value = time;
    this.glide(elapsed);
    (this.cursor.object.material as THREE.MeshBasicMaterial).opacity = 0.75 + Math.sin(time * 4) * 0.2;
    const center = worldToHex(this.target.x, this.target.z);
    if (hexDistance(center, this.center) > 2) {
      this.center = center;
      this.rebuild();
    }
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

  private markLand(cells: readonly Hex[]): Marks {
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
    const trails = this.trails(cells);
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

  private rebuild(): void {
    const old = [...this.tiles.children];
    const cells: { hex: Hex; kind: Place }[] = [];
    for (let q = -VIEW_RADIUS; q <= VIEW_RADIUS; q++) {
      for (let r = Math.max(-VIEW_RADIUS, -q - VIEW_RADIUS); r <= Math.min(VIEW_RADIUS, -q + VIEW_RADIUS); r++) {
        const hex = { q: this.center.q + q, r: this.center.r + r };
        const kind = this.placeAt(hex);
        if (kind !== 'hidden') cells.push({ hex, kind });
      }
    }
    const marks = this.markLand(cells.map(({ hex }) => hex));
    const { x, z, width, depth } = marks.area;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2), groundMaterial(this.biome, marks, 1.9));
    ground.position.set(x + width / 2, 0, z + depth / 2);
    this.tiles.add(ground, ...this.plant(cells, marks));
    for (const { hex, kind } of cells) {
      if ((kind !== 'open' && kind !== 'far') || hexDistance(hex, this.center) > BADGE_RADIUS) continue;
      const card = describeCard(hex);
      if (kind === 'far' && !card.den) continue;
      const badge = new THREE.Sprite(badgeOf(card, effortOf(card.difficulty, this.rank, this.team), kind === 'open'));
      badge.position.copy(hexToWorld(hex, 0.55));
      badge.scale.setScalar(1.12);
      badge.renderOrder = 8;
      this.tiles.add(badge);
    }
    for (const child of old) {
      if (child instanceof THREE.Sprite) child.removeFromParent();
      else discard(child);
    }
    this.select(this.selected);
  }

  private plant(cells: readonly { hex: Hex; kind: Place }[], marks: Marks): THREE.Object3D[] {
    const { biome } = this;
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
        objects.push(halosOf([{ at: at.clone().add(new THREE.Vector3(0, 0.1, 0.2)), radius: 1.1, color: biome.crafts.flame }]));
        continue;
      }
      const random = seeded(Math.abs(hex.q * 7919 + hex.r * 104729) + 5);
      const { trees } = looks[kind];
      for (let i = 0; i < trees; i++) {
        const angle = ((i + 0.5) / trees) * Math.PI * 2 + (random() - 0.5) * 0.6;
        const radius = 0.72 + random() * 0.14;
        const spot = { at: at.clone().add(new THREE.Vector3(Math.sin(angle) * radius, 0, Math.cos(angle) * radius)), scale: 0.36 + random() * 0.14, turn: random() * 6.28 };
        const draw = random();
        if (kind === 'won') put((draw < 0.62 ? flowering! : draw < 0.8 ? choose(biome.shrubs(), random()) : choose(biome.rocks(), random())).geometry, spot, 0.45);
        else put((draw < 0.72 ? evergreen! : choose(biome.plants().slice(1), random())).geometry, spot, 0.45);
      }
      if (kind !== 'won' && describeCard(hex).den) put(buildingOf(hunterGate, biome), { at: at.clone().add(new THREE.Vector3(0, 0, -0.42)), scale: 0.52, turn: 0 }, 0.35);
      if (kind === 'won') put(buildingOf(banner, biome), { at: at.clone().add(new THREE.Vector3(-0.42, 0, -0.3)), scale: 0.8, turn: 0.2 }, 0.3);
    }
    const materials = propMaterials(marks);
    for (const [geometry, spots] of groups) objects.push(scatter(geometry, materials, spots));
    for (const object of objects) object.traverse((node) => Object.assign(node, { frustumCulled: false, receiveShadow: false }));
    return objects;
  }
}
