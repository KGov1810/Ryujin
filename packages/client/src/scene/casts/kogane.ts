import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { isCalm } from '../motion.ts';
import type { PieceShape } from '../pieces.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf, lying, MANY } from './ground.ts';
import type { Road, Spell } from './spell.ts';

const GOLD = new THREE.Color(1.15, 1.25, 1.1);
const OLD_GOLD = new THREE.Color(1.2, 1.65, 1.35);
const LEAF = ['#ffe9a0', '#f2c24c', '#c98d22'];

const SWAP = 0.07;
const THICK = 0.06;
const TOPPLE = 0.17;
const ON_EDGE = 1.35;

const THROW = { coins: 8, flight: 0.2, apart: 0.006, size: 0.46, chest: 0.8, drop: 0.2, stay: 0.5, reach: 1.15 };

export const MOST_COINS = 100;
const RAIN = { size: 0.58, leave: 0.04, leaving: 0.56, first: 0.84, shower: 0.62, fall: 0.36, hat: 1.15, drop: 0.24, stay: 0.58, leap: 1.5 };
const SPOT = { reach: 1.35, wider: 0.04, side: 1.15, tries: 8, clear: 0.55, past: 0.4 };

interface Coin {
  shape: PieceShape;
  size: number;
  tint: THREE.Color;
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const coinOf = (i: number, size: number): Coin => (i % 2 === 0 ? { shape: 'koban', size, tint: GOLD } : { shape: 'coin', size: size * 0.76, tint: OLD_GOLD });

function flakes(effects: Effects, at: THREE.Vector3, count: number, pace: number): void {
  effects.several(count, (share) => effects.sparks.emit({ look: 'petal', at, velocity: around(share * FULL_TURN + spread(0.6), pace * between(0.5, 1), between(1, 2.8)), color: pick(LEAF), size: between(0.06, 0.1), span: between(0.24, 0.36), gravity: 9 }));
}

function fly(effects: Effects, { shape, ...look }: Coin, from: THREE.Vector3, at: THREE.Vector3, seconds: number): void {
  if (isCalm()) return;
  const span = seconds + SWAP;
  effects.pieces.show(shape, at, { ...look, span, turn: spread(Math.PI), from, rise: seconds / span, fall: SWAP / span });
}

function settle(effects: Effects, { shape, ...look }: Coin, from: THREE.Vector3, spot: THREE.Vector3, seconds: number, stay: number): void {
  const span = seconds + stay;
  effects.pieces.show(shape, lying(effects, spot, THICK), { ...look, span, turn: spread(Math.PI), from, rise: seconds / span, fall: 0.16 / span, tilt: { from: pick([-ON_EDGE, ON_EDGE]), to: 0, start: seconds / span, end: (seconds + TOPPLE) / span } });
}

function spotsOf(road: Road, feet: readonly THREE.Vector3[], reach: number): THREE.Vector3[] {
  const { side, tries, clear, past } = SPOT;
  const spots: THREE.Vector3[] = [];
  const roomAt = (spot: THREE.Vector3, foot: THREE.Vector3): number => (flat(foot, spot) > reach + past || feet.some((other) => flat(other, spot) < clear) ? 0 : Math.min(reach, ...spots.map((other) => flat(other, spot))));
  for (const foot of feet) {
    const cells = road.filter(({ at }) => flat(at, foot) < reach);
    const near = (): THREE.Vector3 => (cells.length > 0 ? pick(cells).at.clone().add(new THREE.Vector3(spread(side), 0, spread(side))) : foot.clone().add(around(spread(Math.PI), between(clear, reach), 0)));
    const tried = Array.from({ length: tries }, near);
    const rooms = tried.map((spot) => roomAt(spot, foot));
    spots.push(tried[rooms.indexOf(Math.max(...rooms))]!);
  }
  return spots;
}

export const kogane: Spell = {
  attack: (effects, { from, walks: [walk], road }) => {
    const { coins, flight, apart, size, chest, drop, stay, reach } = THROW;
    flakes(effects, from, 5, 1.2);
    const feet = Array.from({ length: coins }, () => footOf(walk!(flight + drop)));
    spotsOf(road, feet, reach).forEach((spot, i) => {
      const coin = coinOf(i, size * between(0.9, 1.1));
      const hit = flight + apart * i;
      const at = above(walk!(hit), chest * between(0.5, 1.2)).add(new THREE.Vector3(spread(0.22), 0, spread(0.2)));
      fly(effects, coin, from.clone().add(around(i * 2.4, 0.42, spread(0.3))), at, hit);
      effects.later(hit, () => {
        settle(effects, coin, at, spot, drop * between(0.9, 1.2), stay * between(0.85, 1.1));
        flakes(effects, at, 3, 2);
      });
    });
  },
  power: (effects, { center, walks, road }) => {
    const { size, leave, leaving, first, shower, fall, hat, drop, stay, leap } = RAIN;
    const hoard = above(center, 1);
    const count = Math.min(MOST_COINS, walks.length);
    const struck = Array.from({ length: count }, (_, i) => walks[Math.floor((i / count) * walks.length)]!);
    const enemies = new Set(struck.map((walk) => walk(0).toArray().join())).size;
    flakes(effects, hoard, 14, 2.2);
    spotsOf(road, struck.map((walk) => footOf(walk(first + shower / 2))), SPOT.reach + (SPOT.wider * count) / enemies).forEach((spot, i) => {
      const coin = coinOf(i, size * between(0.88, 1.08));
      const share = i / count;
      const hit = first + shower * share;
      const at = above(struck[i]!(hit), hat).add(new THREE.Vector3(spread(0.25), 0, spread(0.25)));
      const isNear = flat(at, spot) < leap;
      const way = at.clone().sub(center).setY(0);
      const top = center.clone().addScaledVector(way, between(0.3, 0.75)).add(new THREE.Vector3(spread(1.3), between(4.2, 6.2), spread(1.1) - 0.6));
      const start = leave + leaving * share;
      effects.later(start, () => fly(effects, coin, hoard.clone().add(around(i * 2.4, 0.45, 0)), top, hit - fall - start));
      if (isNear) effects.later(hit - fall, () => fly(effects, coin, top, at, fall));
      effects.later(isNear ? hit : hit - fall, () => settle(effects, coin, isNear ? at : top, spot, isNear ? drop : fall + drop, stay));
      effects.later(hit, () => flakes(effects, at, count > MANY ? 1 : 3, 2));
    });
  },
};
