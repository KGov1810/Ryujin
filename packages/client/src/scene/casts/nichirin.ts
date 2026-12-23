import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { isCalm } from '../motion.ts';
import { around, between, FULL_TURN, middleOf, pick, spread } from './chance.ts';
import { above, footOf } from './ground.ts';
import type { Cast, Road, Spell } from './spell.ts';

const MOLTEN = ['#ffb52a', '#ff8a10'];
const GOLD = '#ffc23a';
const SMOKE = '#5a4a40';

const SUN = 2.4;
const SUN_SEAT = new THREE.Vector3(0, 0.85, -0.85);
const SUN_END = 2.1;
const DUSK = 0.3;
const RISEN = 0.5;
const MOUTH = { ahead: 1.6, high: 1.9 };
const NECK = 2.6;
const RAYS = 12;
const NEAREST = 24;
const FIRST = 0.6;
const FLASH = 1.32;
const STEPS = 5;
const COOLED = 2.35;
// cells a common soldier walks in a second: the rays follow him
const MARCH = 0.8;
const NEIGHBOUR = 1.9;
const MELTED = 16;
const SMOKING = 8;
const BURNT = 1.5;

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

type Prey = (seconds: number) => THREE.Vector3;

/** Where an enemy will be, if he keeps walking along the road. */
function preyOf(road: Road, at: THREE.Vector3): Prey {
  const start = road.toSorted((a, b) => flat(a.at, at) - flat(b.at, at))[0];
  if (!start || flat(start.at, at) > NEIGHBOUR) return () => at.clone();
  return (seconds) => {
    let [cell, left] = [start, MARCH * seconds];
    const place = at.clone();
    while (left > 0) {
      const next = road.find((other) => Math.round(cell.order - other.order) === 1 && flat(cell.at, other.at) < NEIGHBOUR);
      if (!next) break;
      place.addScaledVector(footOf(next.at).sub(footOf(cell.at)), Math.min(1, left));
      [cell, left] = [next, left - 1];
    }
    return place;
  };
}

function melt(effects: Effects, at: THREE.Vector3, width: number, span: number): void {
  const reach = new THREE.Vector3(width * 0.66, 0, 0);
  effects.streams.run('molten', [footOf(at).sub(reach), footOf(at).add(reach)], { width, span, grow: 0.01, fade: 0.02, ragged: 0.35 });
}

function lick(effects: Effects, at: THREE.Vector3, count: number, size: number): void {
  effects.several(count, () => effects.sparks.emit({ look: 'flame', at: footOf(at).add(around(between(0, FULL_TURN), 0.45, at.y * 0.3)), velocity: new THREE.Vector3(spread(0.5), between(0.6, 1.5), 0.2), size: size * between(0.8, 1.2), span: between(0.3, 0.45) }));
}

/** The sun climbs out of the ground behind the dragon and stays whole above it. */
function sunrise(effects: Effects, center: THREE.Vector3): void {
  const seat = footOf(center).add(SUN_SEAT);
  const heart = above(seat, SUN * 0.42);
  effects.pieces.show('sun', seat, { size: SUN, span: SUN_END, from: seat.clone().setY(-SUN), rise: RISEN / SUN_END, fall: 0.14 });
  effects.sparks.emit({ look: 'sun', at: above(seat, 0.1), color: '#ff9a1c', size: SUN * 0.7, span: RISEN });
  effects.later(RISEN * 0.6, () => {
    for (const wait of [0, 0.5, 1]) effects.later(wait, () => effects.sparks.emit({ look: 'sun', at: heart, color: '#ff9a1c', size: SUN * 0.85, span: 0.9 }));
  });
  effects.several(12, (share) => effects.later(0.3 + share * 1.35, () => {
    const angle = between(0, FULL_TURN);
    const rim = new THREE.Vector3(Math.cos(angle) * SUN * 0.4, Math.sin(angle) * SUN * 0.36, 0);
    effects.sparks.emit({ look: 'flame', at: heart.clone().add(rim), velocity: rim.multiplyScalar(0.9).setY(rim.y + 0.7), size: between(0.22, 0.34), span: between(0.35, 0.55) });
  }));
}

function ray(effects: Effects, mouthNow: () => THREE.Vector3, prey: Prey, start: number): void {
  const pace = (FLASH - start) / STEPS;
  for (let step = 0; step <= STEPS; step++) effects.later(start + step * pace, () => {
    const width = 0.16 + 0.2 * (step / STEPS);
    const mouth = mouthNow();
    const target = above(prey(start + step * pace), 0.5);
    effects.ribbons.beam('sun', mouth, target, step === STEPS ? width * 1.5 : width, pace * 2.2);
    if (step % 2 === 0) return;
    effects.ribbons.beam('magma', mouth, target, width * 2, pace * 3);
    if (step === 3) lick(effects, target, 1, 0.38);
  });
}

function ignite(effects: Effects, center: THREE.Vector3, prey: Prey, start: number, rank: number): void {
  const target = above(prey(FLASH), 0.4);
  if (rank < MELTED) effects.later(start, () => melt(effects, prey((start + FLASH) / 2), 1.15, COOLED - start));
  effects.later(FLASH + rank * 0.004, () => {
    lick(effects, target, rank < RAYS ? 2 : 1, 0.36);
    if (rank >= RAYS) return;
    effects.several(1, () => effects.sparks.emit({ look: 'drop', at: target, velocity: new THREE.Vector3(spread(1.8), between(1.4, 2.6), spread(1.8)), color: pick(MOLTEN), size: 0.11, span: 0.5, gravity: 9 }));
    const away = Math.atan2(target.z - center.z, target.x - center.x);
    const foot = footOf(target);
    effects.streams.run('molten', [0.2, BURNT].map((far) => foot.clone().add(around(away, far, 0))), { width: 0.72, tip: 0.4, span: COOLED - FLASH, grow: 0.14, fade: 0.02, ragged: 0.6 });
  });
  if (rank < SMOKING) effects.later(FLASH + 0.3 + (rank % 5) * 0.05, () => effects.several(1, () => effects.sparks.emit({ look: 'smoke', at: above(target, 0.4), velocity: new THREE.Vector3(spread(0.3), 0.9, 0), color: SMOKE, size: 0.5, span: 0.6 })));
}

// he never stops attacking, so his last attack tells where his mouth is
const mouths = new WeakMap<Effects, THREE.Vector3>();

function mouthOf(effects: Effects, { center }: Cast, targets: readonly THREE.Vector3[]): THREE.Vector3 {
  const last = mouths.get(effects);
  if (last && flat(last, center) < NECK) return last;
  const ahead = targets.length > 0 ? footOf(middleOf(targets)).sub(footOf(center)) : new THREE.Vector3(0, 0, 1);
  if (ahead.length() < 0.1) ahead.set(0, 0, 1);
  return footOf(center).addScaledVector(ahead.normalize(), MOUTH.ahead).setY(center.y + MOUTH.high);
}

export const nichirin: Spell = {
  attack: (effects, { from, points: [to], heat }) => {
    mouths.set(effects, from.clone());
    const width = 0.3 + heat * 0.34;
    effects.ribbons.beam('magma', from, to, width * 2.1, 0.45);
    for (const wait of [0, 0.1]) effects.later(wait, () => effects.ribbons.beam('sun', from, to, width, 0.4));
    melt(effects, to, 0.85 + heat * 0.6, 0.85);
    effects.sparks.emit({ look: 'sun', at: from, color: GOLD, size: 0.4 + heat * 0.25, span: 0.35 });
    lick(effects, to, 3, 0.2 + heat * 0.12);
    effects.several(2, () => effects.sparks.emit({ look: 'drop', at: to, velocity: new THREE.Vector3(spread(1.6), between(1.6, 2.8), spread(1.6)), color: pick(MOLTEN), size: 0.09, span: 0.5, gravity: 9 }));
  },
  power: (effects, cast) => {
    const { center, points, road } = cast;
    const targets = points.toSorted((a, b) => flat(a, center) - flat(b, center));
    const near = targets.slice(0, NEAREST);
    const aimed = near.filter((_, i) => near.length <= RAYS || Math.floor((i * RAYS) / near.length) !== Math.floor(((i - 1) * RAYS) / near.length));
    const others = targets.filter((target) => !aimed.includes(target));
    const mouthNow = (): THREE.Vector3 => mouthOf(effects, cast, aimed);
    effects.dim(DUSK, SUN_END);
    sunrise(effects, center);
    effects.later(FIRST - 0.15, () => {
      for (const wait of isCalm() ? [0] : [0, 0.25, 0.5, 0.75]) effects.later(wait, () => effects.sparks.emit({ look: 'sun', at: mouthNow(), color: GOLD, size: 0.7 + wait * 0.3, span: 0.5 }));
    });
    aimed.forEach((target, i) => ray(effects, mouthNow, preyOf(road, target), FIRST + (i % 5) * 0.05));
    [...aimed, ...others].forEach((target, i) => ignite(effects, center, preyOf(road, target), i < aimed.length ? FIRST + (i % 5) * 0.05 + 0.05 : FLASH, i));
  },
};
