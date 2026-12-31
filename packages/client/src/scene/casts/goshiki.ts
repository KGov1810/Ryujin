import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import type { RibbonElement } from '../ribbons.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf, MANY, QUARTER, toss } from './ground.ts';
import type { Shot, Spell } from './spell.ts';

type Breath = (effects: Effects, from: THREE.Vector3, points: Shot['points']) => void;

const FROST = ['#e8f7ff', '#a9d8ff'];
const SPARKS = ['#f2ffff', '#8fe6ff', '#ffe36a'];
const VENOM = ['#a844c8', '#c6f04e', '#7a2aa8'];
const AIR = ['#ffffff', '#cfe8fb'];
const RAINBOW = ['#ff5a2a', '#bfe8ff', '#ffe14a', '#a94fd6', '#8fe0b0'];

const FLIGHT = 0.16;
const TONGUES = [[-0.34, 0.75], [0.34, 0.8], [0, 1.15]] as const;
const SPIKES = 6;
const LINKS = 4;
const JAG = 0.3;

const BOWS = ['fire', 'sun', 'venom', 'lightning', 'wind'] as const satisfies readonly RibbonElement[];
const WAIT = 0.09;
const ARCH = 2.6;

const fire: Breath = (effects, from, [target]) => {
  for (const shift of [-0.12, 0.12]) effects.ribbons.trail('fire', from, target, 0.15, shift * 20, 0.34);
  effects.later(FLIGHT, () => {
    const foot = footOf(target);
    for (const [side, height] of TONGUES) effects.ribbons.blade('fire', foot.clone().add(new THREE.Vector3(side, height * 0.5, 0.1)), { radius: height * 0.8, tilt: QUARTER, turn: QUARTER + side }, height * 0.24, 0.6);
    effects.several(8, (share) => effects.sparks.emit({ look: 'flame', at: above(foot, 0.3).add(around(share * FULL_TURN, 0.3, 0)), velocity: around(share * FULL_TURN, 0.6, between(0.9, 1.8)), size: between(0.24, 0.36), span: between(0.4, 0.6) }));
  });
};

const ice: Breath = (effects, from, [target]) => {
  effects.ribbons.beam('ice', from, target, 0.14, 0.28);
  effects.ribbons.cut('ice', from, target, 0.06, 0.1, 0.32);
  effects.later(FLIGHT, () => {
    const foot = footOf(target);
    for (let i = 0; i < SPIKES; i++) {
      const angle = (i / SPIKES) * FULL_TURN + spread(0.2);
      effects.crystals.sprout('ice', foot.clone().add(around(angle, 0.4, 0)), foot.clone().add(around(angle, between(0.75, 1), between(0.65, 1.05))), 0.13, 0.75);
    }
    effects.several(8, (share) => effects.sparks.emit({ look: 'shard', at: target, velocity: around(share * FULL_TURN, between(1, 2.2), between(1, 2)), color: pick(FROST), size: between(0.09, 0.14), span: 0.4, gravity: 4 }));
  });
};

const lightning: Breath = (effects, from, points) => {
  points.slice(0, 3).forEach((target, hop) => effects.later(hop * 0.07, () => {
    const start = points[hop - 1] ?? from;
    let last = start;
    for (let i = 1; i <= LINKS; i++) {
      const next = i === LINKS ? target : start.clone().lerp(target, i / LINKS).add(new THREE.Vector3(spread(JAG), spread(JAG), spread(JAG)));
      effects.crystals.link('lightning', last, next, 0.1, 0.36);
      last = next;
    }
    effects.sparks.emit({ look: 'sun', at: target, color: '#9feaff', size: 0.9, span: 0.25 });
    effects.several(5, (share) => effects.sparks.emit({ look: 'shard', at: target, velocity: around(share * FULL_TURN, between(1.6, 2.8), between(0.6, 1.8)), color: pick(SPARKS), size: between(0.09, 0.14), span: 0.3 }));
  }));
};

const venom: Breath = (effects, from, [target]) => {
  for (const [lag, size] of [[0, 0.3], [0.04, 0.2], [0.08, 0.14]] as const) effects.later(lag, () => toss(effects, VENOM[0]!, size, from, target, FLIGHT));
  effects.ribbons.trail('venom', from, target, 0.07, 1, 0.34);
  effects.later(FLIGHT, () => {
    effects.streams.run('mud', [footOf(target)], { width: 1.1, span: 0.9, grow: 0.12, fade: 0.3, ragged: 0.8 });
    effects.several(9, (share) => effects.sparks.emit({ look: 'drop', at: target, velocity: around(share * FULL_TURN + spread(0.3), between(1, 2.4), between(1.4, 2.8)), color: pick(VENOM), size: between(0.1, 0.16), span: 0.5, gravity: 8 }));
    effects.several(5, (share) => effects.sparks.emit({ look: 'bubble', at: footOf(target).add(around(share * FULL_TURN, 0.45, 0.2)), velocity: new THREE.Vector3(0, between(0.6, 1.1), 0), color: VENOM[1], size: between(0.1, 0.17), span: between(0.5, 0.8) }));
  });
};

const wind: Breath = (effects, from, [target]) => {
  for (const share of [0.35, 0.7]) effects.later(share * FLIGHT, () => effects.ribbons.curl(from.clone().lerp(target, share), 0.4 * share + 0.25, between(1, 5), 0.13, 0.45));
  effects.later(FLIGHT, () => {
    effects.ribbons.curl(target, 1.05, between(1, 5), 0.27, 0.65);
    for (const tilt of [0, Math.PI]) effects.ribbons.blade('wind', target, { radius: 0.95, tilt, turn: between(0, FULL_TURN) }, 0.16, 0.45);
    effects.several(9, (share) => effects.sparks.emit({ look: 'petal', at: target, velocity: around(share * FULL_TURN + 1, between(1.6, 2.8), between(0.6, 1.6)), color: pick(AIR), size: between(0.1, 0.16), span: 0.55, gravity: 2 }));
  });
};

export const breaths = [fire, ice, lightning, venom, wind] as const;

export const goshiki: Spell = {
  attack: (effects, { from, points, breath = 0, mixed = 1 }) => {
    for (let i = 0; i < mixed; i++) effects.later(i * 0.06, () => breaths[(breath + i) % breaths.length]!(effects, from, points));
  },
  power: (effects, { center, radius, points, walks }) => {
    const foot = footOf(center);
    BOWS.forEach((element, i) => effects.later(i * WAIT, () => {
      const reach = radius * (0.95 - 0.11 * i);
      for (const turn of [0, Math.PI]) effects.ribbons.orbit(element, foot, { radius: reach, height: ARCH - 0.3 * i, spin: 3.4 }, 0.3, turn + i * 0.12, 2.3, 1.5);
    }));
    effects.rings.burst('dust', foot, radius, 0.9);
    const isFull = points.length <= MANY;
    points.forEach((point, i) => {
      const wait = 0.35 + 0.5 * (i / points.length);
      effects.later(wait, () => {
        const at = above(walks[i]?.(wait) ?? point, 0.4);
        effects.several(isFull ? 10 : 5, (share) => {
          const color = RAINBOW[Math.floor(share * RAINBOW.length)]!;
          effects.sparks.emit({ look: 'petal', at, velocity: around(share * FULL_TURN, between(1.6, 2.4), between(1, 2.2)), color, size: between(0.2, 0.3), span: between(0.5, 0.8), gravity: 3 });
        });
        if (isFull) BOWS.forEach((element, bow) => effects.ribbons.blade(element, footOf(at).add(around((bow / BOWS.length) * FULL_TURN, 0.35, 0.5)), { radius: 0.75, tilt: QUARTER, turn: (bow / BOWS.length) * FULL_TURN }, 0.16, 0.7));
      });
    });
  },
};
