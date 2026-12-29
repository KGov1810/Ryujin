import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf } from './ground.ts';
import type { Road, Spell } from './spell.ts';

const BREATH = ['#9dffe0', '#d8fff2', '#69b8a8'];
const FLIGHT = 0.24;
const TO_SHRINE = 0.6;
const HIGH = 1.2;

function breathe(effects: Effects, from: THREE.Vector3, target: THREE.Vector3): void {
  const velocity = target.clone().sub(from).divideScalar(FLIGHT);
  effects.several(9, (share) => effects.later(share * 0.1, () => effects.sparks.emit({ look: 'smoke', at: from, velocity: velocity.clone().add(new THREE.Vector3(spread(1.2), spread(0.6), spread(1.2))), color: pick(BREATH), size: between(0.3, 0.5), span: FLIGHT })));
  effects.later(FLIGHT, () => {
    effects.ribbons.orbit('soul', footOf(target), { radius: 0.6, height: 0.5, spin: 2 }, 0.12, 0, 4.4, 0.4);
    effects.several(8, (share) => effects.sparks.emit({ look: 'smoke', at: target, velocity: around(share * FULL_TURN, 1.6, 0.6), color: pick(BREATH), size: between(0.3, 0.45), span: 0.45 }));
  });
}

const shrineOf = (road: Road, center: THREE.Vector3): THREE.Vector3 => road.reduce((last, cell) => (cell.order < last.order ? cell : last), { at: center, order: Infinity }).at.clone();

export function mendShrine(effects: Effects, from: THREE.Vector3, shrine: THREE.Vector3): void {
  const heart = above(shrine, HIGH);
  effects.ribbons.trail('soul', from, heart, 0.2, 1, TO_SHRINE);
  effects.sparks.emit({ look: 'sun', at: from, velocity: heart.clone().sub(from).divideScalar(TO_SHRINE), color: BREATH[0]!, size: 0.7, span: TO_SHRINE });
  effects.later(TO_SHRINE, () => {
    effects.sparks.emit({ look: 'sun', at: heart, color: BREATH[1]!, size: 2, span: 0.5 });
    effects.several(14, (share) => effects.sparks.emit({ look: 'sun', at: footOf(shrine).add(around(share * FULL_TURN, 0.9, 0.1)), velocity: new THREE.Vector3(0, between(1.2, 2.2), 0), color: pick(BREATH), size: between(0.2, 0.32), span: between(0.7, 1) }));
  });
}

export function parry(effects: Effects, shrine: THREE.Vector3): void {
  const heart = above(shrine, HIGH);
  effects.sparks.emit({ look: 'sun', at: heart, color: BREATH[1]!, size: 1.8, span: 0.3 });
  effects.several(12, (share) => effects.sparks.emit({ look: 'shard', at: heart, velocity: around(share * FULL_TURN, between(2.4, 3.4), between(0.6, 2)), color: pick(BREATH), size: between(0.12, 0.18), span: 0.45, gravity: 4 }));
}

export const ibuki: Spell = {
  attack: (effects, { from, points }) => points.forEach((target) => breathe(effects, from, target)),
  power: (effects, { center, road }) => {
    const shrine = shrineOf(road, center);
    const lips = above(center, 1.6);
    effects.several(16, (share) => effects.sparks.emit({ look: 'smoke', at: lips, velocity: around(share * FULL_TURN, 1.4, 0.8), color: pick(BREATH), size: between(0.4, 0.6), span: 0.6 }));
    for (let strand = 0; strand < 3; strand++) effects.later(strand * 0.1, () => effects.ribbons.trail('soul', lips, above(shrine, HIGH), 0.24, strand * 2, TO_SHRINE));
    effects.later(TO_SHRINE, () => {
      parry(effects, shrine);
      for (let ring = 0; ring < 3; ring++) effects.later(ring * 0.15, () => effects.ribbons.orbit('soul', footOf(shrine), { radius: 2.1, height: 0.3 + ring * 0.9, spin: 1.5 }, 0.16, ring * 2, 5, 0.9));
      effects.several(24, (share) => effects.sparks.emit({ look: 'sun', at: footOf(shrine).add(around(share * FULL_TURN, 2, 0.1)), velocity: new THREE.Vector3(0, between(1, 2.6), 0), color: pick(BREATH), size: between(0.18, 0.3), span: between(0.8, 1.2) }));
    });
  },
};
