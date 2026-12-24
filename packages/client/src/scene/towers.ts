import type { Hex, ThreatId } from '@ryujin/sim';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { markShared } from './props.ts';
import { hexToWorld } from './units.ts';

export type TowerId = ThreatId | 'den';
export type PartName = `${ThreatId}-${'foot' | 'storey' | 'crown'}` | 'den' | 'fire' | 'torch' | 'banner';
export type Rises = ReadonlyMap<PartName, number>;

export interface Stand {
  hex: Hex;
  tower: TowerId;
  floors: number;
  glow: string | null;
  isWon: boolean;
  hasRule: boolean;
}

export interface Piece {
  part: PartName;
  matrix: THREE.Matrix4;
  glow: string | null;
}

const LAST_OF_FLOOR = [4, 11, 24, 44];
const NARROWING = 0.86;
const SQUEEZE = [1, 1, 0.87, 0.76, 0.7];
const LEAN = 0.16;
const SET_BACK = 0.05;
const BANNER = { x: -0.45, z: 0.29 };
const TORCH = { x: 0.22, z: 0.45 };
const HALF = { tower: 0.5, den: 0.55 };

export function floorsOf(difficulty: number): number {
  return 1 + LAST_OF_FLOOR.filter((last) => difficulty > last).length;
}

const riseOf = (rises: Rises, part: PartName): number => rises.get(part) ?? 0;

interface Level {
  part: PartName;
  at: number;
  width: number;
  height: number;
}

function levelsOf({ tower, floors }: Stand, rises: Rises): { levels: Level[]; top: number } {
  if (tower === 'den') return { levels: [{ part: 'den', at: 0, width: 1, height: 1 }], top: riseOf(rises, 'den') };
  const levels: Level[] = [{ part: `${tower}-foot`, at: 0, width: 1, height: 1 }];
  let at = riseOf(rises, `${tower}-foot`);
  const height = SQUEEZE[floors - 1]!;
  for (let floor = 0; floor < floors - 1; floor++) {
    levels.push({ part: `${tower}-storey`, at, width: NARROWING ** floor, height });
    at += riseOf(rises, `${tower}-storey`) * height;
  }
  const width = NARROWING ** (floors - 1);
  levels.push({ part: `${tower}-crown`, at, width, height: width });
  return { levels, top: at + riseOf(rises, `${tower}-crown`) * width };
}

export const heightOf = (stand: Stand, rises: Rises): number => levelsOf(stand, rises).top;

const footOf = (hex: Hex): THREE.Vector3 => hexToWorld(hex).add(new THREE.Vector3(0, 0, -SET_BACK));

export function topOf(stand: Stand, rises: Rises): THREE.Vector3 {
  const height = heightOf(stand, rises);
  return footOf(stand.hex).add(new THREE.Vector3(0, height, -LEAN * height));
}

export function piecesOf(stand: Stand, rises: Rises): Piece[] {
  const { levels, top } = levelsOf(stand, rises);
  const { glow } = stand;
  const leaning = new THREE.Matrix4().makeTranslation(footOf(stand.hex)).multiply(new THREE.Matrix4().set(1, 0, 0, 0, 0, 1, 0, 0, 0, -LEAN, 1, 0, 0, 0, 0, 1));
  const place = (part: PartName, x: number, y: number, z: number, width = 1, height = 1): Piece => ({
    part,
    glow,
    matrix: leaning.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)).scale(new THREE.Vector3(width, height, width)),
  });
  const pieces = levels.map(({ part, at, width, height }) => place(part, 0, at, 0, width, height));
  if (stand.isWon) pieces.push(place('fire', 0, top, 0), place('banner', BANNER.x, 0, BANNER.z));
  else if (stand.hasRule) pieces.push(place('torch', -TORCH.x, 0, TORCH.z), place('torch', TORCH.x, 0, TORCH.z));
  return pieces;
}

export function towerAt(ray: THREE.Ray, stands: readonly Stand[], rises: Rises): { hex: Hex; distance: number } | null {
  const upright = (point: THREE.Vector3): THREE.Vector3 => point.setZ(point.z + LEAN * point.y);
  const from = upright(ray.origin.clone());
  const along = upright(ray.direction.clone());
  const straight = new THREE.Ray(from, along);
  const box = new THREE.Box3();
  const met = new THREE.Vector3();
  let nearest: { hex: Hex; distance: number } | null = null;
  for (const stand of stands) {
    const half = stand.tower === 'den' ? HALF.den : HALF.tower;
    const foot = footOf(stand.hex);
    box.min.set(foot.x - half, 0, foot.z - half);
    box.max.set(foot.x + half, heightOf(stand, rises), foot.z + half);
    if (!straight.intersectBox(box, met)) continue;
    const distance = met.distanceTo(from);
    if (!nearest || distance < nearest.distance) nearest = { hex: stand.hex, distance };
  }
  return nearest;
}

async function picture(name: string): Promise<THREE.Texture> {
  const image = await new THREE.ImageBitmapLoader().setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).loadAsync(`./towers/${name}.webp`);
  return Object.assign(new THREE.Texture(image), { flipY: false, anisotropy: 4, needsUpdate: true });
}

function solidOf(mesh: THREE.Mesh): THREE.BufferGeometry {
  const stored = mesh.geometry.getAttribute('position');
  const points = new Float32Array(stored.count * 3);
  const point = new THREE.Vector3();
  for (let i = 0; i < stored.count; i++) point.fromBufferAttribute(stored, i).applyMatrix4(mesh.matrixWorld).toArray(points, i * 3);
  return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(points, 3)).setAttribute('uv', mesh.geometry.getAttribute('uv')).setIndex(mesh.geometry.index);
}

export class TowerKit {
  readonly rises: Rises;
  readonly color: THREE.Texture;
  readonly light: THREE.Texture;
  private readonly parts: ReadonlyMap<PartName, THREE.BufferGeometry>;
  private static asked: Promise<TowerKit> | null = null;

  static load(): Promise<TowerKit> {
    return (TowerKit.asked ??= TowerKit.fetch().catch((error: unknown) => {
      TowerKit.asked = null;
      throw error;
    }));
  }

  private static async fetch(): Promise<TowerKit> {
    const [{ scene }, color, light] = await Promise.all([new GLTFLoader().loadAsync('./towers/towers.glb'), picture('towers'), picture('towers-light')]);
    color.colorSpace = THREE.SRGBColorSpace;
    return new TowerKit(scene, color, light);
  }

  constructor(scene: THREE.Object3D, color: THREE.Texture, light: THREE.Texture) {
    this.color = color;
    this.light = light;
    const parts = new Map<PartName, THREE.BufferGeometry>();
    const rises = new Map<PartName, number>();
    scene.updateMatrixWorld(true);
    scene.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const name = node.name as PartName;
      parts.set(name, markShared(solidOf(node)));
      const rise = node.userData['rise'] as number | undefined;
      if (rise) rises.set(name, rise);
    });
    this.parts = parts;
    this.rises = rises;
  }

  raise(stands: readonly Stand[], material: THREE.Material): THREE.InstancedMesh[] {
    const series = new Map<PartName, Piece[]>();
    for (const stand of stands) {
      for (const piece of piecesOf(stand, this.rises)) {
        const pieces = series.get(piece.part);
        if (pieces) pieces.push(piece);
        else series.set(piece.part, [piece]);
      }
    }
    const color = new THREE.Color();
    return [...series].map(([part, pieces]) => {
      const mesh = new THREE.InstancedMesh(this.parts.get(part)!, material, pieces.length);
      pieces.forEach(({ matrix, glow }, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color.set(glow ?? '#000000'));
      });
      return Object.assign(mesh, { name: part, frustumCulled: false });
    });
  }
}
