import type * as THREE from 'three';
import type { Effects } from '../effects.ts';

export type Road = { at: THREE.Vector3; order: number }[];

/** Where an enemy will be after some seconds, if he keeps walking. */
export type Walk = (seconds: number) => THREE.Vector3;

export interface Shot {
  from: THREE.Vector3;
  center: THREE.Vector3;
  radius: number;
  points: readonly [THREE.Vector3, ...THREE.Vector3[]];
  /** One for each of the points. */
  walks: readonly Walk[];
  special: boolean;
  heat: number;
  road: Road;
}

export interface Cast {
  center: THREE.Vector3;
  radius: number;
  points: THREE.Vector3[];
  /** One for each of the points. */
  walks: readonly Walk[];
  rocks: THREE.Vector3[];
  strays: number;
  fall: number;
  place: THREE.Vector3;
  dragons: THREE.Vector3[];
  road: Road;
}

export interface Spell {
  attack(effects: Effects, shot: Shot): void;
  power(effects: Effects, cast: Cast): void;
}
