import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { isCalm } from '../motion.ts';
import { WHIP_HIT } from '../ribbons.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { footOf, QUARTER } from './ground.ts';
import type { Spell } from './spell.ts';

const DROPS = ['#3b8c66', '#2c8059', '#68b48b', '#d9b566'];
const PALE = '#e4e8cb';

const MOUTH = { still: 1.49, firing: 0.94, reach: 0.78 };
const SMALLEST = 0.5;
const LAST = 1.08;
const GIRTH = 0.13;
const LENGTH = 2.1;
const TONGUES = [[0, 1.35, 0.4], [0.5, 1, 0.34], [-0.6, 0.85, 0.36]] as const;

const GOLDEN = 2.4;
const REACH = 1.2;
const HOLD = 3;
const SLID = (0.4 + 0.6 / HOLD) / HOLD;
const LEAP = 0.75;
const LAYERS = [0, 2.1, 4.2];

interface Shed {
  strips: number;
  born: number;
  split: number;
  torn: number;
  flight: number;
  gone: number;
  swell: number;
  leap: number;
}

const MOLT: Shed = { strips: 20, born: 0.08, split: 0.28, torn: 0.3, flight: 0.5, gone: 2.42, swell: 0.35, leap: 1 };
const GROWTH: Shed = { strips: 10, born: 0.03, split: 0.12, torn: 0.16, flight: 0.36, gone: 1, swell: 0, leap: 0 };
const STRIKE = 1.2;

function peelOff(effects: Effects, center: THREE.Vector3, size: number, { strips, born, split, torn, flight, gone, swell, leap }: Shed): void {
  const foot = footOf(center);
  for (let i = 0; i < strips; i++) {
    const share = i / (strips - 1);
    const bearing = i * GOLDEN + spread(0.2);
    const isCoil = share > 0.4;
    const start = born * (1 - share);
    const loose = split + torn * share;
    const big = size * (isCoil ? between(0.75, 1.1) : between(0.55, 0.8));
    const worn = (seconds: number, side: number): THREE.Vector3 => {
      const rage = Math.sin(Math.min(1, seconds / LEAP) * Math.PI);
      const wide = 1 + swell * rage;
      const place = around(side, isCoil ? 0.36 : 0.12, isCoil ? 0.72 - share * 0.5 : 1.55 - share * 2).multiplyScalar(size * wide);
      return place.add(around(side - QUARTER, big * 0.4, leap * rage)).add(foot);
    };
    const shape = new THREE.Vector3(big * between(0.7, 1), big * 0.55, big);
    if (!isCalm()) for (const side of LAYERS) effects.later(start, () => {
      const first = worn(start, bearing + side);
      const drift = worn(loose, bearing + side).sub(first).divideScalar(SLID);
      effects.pieces.show('peel', first.clone().add(drift).setY(first.y + drift.y + 0.2), { size: shape, span: loose - start + 0.04, turn: QUARTER - bearing - side, rise: HOLD, fall: 0.1, from: first });
    });
    effects.later(loose, () => {
      const span = gone - loose - 0.06 * (i % 3);
      const at = foot.clone().add(around(bearing + spread(0.4), REACH * size * (i % 4 ? between(0.85, 1) : 0.6), 0.04 + 0.012 * (i % 5)));
      effects.pieces.show('peel', at, { size: shape, span, turn: QUARTER - bearing + spread(1.3), rise: flight / span, fall: 0.3 / span, from: worn(loose, bearing) });
    });
  }
}

function shake(effects: Effects, center: THREE.Vector3, size: number, wait: number, count: number): void {
  const foot = footOf(center);
  effects.several(count / 2, (share) => effects.sparks.emit({ look: 'dust', at: foot.clone().add(around(share * FULL_TURN, 0.5 * size, between(0.2, 1.2) * size)), velocity: around(share * FULL_TURN, 0.5 * size, 0.3), color: PALE, size: between(0.25, 0.4) * size, span: between(0.6, 0.9) }));
  effects.later(wait, () => effects.several(count, (share) => effects.sparks.emit({ look: 'drop', at: foot.clone().add(around(share * FULL_TURN, 0.4 * size, between(0.8, 1.9) * size)), velocity: around(share * FULL_TURN, between(1.2, 2.8) * size, between(1, 3)), color: pick(DROPS), size: between(0.05, 0.09), span: between(0.45, 0.7), gravity: 9 })));
}

function lash(effects: Effects, from: THREE.Vector3, target: THREE.Vector3, size: number): void {
  const girth = GIRTH * (size / LAST) ** 1.5;
  const root = from.clone().sub(target);
  root.setLength(Math.max(root.length(), LENGTH * (size / LAST))).add(target);
  effects.ribbons.whip(root, target, girth, between(0, FULL_TURN), 0.6);
  effects.later(WHIP_HIT, () => {
    const heading = Math.atan2(target.z - from.z, target.x - from.x);
    const foot = footOf(target);
    for (const [side, far, width] of TONGUES) {
      const turn = heading + side + spread(0.15);
      effects.streams.run('jade', [foot.clone().add(around(turn, -0.15 * size, 0)), foot.clone().add(around(turn, far * size * between(0.8, 1), 0))], { width: width * size, tip: width * size * 0.5, span: 0.85, grow: 0.08, fade: 0.45, ragged: 0.6 });
    }
    effects.several(18, () => effects.sparks.emit({ look: 'drop', at: target, velocity: around(heading + spread(1.7), between(0.8, 3.2) * Math.sqrt(size), between(1.4, 3.6)), color: pick(DROPS), size: between(0.05, 0.1) * Math.sqrt(size), span: between(0.35, 0.6), gravity: 9 }));
  });
}

export function hatch(effects: Effects, center: THREE.Vector3, size: number): void {
  peelOff(effects, center, size, GROWTH);
  shake(effects, center, size, GROWTH.split, 10);
}

export const tatsuko: Spell = {
  attack: (effects, { from, center, points }) => {
    const size = THREE.MathUtils.clamp((from.y - center.y) / MOUTH[isCalm() ? 'still' : 'firing'], SMALLEST, LAST);
    for (const target of points) lash(effects, from, target, size);
  },
  power: (effects, { center, walks: [walk], points }) => {
    peelOff(effects, center, LAST, MOLT);
    shake(effects, center, LAST, MOLT.split, 26);
    if (points.length > 0 && walk) effects.later(STRIKE, () => {
      const target = walk(STRIKE + WHIP_HIT);
      target.setY(target.y + 0.4);
      const ahead = footOf(target).sub(footOf(center)).setLength(MOUTH.reach * LAST);
      lash(effects, footOf(center).add(ahead).setY(center.y + MOUTH.still * LAST), target, LAST);
    });
  },
};
