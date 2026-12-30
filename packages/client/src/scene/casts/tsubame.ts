import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { isCalm } from '../motion.ts';
import { around, between, FULL_TURN, spread } from './chance.ts';
import { above, CHEST, footOf, MANY, QUARTER, sideOf, splinter } from './ground.ts';
import type { Spell, Walk } from './spell.ts';

const PLUMES = ['#d8cbb4', '#9a4631'] as const;
const WOOD = ['#7a5230', '#5f3f26'];
const DUST = '#efe2c4';
const BREEZE = '#eaf2da';
const SOIL = ['#7d6240', '#a5875a'] as const;

const STRIKE = 0.14;
const FORK = 0.6;
const BOW = 0.12;
const SCRATCH = 0.4;

const FIRST = 0.6;
const DIVE = 0.34;
const CLIMB = 0.5;
const GAP = 0.115;
const WAVES = 0.85;
const WINGS = 1.6;
const FURROWED = 20;
const FURROW = 0.95;
const VEE = 0.43;

const slant = (at: THREE.Vector3, angle: number, reach: number): THREE.Vector3 => at.clone().add(around(angle, reach, 0));

function blades(effects: Effects, at: THREE.Vector3, heading: number, fork: number, radius: number, width: number): void {
  for (const hand of [1, -1]) {
    const turn = heading + hand * fork;
    effects.ribbons.cut('swallow', slant(at, turn, -radius), slant(at, turn, radius), hand * width, hand * BOW, 0.36);
  }
}

function plumes(effects: Effects, at: THREE.Vector3, count: number): void {
  for (let i = 0; i < count; i++) {
    const land = footOf(at).add(around(((i + between(0.2, 0.8)) / count) * FULL_TURN, between(0.5, 1), 0.04));
    effects.pieces.show('feather', land, { size: between(0.36, 0.5), span: between(0.6, 0.75), from: above(at, 0.3), turn: between(0, FULL_TURN), rise: 0.8, fall: 0.2 });
  }
  effects.several(2, (share) => effects.sparks.emit({ look: 'petal', at, velocity: around(share * FULL_TURN + spread(1), between(0.7, 1.3), between(1.2, 2)), color: PLUMES[share ? 1 : 0], size: between(0.12, 0.16), span: 0.65, gravity: 4 }));
}

function dust(effects: Effects, at: THREE.Vector3, count: number): void {
  effects.several(count, (share) => {
    const angle = share * FULL_TURN + spread(0.5);
    effects.sparks.emit({ look: 'dust', at: footOf(at).add(around(angle, 0.3, 0.15)), velocity: around(angle, between(0.8, 1.4), 0.3), color: DUST, size: between(0.2, 0.34), span: 0.45 });
  });
}

function dart(effects: Effects, from: THREE.Vector3, walk: Walk, size: number): void {
  const at = walk(STRIKE);
  const heading = Math.atan2(at.z - from.z, at.x - from.x);
  const side = sideOf(from, at);
  for (const offset of [0, 0.2, -0.2]) effects.ribbons.beam('wind', from.clone().addScaledVector(side, offset), at.clone().addScaledVector(side, offset * 0.3), offset ? 0.03 : 0.06, STRIKE * 1.7);
  effects.later(STRIKE, () => {
    blades(effects, at, heading, FORK, size, 0.12);
    const mark = above(walk(STRIKE + SCRATCH / 2), 0.4);
    for (const hand of [1, -1]) {
      const angle = heading + hand * FORK;
      effects.ribbons.beam('wind', slant(mark, angle, -0.42), slant(mark, angle, 0.42), 0.035, SCRATCH);
    }
    splinter(effects, at, 6, WOOD, 0.07);
    dust(effects, at, 5);
    plumes(effects, at, 3);
  });
}

function furrows(effects: Effects, at: THREE.Vector3, heading: number): void {
  for (const hand of [1, -1]) {
    const turn = heading + hand * VEE;
    effects.rings.mark('gash', slant(slant(footOf(at), heading, -0.35), turn, 0.85), { radius: 0.9, span: FURROW, turn, fill: SOIL });
  }
}

function plunge(effects: Effects, at: THREE.Vector3, heading: number, isFull: boolean, isFurrowed: boolean): void {
  const size = isFull ? WINGS : WINGS * 0.8;
  const chest = above(at, CHEST);
  const sky = above(slant(at, heading, -2.6), 7);
  const turn = QUARTER - heading;
  const wake = (from: number, to: number, hands: readonly number[]): void => hands.forEach((hand) => {
    const [start, end] = [from, to].map((share) => slant(sky.clone().lerp(chest, share), heading + QUARTER, hand * 0.2));
    effects.ribbons.beam('swallow', start!, end!, 0.032, 0.26);
  });
  effects.pieces.show('swallow', chest, { size, span: DIVE / 0.8, from: sky, turn, sway: 0.15, rise: 0.8, fall: 0.15 });
  if (isFull) effects.later(DIVE * 0.68, () => wake(0, 0.5, [1, -1]));
  effects.later(DIVE, () => {
    wake(isFull ? 0.5 : 0.3, 0.95, isFull ? [1, -1] : [0]);
    if (isFurrowed) furrows(effects, at, heading);
    blades(effects, slant(chest, heading, 0.6), heading, VEE, isFull ? 1 : 0.8, 0.11);
    splinter(effects, chest, 2, WOOD, 0.07);
    dust(effects, slant(at, heading, 0.7), isFull ? 5 : 3);
    plumes(effects, chest, isFull ? 3 : 1);
    if (!isCalm()) effects.pieces.show('swallow', above(slant(at, heading, 3.9), 7.5), { size, span: CLIMB, from: chest, turn, sway: 0.6, rise: 0.95, fall: 0.05 });
  });
}

export const tsubame: Spell = {
  attack: (effects, { from, walks, special }) => walks.forEach((walk) => dart(effects, from, walk, special ? 1.4 : 1.2)),
  power: (effects, { center, walks }) => {
    const count = walks.length;
    const gap = Math.min(GAP, WAVES / count);
    for (const beat of [0, 0.24]) effects.later(beat, () => effects.several(8, (share) => effects.sparks.emit({ look: 'dust', at: footOf(center).add(around(share * Math.PI, 0.6, 0.2)), velocity: around(share * Math.PI, 1.8, 0.4), color: BREEZE, size: between(0.4, 0.6), span: 0.6 })));
    walks.forEach((walk, i) => {
      const hit = FIRST + gap * (i % 2 ? Math.ceil(count / 2) + (i - 1) / 2 : i / 2);
      effects.later(hit - DIVE, () => plunge(effects, walk(hit), QUARTER + spread(1), count <= MANY, i % Math.ceil(count / FURROWED) === 0));
    });
  },
};
