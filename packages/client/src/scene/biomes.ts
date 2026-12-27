import type { Battle, BattleEvent, Hex, Level } from '@ryujin/sim';
import type * as THREE from 'three';
import type { Effects } from './effects.ts';
import type { EnemyCrowd } from './enemies.ts';
import { forest } from './forest.ts';
import type { Land } from './ground.ts';
import { marsh } from './marsh.ts';
import { reef } from './reef.ts';
import { storm } from './storm.ts';
import { volcano } from './volcano.ts';

export interface Prop {
  geometry: THREE.BufferGeometry;
  share: number;
}

export interface Crafts {
  stone: string;
  moss: string;
  timber: string;
  lacquer: string;
  roof: string;
  gold: string;
  flame: string;
  magic: string;
}

export interface Dressing {
  geometry: THREE.BufferGeometry;
  x: number;
  z: number;
  scale: number;
  shade: number;
}

export interface Soil {
  name: string;
  color: string;
  relief: number;
  gaps?: number;
  wild(level: Level, land: Land): (x: number, z: number) => number;
  pond: () => THREE.BufferGeometry;
  dress?(level: Level, land: Land): Dressing[];
  stir(level: Level): THREE.Object3D;
}

export interface Setting {
  level: Level;
  effects: Effects;
  crowd: EnemyCrowd;
  rise(hex: Hex): number;
}

export interface Weather {
  readonly object: THREE.Object3D;
  update(battle: Battle, alpha: number, elapsed: number, time: number): void;
  play?(event: BattleEvent, battle: Battle): void;
  clear?(): void;
}

export interface Biome {
  id: Level['biome'];
  ground: [string, string];
  wild: string;
  bloom: string;
  path: string;
  rock: string;
  mist: string;
  sky: string;
  sun: { color: string; intensity: number };
  shade: { sky: string; ground: string; intensity: number };
  crafts: Crafts;
  plants: () => Prop[];
  shrubs: () => Prop[];
  rocks: () => Prop[];
  tufts: () => Prop[];
  particle: { color: string; size: number; fall: number } | null;
  soil?: Soil;
  weather?(setting: Setting): Weather;
}

export const biomes: Record<Level['biome'], Biome> = { forest, marsh, reef, volcano, storm };

export const biomeOf = (level: Level): Biome => biomes[level.biome];
