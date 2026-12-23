import type { DragonId } from '@ryujin/sim';
import type * as THREE from 'three';
import type { Effects } from './effects.ts';

export interface Shot {
  from: THREE.Vector3;
  center: THREE.Vector3;
  radius: number;
  points: readonly [THREE.Vector3, ...THREE.Vector3[]];
  special: boolean;
}

export interface Cast {
  center: THREE.Vector3;
  radius: number;
  points: THREE.Vector3[];
  dragons: THREE.Vector3[];
  road: { at: THREE.Vector3; order: number }[];
}

export const attacks: Readonly<Record<DragonId, (effects: Effects, shot: Shot) => void>> = {
  okibi: (effects, { from, points }) => effects.breathe(from, points[0]),
  shizuku: (effects, { from, points }) => effects.lob('water', from, points[0]),
  hibana: (effects, { from, points }) => effects.strike([from, ...points]),
  ishigaki: (effects, { center, radius }) => effects.quake('stone', center, radius),
  wakaba: (effects, { from, points }) => effects.lob('leaf', from, points[0]),
  hayate: (effects, { from, points, special }) => effects.gust(from, points[0], special),
  tsurara: (effects, { from, points, special }) => {
    effects.spear(from, points[0]);
    if (special) effects.freeze(points[0]);
  },
  dokunuma: (effects, { from, points }) => effects.lob('venom', from, points[0]),
  kurogane: (effects, { center, radius }) => effects.quake('iron', center, radius),
  tsukikage: (effects, { from, points }) => effects.moonbeam(from, points[0]),
  sango: (effects, { from, points, radius }) => effects.jet(from, points[0], radius, [...points]),
};

export const powers: Readonly<Record<DragonId, (effects: Effects, cast: Cast) => void>> = {
  okibi: (effects, { center, radius, points }) => effects.blaze(center, radius, points),
  shizuku: (effects, { center, radius, points }) => effects.surge('water', center, radius, points),
  hibana: (effects, { points }) => effects.storm(points),
  ishigaki: (effects, { center, radius }) => effects.quake('stone', center, radius, 2),
  wakaba: (effects, { center, radius }) => effects.surge('leaf', center, radius, []),
  hayate: (effects, { center, radius, points }) => effects.surge('wind', center, radius, points),
  tsurara: (effects, { center, radius, points }) => effects.blizzard(center, radius, points),
  dokunuma: (effects, { center, radius, points }) => {
    effects.surge('venom', center, radius, points);
    effects.fumes(center, radius);
  },
  kurogane: (effects, { center, radius }) => effects.quake('iron', center, radius, 3),
  tsukikage: (effects, { center, dragons }) => effects.eclipse(center, dragons),
  sango: (effects, { road }) => effects.tide(road),
};
