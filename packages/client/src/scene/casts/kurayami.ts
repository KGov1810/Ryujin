import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, middleOf, pick, spread } from './chance.ts';
import { CHEST, MANY, footOf, roadPath } from './ground.ts';
import type { Cast, Shot, Spell } from './spell.ts';

const VIOLET = ['#a05cff', '#d6a5ff', '#6a28c8'];
const HAZE = '#a874f0';
const SAND = '#d9c49c';
const GRASS = ['#ffffff', '#dfe8b8', '#c4d69a'];
const GROUND = -0.08;

const EYE = 1.75;
const WIDE_EYE = 2.9;
const BESIDE = 1.45;
const CLEAR = 1.8;
const FRAME = 0.04;
const LIDS = [[0, 0.12, 0.1], [0.08, 0.16, 0.5], [0.13, 0.74, 1], [0.7, 0.78, 0.5], [0.74, 0.88, 0.1]] as const;
const DRAWN = 8;

const LENGTH = 7.5;
const TEAR = 3.4;
const SHORE = 0.76;
const LIPS = 6;
const LIP = 1.15;
const JAGS = [0, 0.1, -0.12, 0.08, -0.1, 0.11, -0.05];
const OPENING = 0.32;
const CLOSING = 1.72;
const SKINS = [[1, 0.12, 0], [0.75, 0.09, 0.05], [0.5, 0.06, 0.1], [0.25, 0.03, 0.15]] as const;
const SLIT_END = 2.2;
const STRIPS = 22;
const NEAR = 6;

/** The eye opens on the side of the dragon, never on it: what it draws in goes the same way as the enemies. */
function eyeOf(target: THREE.Vector3, center: THREE.Vector3): THREE.Vector3 {
  const [x, z] = [center.x - target.x, center.z - target.z];
  const gap = Math.max(0.01, Math.hypot(x, z));
  const swerve = Math.acos(THREE.MathUtils.clamp((gap ** 2 + BESIDE ** 2 - CLEAR ** 2) / (2 * gap * BESIDE), -1, 1));
  const [left, right] = [-1, 1].map((side) => footOf(target).add(around(Math.atan2(z, x) + side * swerve, BESIDE, 0)));
  return left!.z < right!.z ? left! : right!;
}

/** The wide eye of the twentieth attack opens beside the dragon, where there are fewer enemies. */
function roomBeside(center: THREE.Vector3, points: readonly THREE.Vector3[]): THREE.Vector3 {
  const hidden = (seat: THREE.Vector3): number => points.filter((point) => footOf(point).distanceTo(seat) < WIDE_EYE * 0.6).length;
  const [left, right] = [-2.5, 2.5].map((x) => footOf(center).add(new THREE.Vector3(x, 0, -0.9)));
  return hidden(left!) < hidden(right!) ? left! : right!;
}

function blink(effects: Effects, at: THREE.Vector3, size: number, slow: number): void {
  for (const [start, end, open] of LIDS) effects.later(start * slow, () => effects.pieces.show('eye', at, { size: new THREE.Vector3(size, size * (0.4 + 0.6 * open), size * open), span: (end - start) * slow + FRAME, rise: 0, fall: 0 }));
}

function devour(effects: Effects, { center, points, special }: Shot): void {
  const at = special ? roomBeside(center, points) : eyeOf(points[0], center);
  const heart = at.clone().setY(0.45);
  const slow = special ? 1.25 : 1;
  blink(effects, at.setY(0.1), special ? WIDE_EYE : EYE, slow);
  for (const point of points.slice(0, DRAWN)) {
    for (let i = 0; i < 2; i++) effects.ribbons.trail('void', point, heart, 0.09, (i / 2) * FULL_TURN, 0.75);
    effects.several(3, () => {
      const start = footOf(point).add(around(between(0, FULL_TURN), 0.7, 0.1));
      effects.sparks.emit({ look: 'shard', at: start, velocity: heart.clone().sub(start).divideScalar(0.5), color: pick([...VIOLET, SAND]), size: 0.09, span: 0.5 });
    });
  }
  effects.later(0.78 * slow, () => effects.several(8, (share) => effects.sparks.emit({ look: 'shard', at: heart, velocity: around(share * FULL_TURN, between(1, 2), between(0.2, 0.8)), color: pick(VIOLET), size: 0.08, span: 0.35 })));
}

function headingOf(road: Cast['road'], place: THREE.Vector3): THREE.Vector3 {
  const stretches = roadPath(road, place, NEAR).flatMap((run) => run.slice(1).map((to, i) => ({ middle: footOf(run[i]!).lerp(footOf(to), 0.5), ahead: footOf(to).sub(footOf(run[i]!)).normalize() })));
  return stretches.sort((a, b) => a.middle.distanceTo(place) - b.middle.distanceTo(place))[0]?.ahead ?? new THREE.Vector3(1, 0, 0);
}

function tear(effects: Effects, road: Cast['road'], place: THREE.Vector3): void {
  const ahead = headingOf(road, place);
  const side = new THREE.Vector3(-ahead.z, 0, ahead.x);
  const at = (along: number, away: number): THREE.Vector3 => place.clone().addScaledVector(ahead, (along * LENGTH) / 2).addScaledVector(side, away);
  const path = JAGS.map((jag, i) => at((i / (JAGS.length - 1)) * 2 - 1, jag));
  const open = (start: number, end: number, width: number, grow: number, fade: number): void => effects.later(start, () => effects.streams.run('void', path, { width, span: end - start, grow, fade, ragged: 0.6 }));
  open(0, SLIT_END, 0.2, 0.26, 0.3);
  for (const [share, wait, late] of SKINS) open(OPENING + wait, CLOSING + late, TEAR * share, 0.05, 0.01);
  for (const bank of [-1, 1]) for (let i = 0; i < LIPS; i++) {
    const along = ((i + 0.5) / LIPS) * 2 - 1 + bank * 0.05;
    const wide = (1 - along ** 2) ** 0.7;
    const outward = side.clone().multiplyScalar(bank).addScaledVector(ahead, along * 0.5);
    const size = LIP * between(0.85, 1.15) * (0.55 + 0.45 * wide);
    effects.later(OPENING + Math.abs(along) * 0.15, () => effects.pieces.show('lip', at(along, bank * SHORE * wide).setY(GROUND), { size: new THREE.Vector3(LIP * 1.15, size, size), span: CLOSING - OPENING - Math.abs(along) * 0.15, turn: Math.atan2(outward.x, outward.z), rise: 0.2, fall: 0.12 }));
  }
  effects.several(STRIPS, (share) => {
    const along = share * 1.9 - 0.93;
    const bank = Math.round(share * STRIPS) % 2 === 0 ? 1 : -1;
    effects.later(OPENING + 0.15 + Math.abs(along) * 0.3 + between(0, 0.45), () => {
      const from = at(along + spread(0.08), bank * between(2.1, 2.9)).setY(0.05);
      const into = at(along * 0.85, bank * SHORE * 0.4).setY(GROUND);
      const heading = into.clone().sub(from);
      effects.pieces.show('leaf', into, { size: new THREE.Vector3(0.45, 0.5, between(0.8, 1.2)), span: between(0.55, 0.7), from, turn: Math.atan2(heading.x, heading.z), tint: pick(GRASS), rise: 0.85, fall: 0.3 });
    });
  });
  effects.several(18, (share) => effects.later(OPENING + share, () => {
    const end = Math.random() < 0.5 ? -1 : 1;
    const from = at(end * between(1.05, 1.3), spread(0.7)).setY(0.15);
    effects.sparks.emit({ look: 'dust', at: from, velocity: place.clone().sub(from).setY(0).normalize().multiplyScalar(between(1.8, 2.8)), color: SAND, size: between(0.25, 0.45), span: 0.6 });
  }));
  effects.later(CLOSING, () => effects.several(24, (share) => {
    const along = share * 1.9 - 0.95;
    const away = Math.random() < 0.5 ? -1 : 1;
    effects.sparks.emit({ look: 'smoke', at: at(along, away * 0.2).setY(0.12), velocity: side.clone().multiplyScalar(away * between(0.7, 1.3)).setY(0.15), color: HAZE, size: between(0.3, 0.5), span: between(0.45, 0.7) });
    effects.sparks.emit({ look: 'shard', at: at(along, away * 0.1).setY(0.12), velocity: new THREE.Vector3(spread(0.6), between(0.8, 1.8), spread(0.6)), color: pick(VIOLET), size: 0.08, span: between(0.35, 0.6), gravity: 2 });
  }));
}

export const kurayami: Spell = {
  attack: devour,
  power: (effects, { center, points, place: met, road }) => {
    const place = !met.equals(center) ? middleOf([met]) : points.length > 0 ? middleOf(points) : met.clone().setY(0);
    effects.later(OPENING, () => effects.rings.burst('dust', place, 0.9, 0.6, place.y));
    tear(effects, road, place);
    effects.later(OPENING, () => {
      for (const point of points.slice(0, MANY)) effects.ribbons.trail('void', point.clone().setY(point.y + CHEST), place, 0.08, between(0, FULL_TURN), 0.7);
    });
  },
};
