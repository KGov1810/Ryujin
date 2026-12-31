import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf, sideOf } from './ground.ts';
import type { Road, Spell, Walk } from './spell.ts';

const MIST = ['#d3dac6', '#bcc9b4'];
const DUST = ['#cdb78a', '#d9cba6'];
const GRASS = ['#557a34', '#86933f', '#a89a52'];
const FLIGHT = 0.2;
const WAIST = 0.1;

const LIPS = 1.6;
const GONE = 0.12;
const TO_SHRINE = 0.6;
const TIED = 1;
const FRONT = new THREE.Vector3(0, 0.7, 0.9);
const STRIDE = 1.1;
const MOST = 8;
const POSTS = [-0.66, 0.66];

const curlsBetween = (from: THREE.Vector3, to: THREE.Vector3, most: number): number => THREE.MathUtils.clamp(Math.round(from.distanceTo(to) / STRIDE), 2, most);

function haze(effects: Effects, colors: readonly string[], at: THREE.Vector3, count: number, reach: number, size: number): void {
  effects.several(count, (share) => {
    const angle = share * FULL_TURN + spread(0.4);
    effects.sparks.emit({ look: 'dust', at: at.clone().add(around(angle, reach * 0.4, 0.05)), velocity: around(angle, reach * between(0.8, 1.3), 0.15), color: pick(colors), size: size * between(0.8, 1.2), span: between(0.45, 0.6) });
  });
}

function grass(effects: Effects, at: THREE.Vector3, count: number): void {
  effects.several(count, (share) => {
    const angle = share * FULL_TURN + spread(0.4);
    const velocity = around(angle + FULL_TURN / 5, between(1.4, 2.4), between(1, 2.2));
    effects.sparks.emit({ look: 'petal', at: at.clone().add(around(angle, between(0.4, 0.8), 0.1)), velocity, color: pick(GRASS), size: between(0.07, 0.11), span: between(0.5, 0.65), gravity: 6 });
  });
}

function flow(effects: Effects, from: THREE.Vector3, to: THREE.Vector3, bow: number, seconds: number, sizes: readonly [number, number], count: number): void {
  const side = sideOf(from, to);
  for (let i = 0; i < count; i++) {
    const share = (i + 0.6) / count;
    const hand = i % 2 ? 1 : -1;
    const radius = THREE.MathUtils.lerp(...sizes, share);
    const at = from.clone().lerp(to, share).addScaledVector(side, bow * Math.sin(Math.PI * share) + hand * radius * 0.7);
    effects.later((i / count) * seconds, () => effects.ribbons.curl(at, radius, hand * between(1, 5), radius * 0.4, 0.5));
  }
}

function gust(effects: Effects, from: THREE.Vector3, walk: Walk): void {
  const at = walk(FLIGHT);
  const waist = above(at, -WAIST);
  const hand = at.x < from.x ? 1 : -1;
  flow(effects, from, at, hand * 0.3, FLIGHT, [0.3, 0.45], curlsBetween(from, at, 3));
  effects.later(FLIGHT, () => {
    effects.ribbons.curl(waist, 1, hand * between(1, 5), 0.26, 0.65);
    for (let i = 0; i < 3; i++) {
      const way = (i / 3) * FULL_TURN + 0.5;
      effects.ribbons.curl(waist.clone().add(around(way, 0.95, 0)), 0.36, -hand * (way + 1), 0.13, 0.6);
    }
    haze(effects, DUST, footOf(at), 7, 0.8, 0.4);
    grass(effects, waist, 10);
  });
}

export const shrineOf = (road: Road, center: THREE.Vector3): THREE.Vector3 => road.reduce((last, cell) => (cell.order < last.order ? cell : last), { at: center, order: Infinity }).at.clone();

function carry(effects: Effects, from: THREE.Vector3, shrine: THREE.Vector3, seconds: number, size: number): void {
  const to = shrine.clone().add(FRONT);
  for (let i = 0; i < 3; i++) effects.ribbons.trail('breath', from, to, 0.055, i * 0.9, seconds * 1.6);
  flow(effects, from, to, 0.5, seconds, [size, size * 1.6], curlsBetween(from, to, MOST));
}

export function mendShrine(effects: Effects, from: THREE.Vector3, shrine: THREE.Vector3): void {
  carry(effects, from, shrine, TO_SHRINE, 0.24);
  effects.later(TO_SHRINE, () => parry(effects, shrine));
}

export function parry(effects: Effects, shrine: THREE.Vector3): void {
  for (const hand of [1, -1]) effects.ribbons.curl(shrine.clone().add(new THREE.Vector3(hand * 0.8, 0.4, 1.7)), 0.5, hand * between(1, 3), 0.2, 0.65);
  haze(effects, MIST, shrine.clone().add(new THREE.Vector3(0, 0.1, 1.3)), 6, 0.8, 0.4);
}

export const ibuki: Spell = {
  attack: (effects, { from, walks }) => walks.forEach((walk) => gust(effects, from, walk)),
  power: (effects, { center, road }) => {
    const shrine = shrineOf(road, center);
    const lips = above(center, LIPS);
    for (let i = 0; i < 3; i++) effects.ribbons.curl(lips.clone().add(around((i / 3) * FULL_TURN, 0.8, 0)), 0.34, i + 1, 0.15, 0.4);
    effects.later(GONE, () => carry(effects, lips, shrine, TO_SHRINE - GONE, 0.4));
    effects.later(TO_SHRINE, () => haze(effects, MIST, above(shrine, 0.1), 10, 1.2, 0.5));
    POSTS.forEach((x, i) => effects.later(i ? TIED : TO_SHRINE, () => haze(effects, DUST, shrine.clone().add(new THREE.Vector3(x, 0.1, 0)), 7, 0.7, 0.4)));
  },
};
