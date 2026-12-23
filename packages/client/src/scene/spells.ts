import type { DragonId } from '@ryujin/sim';
import type * as THREE from 'three';
import type { Effects } from './effects.ts';

export interface Shot {
  from: THREE.Vector3;
  center: THREE.Vector3;
  radius: number;
  points: readonly [THREE.Vector3, ...THREE.Vector3[]];
  special: boolean;
  heat: number;
}

export interface Cast {
  center: THREE.Vector3;
  radius: number;
  points: THREE.Vector3[];
  rocks: THREE.Vector3[];
  strays: number;
  place: THREE.Vector3;
  dragons: THREE.Vector3[];
  road: { at: THREE.Vector3; order: number }[];
}

export const attacks: Readonly<Record<DragonId, (effects: Effects, shot: Shot) => void>> = {
  okibi: (effects, { from, points }) => effects.breathe(from, points[0]),
  shizuku: (effects, { from, points }) => effects.lob('water', from, points[0]),
  hibana: (effects, { from, points }) => effects.strike('lightning', [from, ...points]),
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
  kazan: (effects, { from, points, special }) => (special ? effects.erupt([...points]) : effects.lob('magma', from, points[0])),
  inazuma: (effects, { from, points }) => effects.strike('storm', [from, ...points]),
  shikkoku: (effects, { points }) => effects.slash('shadow', points[0]),
  kodama: (effects, { from, points }) => effects.lob('spirit', from, points[0]),
  suigin: (effects, { from, points }) => points.forEach((point) => effects.lob('mercury', from, point)),
  ryusei: (effects, { points }) => points.forEach((point, i) => effects.meteor(point, 0.8, i * 0.09)),
  gaikotsu: (effects, { points }) => effects.slash('soul', points[0]),
  nichirin: (effects, { from, points, heat }) => effects.ray(from, points[0], heat),
  kurayami: (effects, { from, center, points, special }) => (special ? effects.drag(center, [...points]) : effects.gloom(from, points[0])),
};

export const powers: Readonly<Record<DragonId, (effects: Effects, cast: Cast) => void>> = {
  okibi: (effects, { center, radius, points }) => effects.blaze(center, radius, points),
  shizuku: (effects, { center, radius, points }) => effects.surge('water', center, radius, points),
  hibana: (effects, { points }) => effects.storm('lightning', points),
  ishigaki: (effects, { center, radius }) => effects.quake('stone', center, radius, 2),
  wakaba: (effects, { center, radius }) => effects.surge('leaf', center, radius, []),
  hayate: (effects, { center, radius, points }) => effects.surge('wind', center, radius, points),
  tsurara: (effects, { center, radius, points }) => effects.blizzard(center, radius, points),
  dokunuma: (effects, { center, radius, points }) => {
    effects.surge('venom', center, radius, points);
    effects.fumes(center, radius);
  },
  kurogane: (effects, { center, radius, rocks, strays }) => {
    effects.quake('iron', center, radius, 3);
    effects.hurl(center, radius, rocks, strays);
  },
  tsukikage: (effects, { center, dragons }) => effects.eclipse(center, dragons),
  sango: (effects, { road }) => effects.tide(road),
  kazan: (effects, { center, radius }) => effects.quake('magma', center, radius, 3),
  inazuma: (effects, { points }) => effects.storm('storm', points),
  shikkoku: (effects, { center, points }) => effects.reap('shadow', center, points),
  kodama: (effects, { center }) => effects.surge('spirit', center, 6, []),
  suigin: (effects, { center }) => effects.surge('mercury', center, 2.6, []),
  ryusei: (effects, { place }) => effects.meteor(place, 2.8),
  gaikotsu: (effects, { center }) => effects.reap('soul', center, []),
  nichirin: (effects, { center, points }) => effects.dawn(center, points),
  kurayami: (effects, { points, place }) => effects.implode(points, place),
};
