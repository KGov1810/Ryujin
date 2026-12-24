import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { isCalm } from '../motion.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { CHEST, above, cut, footOf, glint, roadPath } from './ground.ts';
import type { Cast, Spell } from './spell.ts';

const SILVER = ['#ffffff', '#dfe6ff', '#fff2b4', '#b9c6ff'] as const;
const PALE = '#e9eeff';
const BLUE = '#93a4ff';

const FLIGHT = 0.2;
const SHADES = 3;
const SHADOW = 2.5;

const MOON = { wide: 8.4, deep: 4.4, ahead: 0.3, start: 0.06, end: 2.42 };
const TILTED = 0.6;
const CARVED = 0.55;
const HORN = { side: 0.244, back: 1.69 };
const SHAFTS = [[-0.55, 0.22], [-0.1, 0.4], [0.4, 0.17], [0.68, 0.09]] as const;
const LEAN = new THREE.Vector3(0.9, 4.6, -2.2);
const BLESSED = 0.72;
const LANDED = 0.92;
const PERCH = 2.35;
const CRESCENT = 0.95;

const headingOf = (from: THREE.Vector3, to: THREE.Vector3): number => Math.atan2(to.z - from.z, to.x - from.x);

/** The small moon over each dragon, as long as the eclipse hastens them. */
export function crescentAt(foot: THREE.Vector3, age: number, left: number): { at: THREE.Vector3; size: number } {
  const come = THREE.MathUtils.clamp((age - LANDED) / 0.25, 0, 1);
  const bob = isCalm() ? 0 : 0.06 * Math.sin(age * 5 + foot.x);
  return { at: above(foot, PERCH + 0.7 * (1 - come) ** 2 + bob), size: CRESCENT * come * THREE.MathUtils.smoothstep(left, 0, 0.35) };
}

function fly(effects: Effects, from: THREE.Vector3, target: THREE.Vector3): void {
  const at = above(target, 0.1);
  for (const [color, size, lead] of [[BLUE, 0.85, 0], [PALE, 0.8, 0.025]] as const) effects.sparks.emit({ look: 'crescent', at: from.clone().lerp(at, lead), velocity: at.clone().sub(from).divideScalar(FLIGHT), color, size, span: FLIGHT * 1.35 });
  const heading = headingOf(from, target);
  for (let i = 1; i <= SHADES; i++) effects.later((FLIGHT * i) / (SHADES + 1), () => cut(effects, 'moon', from.clone().lerp(at, i / (SHADES + 1)), 0.75, heading, 0.09, 0.3));
  effects.several(14, (share) => effects.later(FLIGHT * share, () => effects.sparks.emit({ look: 'shard', at: from.clone().lerp(at, share).add(new THREE.Vector3(spread(0.4), 0, spread(0.4))), velocity: new THREE.Vector3(spread(0.4), 0.2, spread(0.4)), color: pick(SILVER), size: between(0.05, 0.09), span: 0.45, gravity: 4 })));
}

/** The shadow of the target falls behind it, split in two. */
function sever(effects: Effects, from: THREE.Vector3, target: THREE.Vector3): void {
  const heading = headingOf(from, target);
  const side = around(heading + 1.35, 1.3, 0);
  const foot = footOf(target);
  effects.streams.run('mercury', [foot, foot.clone().add(around(heading, SHADOW, 0))], { width: 1.25, span: 0.75, grow: 0.01, fade: isCalm() ? 0.25 : 0.02, ragged: -0.1 });
  const middle = foot.clone().add(around(heading, SHADOW * 0.52, 0.14));
  effects.ribbons.beam('ice', middle.clone().sub(side), middle.clone().add(side), 0.13, 0.4);
  effects.later(0.34, () => glint(effects, 7, ['#4a3fa0', '#2c2468', ...SILVER], middle, 1.2, 0.08));
}

/** Which way the belly of the moon looks: the nearest road, but always more towards the player. */
function bellyOf({ center, road }: Cast): THREE.Vector3 {
  const home = footOf(center);
  const nearest = roadPath(road, center, 4).flat().map(footOf).sort((a, b) => a.distanceTo(home) - b.distanceTo(home))[0];
  const away = nearest ? nearest.sub(home) : new THREE.Vector3(0, 0, 1);
  const turn = away.z > 0.1 ? THREE.MathUtils.clamp(Math.atan2(away.x, away.z), -TILTED, TILTED) : 0;
  return new THREE.Vector3(Math.sin(turn), 0, Math.cos(turn));
}

function sparkle(effects: Effects, at: THREE.Vector3, size: number): void {
  effects.sparks.emit({ look: 'sun', at, color: PALE, size, span: 0.5 });
  for (const reach of [new THREE.Vector3(size, 0, 0), new THREE.Vector3(0, size * 1.3, -size * 0.5)]) effects.ribbons.beam('ice', at.clone().sub(reach), at.clone().add(reach), 0.07, 0.4);
}

function eclipse(effects: Effects, cast: Cast): void {
  const belly = bellyOf(cast);
  const ahead = new THREE.Vector3(belly.z, 0, -belly.x);
  const heart = footOf(cast.center).addScaledVector(belly, MOON.ahead);
  const half = ahead.clone().multiplyScalar(MOON.wide / 2);
  effects.later(MOON.start, () => effects.streams.run('mercury', [heart.clone().sub(half), heart.clone().add(half)], { width: MOON.deep, span: MOON.end - MOON.start, grow: 0.01, fade: isCalm() ? 0.3 : 0.02, ragged: -0.1 }));
  [-1, 1].forEach((side, i) => effects.later(CARVED + i * 0.06, () => sparkle(effects, heart.clone().addScaledVector(ahead, side * MOON.wide * HORN.side).addScaledVector(belly, -HORN.back).setY(0.3), 0.8)));
  effects.several(34, (share) => effects.later(CARVED + share * 1.05, () => {
    const angle = spread(1.25);
    const at = heart.clone().addScaledVector(ahead, Math.sin(angle) * MOON.wide * 0.34).addScaledVector(belly, Math.cos(angle) * MOON.deep * 0.4).setY(0.15);
    effects.sparks.emit({ look: 'shard', at, velocity: new THREE.Vector3(spread(0.15), between(0.7, 1.3), 0), color: pick(SILVER), size: between(0.05, 0.1), span: between(0.6, 0.9) });
  }));
}

/** Straight shafts of moonlight fall on a dragon and bring down his small crescent. */
function bless(effects: Effects, dragon: THREE.Vector3): void {
  const foot = footOf(dragon).setY(dragon.y + 0.1);
  SHAFTS.forEach(([shift, width], i) => effects.later(i * 0.08, () => {
    const start = foot.clone().add(new THREE.Vector3(shift, 0, 0.2)).addScaledVector(LEAN, -0.2);
    effects.ribbons.beam('ice', start, start.clone().addScaledVector(LEAN, 1.2), width, 1.1);
  }));
  effects.several(6, (share) => effects.sparks.emit({ look: 'shard', at: foot.clone().add(around(share * FULL_TURN, 0.8, between(0.3, 1.6))), velocity: new THREE.Vector3(0, -0.7, 0), color: pick(SILVER), size: between(0.07, 0.12), span: between(0.6, 0.9) }));
}

export const tsukikage: Spell = {
  attack: (effects, { from, points: [target] }) => {
    fly(effects, from, target);
    effects.later(FLIGHT, () => {
      cut(effects, 'moon', above(target, CHEST - 0.3), 1.1, headingOf(from, target), 0.26, 0.4);
      sever(effects, from, target);
      glint(effects, 7, SILVER, target, 1.6, 0.09);
    });
  },
  power: (effects, cast) => {
    effects.dim(0.33, MOON.end);
    eclipse(effects, cast);
    cast.dragons.forEach((dragon, i) => effects.later(BLESSED + Math.min(i, 8) * 0.03, () => bless(effects, dragon)));
  },
};
