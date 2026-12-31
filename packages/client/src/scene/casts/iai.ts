import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, spread } from './chance.ts';
import { above, footOf, MANY } from './ground.ts';
import type { Spell } from './spell.ts';

const STEEL = '#ffffff';
const DRAW = 0.06;
const REACH = 2.1;
const LEAN = 0.5;
const DUSK = 0.3;
const NIGHT = 0.7;
const SLASHES = 0.24;
const LONG = 2.7;

function slash(effects: Effects, at: THREE.Vector3, turn: number, reach: number, width: number, isFull: boolean): void {
  const half = around(turn, reach, LEAN * reach * 0.4);
  const [start, end] = [at.clone().sub(half), at.clone().add(half)];
  if (isFull) effects.ribbons.cut('swallow', start, end, width * 1.6, 0.02, 0.3);
  effects.ribbons.cut('cobweb', start, end, width, 0.02, 0.34);
  effects.ribbons.beam('cobweb', start, end, width * 2.2, 0.2);
}

function glint(effects: Effects, at: THREE.Vector3, size: number, count: number): void {
  effects.sparks.emit({ look: 'sun', at, color: STEEL, size, span: 0.2 });
  effects.several(count, (share) => effects.sparks.emit({ look: 'shard', at, velocity: around(share * FULL_TURN + spread(0.5), between(2.4, 4), between(0.6, 2)), color: STEEL, size: between(0.08, 0.13), span: 0.26 }));
}

export const iai: Spell = {
  attack: (effects, { from, center, points: [target] }) => {
    const turn = Math.atan2(target.z - center.z, target.x - center.x) + 0.35;
    effects.sparks.emit({ look: 'sun', at: from, color: STEEL, size: 0.8, span: 0.14 });
    effects.later(DRAW, () => {
      slash(effects, above(target, 0.35), turn, REACH, 0.05, true);
      glint(effects, above(target, 0.4), 1.9, 8);
      effects.rings.mark('gash', footOf(target), { radius: 1.3, span: 0.9, turn });
    });
  },
  power: (effects, { center, points }) => {
    const isFull = points.length <= MANY;
    effects.dim(DUSK, NIGHT);
    glint(effects, above(center, 1.4), 2.2, 10);
    points.forEach((point, i) => effects.later(0.2 + SLASHES * (i / points.length), () => {
      slash(effects, above(point, 0.4), -0.45 + (i % 2) * 0.9 + spread(0.12), isFull ? LONG : LONG * 0.75, 0.065, isFull);
      glint(effects, above(point, 0.4), isFull ? 1.7 : 1.1, isFull ? 6 : 3);
    }));
  },
};
