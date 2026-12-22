import { describeCard, effortOf, hexDistance, hexKey, isReachable, neighbors, SANCTUARY, sameHex } from '@ryujin/sim';
import type { Card, Effort, Hex, ThreatId } from '@ryujin/sim';
import * as THREE from 'three';
import { seeded } from '../models/parts.ts';
import { banner, blossom, cairn, darkPine, discard, lightPine, modelOf, place, sanctuary, scatter } from './decor.ts';
import type { Spot } from './decor.ts';
import { HexHighlight } from './highlight.ts';
import { hexToWorld, worldToHex } from './units.ts';

export type Place = 'home' | 'won' | 'open' | 'far' | 'hidden';

const VIEW_RADIUS = 10;
const BADGE_RADIUS = 7;
const TILT = 1.02;
const EDGE = 48;
const HEADER = 110;
const MIN_DISTANCE = 9;
const MAX_DISTANCE = 24;
const HEIGHTS: Record<Place, number> = { home: 0, won: 0, open: 0.06, far: -0.22, hidden: -1 };
const shades: Record<Exclude<Place, 'hidden'>, string[]> = {
  home: ['#cfc9bd'],
  won: ['#97c768', '#8fbf5f'],
  open: ['#7fae57', '#76a550'],
  far: ['#55745a', '#4e6c54'],
};
const rings: Record<Effort, string> = { easy: '#8fdc7c', fair: '#ffd84a', hard: '#ff9838', brutal: '#ff5140' };
const badges = new Map<string, THREE.SpriteMaterial>();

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

function badgeOf({ difficulty, threat, rule }: Card, effort: Effort): THREE.SpriteMaterial {
  const key = `${difficulty}:${threat}:${effort}:${rule !== null}`;
  const known = badges.get(key);
  if (known) return known;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 176;
  const pen = canvas.getContext('2d')!;
  disc(pen, 80, 80, 60, rule ? '#5a3a86' : '#1e2233', rings[effort], 11);
  pen.fillStyle = '#ffffff';
  pen.font = `600 ${difficulty > 99 ? 52 : 74}px Grenze, serif`;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillText(String(difficulty), 80, 82);
  disc(pen, 136, 134, 33, '#f4f6f8', rings[effort], 7);
  pen.fillStyle = pen.strokeStyle = '#1e2233';
  pen.translate(136, 134);
  glyphs[threat](pen);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true });
  badges.set(key, material);
  return material;
}

export class WorldMap {
  readonly object = new THREE.Group();
  readonly camera = new THREE.PerspectiveCamera(36, 1, 0.5, 120);
  private readonly tiles = new THREE.Group();
  private readonly cursor = new HexHighlight('#ffd84a', 0.55, 0.96, 0.1);
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly raycaster = new THREE.Raycaster();
  private readonly target = new THREE.Vector3();
  private readonly wanted = new THREE.Vector3();
  private readonly size = { width: 1, height: 1 };
  private readonly sea: THREE.Mesh;
  private distance = 19;
  private rank = 1;
  private lift = 0;
  private wantedLift = 0;
  private won = new Set<string>();
  private center: Hex = SANCTUARY;
  private selected: Hex | null = null;

  constructor() {
    this.sea = new THREE.Mesh(new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#bfe0dc' }));
    this.sea.position.y = -0.62;
    this.object.add(this.sea, this.tiles, this.cursor.object);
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

  explore(won: readonly (readonly [number, number])[], rank: number): void {
    this.rank = rank;
    this.won = new Set(won.map(([q, r]) => hexKey({ q, r })));
    this.rebuild();
  }

  openPlaces(): Hex[] {
    const known = [SANCTUARY, ...[...this.won].map((key) => key.split(',').map(Number)).map(([q, r]) => ({ q: q!, r: r! }))];
    const open = new Map(known.flatMap(neighbors).filter((hex) => this.isOpen(hex)).map((hex) => [hexKey(hex), hex]));
    return [...open.values()];
  }

  select(hex: Hex | null): void {
    this.selected = hex;
    this.cursor.show(hex ? [hex] : [], (cell) => Math.max(HEIGHTS[this.placeAt(cell)], 0));
  }

  glideTo(hex: Hex, instantly = false): void {
    this.wanted.copy(hexToWorld(hex));
    if (!instantly) return;
    this.target.copy(this.wanted);
    this.lift = this.wantedLift;
  }

  resize(width: number, height: number, bottom: number): void {
    Object.assign(this.size, { width, height });
    this.wantedLift = bottom / height;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  drag(dx: number, dy: number): void {
    const scale = (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.distance) / this.size.height;
    const next = this.wanted.clone().add(new THREE.Vector3(-dx * scale, 0, (-dy * scale) / Math.sin(TILT)));
    if (this.isNearKnown(worldToHex(next.x, next.z))) this.wanted.copy(next);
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
    return x > EDGE && x < this.size.width - EDGE && y > HEADER && y < this.size.height * (1 - this.wantedLift) - EDGE;
  }

  update(elapsed: number, time: number): void {
    this.target.lerp(this.wanted, Math.min(1, elapsed * 7));
    this.lift += (this.wantedLift - this.lift) * Math.min(1, elapsed * 7);
    const half = Math.tan((this.camera.fov * Math.PI) / 360) * this.distance;
    const focus = this.target.z + (this.lift * half) / Math.sin(TILT);
    this.camera.position.set(this.target.x, Math.sin(TILT) * this.distance, focus + Math.cos(TILT) * this.distance);
    this.camera.lookAt(this.target.x, 0, focus);
    this.camera.updateMatrixWorld();
    this.sea.position.set(this.target.x, -0.62, this.target.z);
    (this.cursor.object.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(time * 4) * 0.15;
    const center = worldToHex(this.target.x, this.target.z);
    if (hexDistance(center, this.center) > 2) {
      this.center = center;
      this.rebuild();
    }
  }

  private isOpen(hex: Hex): boolean {
    return isReachable(hex, (cell) => this.won.has(hexKey(cell)));
  }

  private isNearKnown(hex: Hex): boolean {
    if (hexDistance(hex, SANCTUARY) <= 3) return true;
    for (const key of this.won) {
      const [q, r] = key.split(',').map(Number);
      if (hexDistance(hex, { q: q!, r: r! }) <= 3) return true;
    }
    return false;
  }

  private rebuild(): void {
    for (const child of [...this.tiles.children]) {
      if (child instanceof THREE.Sprite) child.removeFromParent();
      else discard(child);
    }
    const cells: { hex: Hex; kind: Exclude<Place, 'hidden'> }[] = [];
    for (let q = -VIEW_RADIUS; q <= VIEW_RADIUS; q++) {
      for (let r = Math.max(-VIEW_RADIUS, -q - VIEW_RADIUS); r <= Math.min(VIEW_RADIUS, -q + VIEW_RADIUS); r++) {
        const hex = { q: this.center.q + q, r: this.center.r + r };
        const kind = this.placeAt(hex);
        if (kind !== 'hidden') cells.push({ hex, kind });
      }
    }
    this.tiles.add(this.paintTiles(cells), ...this.plant(cells));
    for (const { hex, kind } of cells) {
      if (kind !== 'open' || hexDistance(hex, this.center) > BADGE_RADIUS) continue;
      const card = describeCard(hex);
      const badge = new THREE.Sprite(badgeOf(card, effortOf(card.difficulty, this.rank)));
      badge.position.copy(hexToWorld(hex, 1));
      badge.scale.setScalar(1.12);
      badge.renderOrder = 8;
      this.tiles.add(badge);
    }
    this.select(this.selected);
  }

  private paintTiles(cells: readonly { hex: Hex; kind: Exclude<Place, 'hidden'> }[]): THREE.InstancedMesh {
    const shape = new THREE.CylinderGeometry(0.965, 0.9, 0.5, 6).toNonIndexed();
    const tiles = new THREE.InstancedMesh(shape, new THREE.MeshLambertMaterial({ flatShading: true }), cells.length);
    const matrix = new THREE.Matrix4();
    cells.forEach(({ hex, kind }, i) => {
      tiles.setMatrixAt(i, matrix.makeTranslation(hexToWorld(hex, HEIGHTS[kind] - 0.25)));
      tiles.setColorAt(i, new THREE.Color(shades[kind][Math.abs(hex.q * 7 + hex.r * 3) % shades[kind].length]));
    });
    tiles.frustumCulled = false;
    return tiles;
  }

  private plant(cells: readonly { hex: Hex; kind: Exclude<Place, 'hidden'> }[]): THREE.Object3D[] {
    const groups: Record<'dark' | 'light' | 'pink' | 'stone', Spot[]> = { dark: [], light: [], pink: [], stone: [] };
    const flags: Spot[] = [];
    const objects: THREE.Object3D[] = [];
    for (const { hex, kind } of cells) {
      const at = hexToWorld(hex, HEIGHTS[kind]);
      if (kind === 'home') {
        objects.push(place(modelOf(sanctuary), at));
        continue;
      }
      const random = seeded(Math.abs(hex.q * 7919 + hex.r * 104729) + 5);
      const count = kind === 'won' ? 3 : kind === 'open' ? 4 : 2;
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2 + random() * 1.2;
        const radius = 0.5 + random() * 0.16;
        const spot = { at: at.clone().add(new THREE.Vector3(Math.sin(angle) * radius, 0, Math.cos(angle) * radius)), scale: 0.3 + random() * 0.16, turn: random() * 6.28 };
        const draw = random();
        groups[draw < 0.42 ? 'dark' : draw < 0.76 ? 'light' : draw < 0.9 ? 'pink' : 'stone'].push(spot);
      }
      if (kind === 'won') flags.push({ at, scale: 0.62, turn: 0.35 });
    }
    objects.push(scatter(modelOf(darkPine), groups.dark), scatter(modelOf(lightPine), groups.light), scatter(modelOf(blossom), groups.pink), scatter(modelOf(cairn), groups.stone), scatter(modelOf(banner), flags));
    for (const object of objects) object.traverse((node) => (node.frustumCulled = false));
    return objects;
  }
}
