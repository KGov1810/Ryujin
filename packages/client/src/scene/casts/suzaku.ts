import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf, MANY } from './ground.ts';
import { shrineOf } from './ibuki.ts';
import type { Spell } from './spell.ts';

const PLUMES = ['#ff7a2a', '#ffb83c', '#e8361c', '#ffdf7a'];
const WARM = '#ffb648';

const FLIGHT = 0.2;
const FEATHERS = [[0.35, 0.9], [0.8, 1.15], [1.2, 1], [1.6, 0.75]] as const;
const SIDES = [1, -1];
const LEAST = 0.12;
const TO_SHRINE = 0.35;

export function wings(effects: Effects, foot: THREE.Vector3, size: number, span: number): void {
  for (const side of SIDES) FEATHERS.forEach(([open, reach], i) => effects.later(i * 0.03, () => {
    const root = foot.clone().add(new THREE.Vector3(side * 0.1 * size, 0.35 * size, 0));
    const tip = root.clone().add(new THREE.Vector3(side * Math.sin(open) * reach * size, Math.cos(open) * reach * size * 0.8 + 0.2 * size, -Math.cos(open) * reach * size * 0.6));
    effects.ribbons.cut(i % 2 ? 'sun' : 'fire', root, tip, 0.15 * size, side * 0.16 * size, span);
  }));
}

export function blaze(effects: Effects, foot: THREE.Vector3, count: number, reach: number, size: number): void {
  effects.several(count, (share) => {
    const angle = share * FULL_TURN + spread(0.3);
    effects.sparks.emit({ look: 'flame', at: foot.clone().add(around(angle, reach * between(0.2, 0.6), 0.25)), velocity: around(angle, reach * 0.4, between(1, 2) * Math.sqrt(size)), size: size * between(0.3, 0.45), span: between(0.45, 0.75) });
  });
}

export function plumes(effects: Effects, at: THREE.Vector3, count: number, reach: number, lift: number, size: number): void {
  effects.several(count, (share) => effects.sparks.emit({ look: 'petal', at: at.clone().add(around(share * FULL_TURN, reach * 0.3, between(0, 0.3))), velocity: around(share * FULL_TURN + spread(0.5), reach * between(0.5, 1), lift * between(0.6, 1.2)), color: pick(PLUMES), size: size * between(0.8, 1.2), span: between(0.6, 0.9), gravity: 2.4 }));
}

export const suzaku: Spell = {
  attack: (effects, { from, points: [target], walks: [walk] }) => {
    effects.ribbons.trail('fire', from, target, 0.16, 0, FLIGHT * 1.7);
    effects.ribbons.trail('sun', from, target, 0.08, 2.5, FLIGHT * 1.7);
    effects.several(5, (share) => effects.later(share * LEAST, () => effects.sparks.emit({ look: 'petal', at: from, velocity: target.clone().sub(from).divideScalar(FLIGHT), color: pick(PLUMES), size: between(0.2, 0.28), span: FLIGHT })));
    effects.later(FLIGHT, () => {
      const at = walk?.(FLIGHT) ?? target;
      wings(effects, footOf(at), 1.15, 0.6);
      blaze(effects, footOf(at), 7, 0.6, 0.85);
      plumes(effects, at, 9, 1.4, 2.2, 0.22);
    });
  },
  power: (effects, { center, points, walks, road, shrine = shrineOf(road, center) }) => {
    wings(effects, above(center, 0.6), 2.6, 0.9);
    plumes(effects, above(center, 1), 16, 3, 2.6, 0.32);
    const isFull = points.length <= MANY;
    points.forEach((point, i) => {
      const wait = 0.2 + 0.35 * (i / points.length);
      effects.later(wait, () => {
        const foot = footOf(walks[i]?.(wait) ?? point);
        if (isFull) wings(effects, foot, 1.3, 0.9);
        blaze(effects, foot, isFull ? 6 : 4, 0.7, 1);
        for (const again of [0.35, 0.7]) effects.later(again, () => blaze(effects, footOf(walks[i]?.(wait + again) ?? point), isFull ? 4 : 2, 0.5, 0.8));
      });
    });
    effects.later(TO_SHRINE, () => {
      effects.rings.burst('gold', shrine, 2.4, 1.2, shrine.y);
      effects.sparks.emit({ look: 'sun', at: above(shrine, 0.9), color: WARM, size: 2.6, span: 1.3 });
      plumes(effects, above(shrine, 0.4), 12, 1.2, 2.6, 0.24);
    });
  },
};
