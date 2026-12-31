import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf, QUARTER, sideOf } from './ground.ts';
import type { Spell } from './spell.ts';

const PAPER = '#ffffff';
const INK = '#d8261c';
const LIGHTS = ['#ffe08a', '#fff6d8', '#ffc84a'];

const FLIGHT = 0.2;
const STUCK = 0.55;
const THROWN = [[0, 0], [0.7, 0.05], [-0.7, 0.1]] as const;
const HIGH = 2.35;
const HALVES = [0, Math.PI];
const EVERY = 0.05;

function talisman(effects: Effects, at: THREE.Vector3, size: number, turn: number, from: THREE.Vector3, flight: number, span: number): void {
  const style = { span, turn, from, rise: flight / span, fall: 0.2 };
  effects.pieces.show('block', at, { ...style, size: new THREE.Vector3(0.46 * size, 0.04, size), tint: PAPER });
  effects.pieces.show('block', at.clone().setY(at.y - 0.01), { ...style, size: new THREE.Vector3(0.13 * size, 0.07, 0.68 * size), tint: INK });
}

function lights(effects: Effects, at: THREE.Vector3, count: number, reach: number, lift: number): void {
  effects.several(count, (share) => effects.sparks.emit({ look: 'shard', at: at.clone().add(around(share * FULL_TURN, reach * 0.4, 0)), velocity: around(share * FULL_TURN + spread(0.4), reach * between(0.6, 1.2), lift * between(0.6, 1.2)), color: pick(LIGHTS), size: between(0.1, 0.17), span: between(0.35, 0.6), gravity: 2 }));
}

export const mamori: Spell = {
  attack: (effects, { from, points: [target] }) => {
    const side = sideOf(from, target);
    const turn = QUARTER - Math.atan2(target.z - from.z, target.x - from.x);
    effects.ribbons.trail('glint', from, target, 0.06, 0, FLIGHT * 1.6);
    for (const [shift, wait] of THROWN) effects.later(wait, () => talisman(effects, above(target, 0.35).addScaledVector(side, shift), 0.85, turn - shift, from, FLIGHT, STUCK));
    effects.later(FLIGHT + 0.1, () => {
      effects.rings.burst('gold', footOf(target), 1.2, 0.5);
      for (const start of HALVES) effects.ribbons.orbit('glint', footOf(target), { radius: 0.95, height: 0, spin: 1 }, 0.08, start, Math.PI * 1.1, 0.45);
      lights(effects, target, 8, 1.8, 1.6);
    });
  },
  power: (effects, { dragons }) => dragons.forEach((dragon, i) => effects.later(i * EVERY, () => {
    const sky = above(dragon, HIGH);
    effects.rings.burst('gold', dragon, 1.3, 0.45, dragon.y);
    talisman(effects, sky, 1.25, between(-0.15, 0.15), above(sky, 2.4), 0.3, 1.7);
    effects.later(0.3, () => {
      effects.rings.burst('gold', dragon, 1.9, 0.9, dragon.y);
      for (const start of HALVES) {
        effects.ribbons.orbit('sun', dragon, { radius: 1.35, height: 0, spin: 2.2 }, 0.12, start, Math.PI * 1.1, 1.2);
        effects.ribbons.orbit('glint', above(dragon, 0.9), { radius: 1.05, height: 0, spin: -2 }, 0.08, start, Math.PI * 0.9, 1.2);
      }
      lights(effects, above(dragon, 0.6), 12, 1.3, 2.4);
    });
  })),
};
