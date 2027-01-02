import { starterIds } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Walker } from './kinds.ts';
import { isPage, loadPicture } from './pictures.ts';

export type HunterName = Walker | 'commodore';
export type ModelName = DragonId | HunterName;

export interface HunterModel {
  geometry: THREE.BufferGeometry;
  far: THREE.BufferGeometry;
  map: THREE.Texture;
}

export interface Model extends HunterModel {
  mask: THREE.Texture;
}

export const sculptedIds = [
  'okibi', 'shizuku', 'hibana',
  'ishigaki', 'wakaba', 'hayate', 'tsurara', 'dokunuma', 'kurogane', 'tsukikage', 'sango',
  'kazan', 'inazuma', 'shikkoku', 'kodama', 'tatsuko', 'tsubame', 'sabi', 'hotaru', 'suigin', 'ryusei', 'gaikotsu',
  'kitsunebi', 'ibuki', 'kagami', 'enishi',
  'nichirin', 'kurayami',
  'kinoko', 'kiba', 'mamori', 'suzaku',
  'iai', 'taiko', 'mogura', 'kumo',
  'renge', 'goshiki', 'kogane', 'toki',
] as const satisfies readonly DragonId[];

const hunterNames: HunterName[] = ['soldier', 'runner', 'swarm', 'bearer', 'healer', 'colossus'];
const bossNames: readonly HunterName[] = ['huntsman', 'apothecary', 'harpooner', 'smith', 'commodore'];
const sculpted: ReadonlySet<ModelName> = new Set(sculptedIds);
const drawable: ReadonlySet<ModelName> = new Set([...sculptedIds, ...hunterNames, ...bossNames]);
const FAR = 'far';
const firstNames: readonly ModelName[] = [...starterIds, ...hunterNames];

const renewed: Partial<Record<ModelName, string>> = { shizuku: '?v=2', commodore: '?v=2' };

const ready = new Map<ModelName, HunterModel & Partial<Model>>();
const loading = new Set<ModelName>();

async function picture(url: string): Promise<THREE.Texture> {
  const texture = await loadPicture(url);
  texture.flipY = false;
  texture.anisotropy = 4;
  return texture;
}

async function load(name: ModelName): Promise<void> {
  const url = `./models/${name}`;
  const version = renewed[name] ?? '';
  const [gltf, map, mask] = await Promise.all([new GLTFLoader().loadAsync(`${url}.glb${version}`), picture(`${url}.webp${version}`), sculpted.has(name) ? picture(`${url}-mask.webp${version}`) : undefined]);
  map.colorSpace = THREE.SRGBColorSpace;
  let geometry: THREE.BufferGeometry | undefined;
  let far: THREE.BufferGeometry | undefined;
  gltf.scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    if (node.name === FAR) far = node.geometry as THREE.BufferGeometry;
    else geometry ??= node.geometry as THREE.BufferGeometry;
  });
  if (!geometry) throw new Error(`No mesh in ${url}.glb`);
  ready.set(name, { geometry, far: far ?? geometry, map, ...(mask ? { mask } : {}) });
}

function download(name: ModelName): void {
  if (loading.has(name) || !drawable.has(name)) return;
  loading.add(name);
  load(name)
    .catch((error: unknown) => console.warn(`Model ${name} is unavailable, using the built-in shape`, error))
    .finally(() => loading.delete(name));
}

export function modelOf(name: DragonId): Model | null;
export function modelOf(name: HunterName): HunterModel | null;
export function modelOf(name: ModelName): HunterModel | null {
  if (!ready.has(name)) download(name);
  return readyModel(name);
}

export function readyModel(name: DragonId): Model | null;
export function readyModel(name: ModelName): HunterModel | null;
export function readyModel(name: ModelName): HunterModel | null {
  return ready.get(name) ?? null;
}

export function releaseDragonModels(team: readonly DragonId[]): void {
  const kept: ReadonlySet<ModelName> = new Set(team);
  for (const [name, { geometry, far, map, mask }] of ready) {
    if (!sculpted.has(name) || kept.has(name)) continue;
    for (const part of new Set([geometry, far, map, mask])) part?.dispose();
    ready.delete(name);
  }
}

if (!isPage || document.readyState === 'complete') firstNames.forEach(download);
else window.addEventListener('load', () => firstNames.forEach(download), { once: true });
