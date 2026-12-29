import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick } from './chance.ts';
import { above, splinter } from './ground.ts';
import type { Spell } from './spell.ts';

const GLASS = ['#a9d2ff', '#ffffff', '#c9e6ff', '#b9a8ff'];
const GOLD = '#ffd97a';
const RAY = 0.3;
const TURN = 0.5;
const PANES = 6;

function gleam(effects: Effects, from: THREE.Vector3, target: THREE.Vector3): void {
  effects.sparks.emit({ look: 'sun', at: from, color: '#ffffff', size: 0.6, span: RAY });
  effects.ribbons.beam('ice', from, target, 0.2, RAY);
  effects.ribbons.beam('sun', from, target, 0.07, RAY);
  splinter(effects, target, 12, GLASS, 0.14);
  effects.sparks.emit({ look: 'sun', at: target, color: '#dcecff', size: 0.9, span: 0.25 });
}

export const kagami: Spell = {
  attack: (effects, { from, points }) => points.forEach((target) => gleam(effects, from, target)),
  power: (effects, { center }) => {
    const mirror = above(center, 2.6);
    effects.sparks.emit({ look: 'sun', at: mirror, color: '#ffffff', size: 2.6, span: TURN });
    effects.ribbons.orbit('sun', above(center, 2), { radius: 1, height: 0.6, spin: 2.5 }, 0.12, 0, 5.5, 0.7);
    effects.several(PANES, (share) => {
      const out = around(share * FULL_TURN, 1, 0);
      effects.ribbons.beam('ice', mirror.clone().add(out), mirror.clone().addScaledVector(out, 2), 0.16, TURN);
    });
    effects.several(20, (share) => effects.sparks.emit({ look: 'shard', at: mirror, velocity: around(share * FULL_TURN, between(2, 3.4), between(-0.6, 1.8)), color: share < 0.25 ? GOLD : pick(GLASS), size: between(0.14, 0.24), span: 0.6, gravity: 3 }));
  },
};
