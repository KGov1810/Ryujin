import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf, MANY } from './ground.ts';
import type { Spell } from './spell.ts';

const GOLDS = ['#ffd45a', '#f5b63c', '#ffe79a'];
const SPECKS = ['#fff6c4', '#ffe07a'];
const CAP = '#ff9a5a';

const FLIGHT = 0.26;
const PUFFS = [[0, 0.62], [0.05, 0.46], [0.1, 0.34]] as const;
const CLOUD = 26;
const REACHED = 0.35;
const FEET = [[0.55, 0.62], [-0.6, 0.48]] as const;

function specks(effects: Effects, at: THREE.Vector3, count: number, reach: number, lift: number): void {
  effects.several(count, (share) => {
    const angle = share * FULL_TURN + spread(0.5);
    effects.sparks.emit({ look: 'drop', at: at.clone().add(around(angle, reach * between(0.2, 0.7), between(-0.1, 0.5))), velocity: around(angle, reach * between(0.4, 1), lift * between(0.6, 1.3)), color: pick(SPECKS), size: between(0.06, 0.11), span: between(0.6, 0.95), gravity: 1.6 });
  });
}

function puffs(effects: Effects, at: THREE.Vector3, count: number, reach: number, size: number): void {
  effects.several(count, (share) => {
    const angle = share * FULL_TURN + spread(0.4);
    effects.sparks.emit({ look: 'dust', at: at.clone().add(around(angle, reach * 0.35, between(0, 0.3))), velocity: around(angle, reach * between(0.7, 1.1), between(0.2, 0.6)), color: pick(GOLDS), size: size * between(0.8, 1.2), span: between(0.65, 0.95) });
  });
}

function sprout(effects: Effects, foot: THREE.Vector3, size: number, span: number, count: number): void {
  for (const [side, share] of FEET.slice(0, count)) effects.pieces.show('toadstool', foot.clone().add(new THREE.Vector3(side * size, 0, 0.35 * size)), { size: share * size, span, tint: CAP, turn: between(0, FULL_TURN), rise: 0.25, fall: 0.25 });
}

export function burstSpores(effects: Effects, at: THREE.Vector3): void {
  effects.rings.burst('gold', footOf(at), 1.7, 0.6);
  puffs(effects, above(at, 0.5), 9, 1.5, 0.8);
  specks(effects, above(at, 0.6), 9, 1.9, 1.8);
  sprout(effects, footOf(at), 1.1, 0.9, 2);
}

export const kinoko: Spell = {
  attack: (effects, { from, points: [target], walks: [walk] }) => {
    for (const [wait, size] of PUFFS) effects.later(wait, () => {
      const velocity = target.clone().sub(from).divideScalar(FLIGHT);
      effects.sparks.emit({ look: 'dust', at: from, velocity, color: GOLDS[0]!, size, span: FLIGHT * 1.25 });
      specks(effects, from.clone().lerp(target, 0.4), 3, 0.4, 0.5);
    });
    effects.later(FLIGHT, () => {
      const at = walk ? walk(FLIGHT) : target;
      puffs(effects, at, 8, 0.75, 0.6);
      specks(effects, at, 9, 0.9, 1.6);
      sprout(effects, footOf(at), 0.85, 0.9, 2);
    });
  },
  power: (effects, { center, radius, points, walks }) => {
    effects.rings.burst('gold', footOf(center), radius, 1.1);
    effects.several(CLOUD, (share) => {
      const angle = share * FULL_TURN * 3 + spread(0.3);
      const reach = radius * (0.45 + 0.55 * share);
      effects.sparks.emit({ look: 'dust', at: above(center, 1.2).add(around(angle, 0.4, 0)), velocity: around(angle, reach, -0.35), color: pick(GOLDS), size: between(1, 1.5), span: between(0.9, 1.3) });
    });
    const isFull = points.length <= MANY;
    points.forEach((point, i) => {
      const wait = REACHED + 0.5 * Math.min(1, Math.hypot(point.x - center.x, point.z - center.z) / Math.max(1, radius));
      effects.later(wait, () => {
        const at = walks[i]?.(wait) ?? point;
        effects.several(isFull ? 8 : 4, () => effects.sparks.emit({ look: 'drop', at: above(at, between(1.6, 2.6)).add(new THREE.Vector3(spread(0.6), 0, spread(0.6))), velocity: new THREE.Vector3(spread(0.3), -1.5, spread(0.3)), color: pick(SPECKS), size: between(0.09, 0.14), span: between(0.8, 1.2) }));
        puffs(effects, above(at, 0.3), isFull ? 5 : 3, 0.7, 0.7);
        sprout(effects, footOf(at), 1, 1.2, isFull ? 2 : 1);
      });
    });
  },
};
