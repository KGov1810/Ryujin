import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { loadPicture } from './pictures.ts';
import { markShared } from './props.ts';
import { piecesOf } from './stands.ts';
import type { PartName, Piece, Rises, Stand } from './stands.ts';

async function picture(name: string): Promise<THREE.Texture> {
  return Object.assign(await loadPicture(`./towers/${name}.webp`), { flipY: false, anisotropy: 4 });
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
  private static readonly asked = new Map<string, Promise<TowerKit>>();

  static load(name: 'towers' | 'pagoda' = 'towers'): Promise<TowerKit> {
    const known = TowerKit.asked.get(name);
    if (known) return known;
    const asked = TowerKit.fetch(name).catch((error: unknown) => {
      TowerKit.asked.delete(name);
      throw error;
    });
    TowerKit.asked.set(name, asked);
    return asked;
  }

  private static async fetch(name: string): Promise<TowerKit> {
    const [{ scene }, color, light] = await Promise.all([new GLTFLoader().loadAsync(`./towers/${name}.glb`), picture(name), picture(`${name}-light`)]);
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
    return this.draw(stands.flatMap((stand) => piecesOf(stand, this.rises)), material);
  }

  draw(pieces: readonly Piece[], material: THREE.Material): THREE.InstancedMesh[] {
    const series = new Map<PartName, Piece[]>();
    for (const piece of pieces) {
      const same = series.get(piece.part);
      if (same) same.push(piece);
      else series.set(piece.part, [piece]);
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
