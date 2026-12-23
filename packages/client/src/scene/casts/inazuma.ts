import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, middleOf, pick, spread } from './chance.ts';
import { footOf, SIGHT, splinter } from './ground.ts';
import type { Cast, Spell } from './spell.ts';

const GOLD = ['#fff0a8', '#ffd23c', '#ffab08'];
const ARCS = ['#fffdf0', '#39c8ff', '#ffc22a'];
const CLOUDS = ['#54452f', '#3f362b', '#695538'];
const FRINGE = '#8d7a58';
const LIT = ['#ffc23a', '#ffa62a'];
const GLOW = '#e0701a';
const STONES = ['stone', 'rock'] as const;

const HOP = 0.06;
const HOP_SPAN = 0.42;
const HOP_LENGTH = 0.6;
const HOP_SWAY = 0.4;

const STRIKES = 20;
const FIRST = 0.35;
const BUILD = 1.05;
const QUICKENING = 0.62;
const FINAL = 1.65;
const COOLED = 2.4;
const STRIKE_SPAN = 0.32;
const FINAL_SPAN = 0.5;
// the camera leans, so a bolt that comes from far behind its target looks taller
const SKY = new THREE.Vector3(0, 3.4, -2.8);
const BANK = { width: 6.6, away: -2.4, height: 3.1 };
const TREMOR = 0.3;
const DUSK = 0.33;
const DUSK_SPAN = 2.3;
const SOOTED = 14;
const CROWD = 1.6;

interface Bolt {
  width: number;
  steps: number;
  sway: number;
  span: number;
  halo?: boolean;
  heart?: boolean;
}

/** A zigzag of thick faceted gold shards, forking at its first bends. */
function bolt(effects: Effects, from: THREE.Vector3, to: THREE.Vector3, { width, steps, sway, span, halo = true, heart = false }: Bolt, forks: number): void {
  const side = to.clone().sub(from).cross(SIGHT).normalize();
  let hand = pick([-1, 1]);
  let previous = from;
  for (let step = 1; step <= steps; step++) {
    const next = from.clone().lerp(to, step / steps);
    if (step < steps) next.addScaledVector(side, hand * sway * between(0.5, 1.2));
    hand = -hand;
    const reach = next.clone().sub(previous);
    const thick = width * (1.15 - (0.4 * step) / steps);
    effects.crystals.link('storm', previous.clone().addScaledVector(reach, -0.12), next.clone().addScaledVector(reach, step < steps ? 0.2 : 0), thick, span);
    if (halo) effects.ribbons.beam('sun', previous, next, thick * 2, span * 0.9);
    if (heart) {
      const forward = SIGHT.clone().multiplyScalar(thick * 1.1);
      effects.ribbons.beam('wind', previous.clone().add(forward), next.clone().add(forward), thick * 0.6, span * 0.8);
    }
    if (step <= forks) {
      const branch = next.clone().addScaledVector(side, -hand * width * between(1.5, 2.5)).addScaledVector(reach, 0.45);
      effects.crystals.link('storm', next, branch, width * 0.45, span);
    }
    previous = next;
  }
}

/** Small arcs crawling around an enemy. */
function crackle(effects: Effects, at: THREE.Vector3, count: number): void {
  effects.several(count, () => {
    const angle = between(0, FULL_TURN);
    const spot = footOf(at).add(around(angle, between(0.26, 0.44), between(0.15, 1)));
    const velocity = around(angle + FULL_TURN / 4, between(0.3, 0.9), spread(0.9));
    effects.sparks.emit({ look: 'shard', at: spot, velocity, color: pick(ARCS), size: between(0.07, 0.12), span: between(0.14, 0.28) });
  });
}

/** A branching burn: white-gold where the bolt lands, then cooling to soot. */
function burn(effects: Effects, at: THREE.Vector3, radius: number, soot = 0): void {
  if (soot > 0) effects.rings.burst('stone', footOf(at), radius * 1.1, soot, 0, 'roots');
  effects.rings.burst('storm', footOf(at), radius, 0.6, 0, 'roots');
}

function glow(effects: Effects, at: THREE.Vector3, size: number, span: number): void {
  effects.sparks.emit({ look: 'sun', at: footOf(at).setY(size * 0.5), color: GLOW, size, span });
}

function smoulder(effects: Effects, at: THREE.Vector3, wait: number): void {
  effects.later(wait, () => effects.several(1, () => effects.sparks.emit({ look: 'smoke', at: at.clone().setY(at.y + 0.5), velocity: new THREE.Vector3(spread(0.2), 0.7, spread(0.2)), color: '#6b5a44', size: 0.32, span: 0.75 })));
}

function chain(effects: Effects, from: THREE.Vector3, points: readonly THREE.Vector3[]): void {
  crackle(effects, from.clone().setY(from.y - 1.4), 3);
  const hop = (end: THREE.Vector3, i: number): void => {
    const start = i === 0 ? from : points[i - 1]!;
    const steps = THREE.MathUtils.clamp(Math.ceil(start.distanceTo(end) / HOP_LENGTH), 3, i === 0 ? 5 : 4);
    bolt(effects, start, end, { width: i === 0 ? 0.2 : 0.17, steps, sway: HOP_SWAY, span: HOP_SPAN }, i === 0 ? 2 : 0);
    burn(effects, end, 0.85, i < Math.min(points.length, 5 - points.length) ? 1.1 : 0);
    glow(effects, end, 0.8, 0.3);
    crackle(effects, end, 4);
    smoulder(effects, end, 0.3);
  };
  points.forEach((end, i) => (i === 0 ? hop(end, i) : effects.later(i * HOP, () => hop(end, i))));
}

/** A ragged storm bank rolls in behind the dragon: dark on top, paler below. */
function overcast(effects: Effects, center: THREE.Vector3): void {
  effects.several(32, (share) => {
    const across = (share * 13 + spread(0.03)) % 1;
    const middle = 1 - Math.abs(across - 0.5) * 2;
    const isLow = share > 0.7;
    const at = footOf(center).add(new THREE.Vector3((across - 0.5) * BANK.width, BANK.height + (isLow ? -0.35 : between(0, 0.4)), BANK.away - 0.35 * Math.sin(across * 17) + spread(0.3)));
    const size = isLow ? between(0.35, 0.55) : between(0.5, 0.75) + middle * 0.25;
    effects.later(0.08 + (1 - middle) * 0.25, () => effects.sparks.emit({ look: 'dust', at, velocity: new THREE.Vector3(spread(0.15), 0, spread(0.1)), color: isLow ? FRINGE : pick(CLOUDS), size, span: between(1.8, 2) }));
  });
}

function levitate(effects: Effects, center: THREE.Vector3, points: readonly THREE.Vector3[]): void {
  effects.later(0.25, () => effects.several(20, (share) => {
    const near = points.length > 0 ? footOf(points[Math.trunc(share * points.length)]!) : footOf(center);
    const at = near.add(around(between(0, FULL_TURN), between(0.45, 1.3), 0));
    const flight = between(1.3, 1.6);
    const gravity = (8 * between(0.3, 0.9)) / flight ** 2;
    effects.crystals.toss(pick(STONES), at, new THREE.Vector3(spread(0.1), (gravity * flight) / 2, spread(0.1)), between(0.06, 0.12), flight + 0.15, gravity);
  }));
}

/** The cloud lights up where a bolt leaves it. */
function kindle(effects: Effects, top: THREE.Vector3, size: number): void {
  effects.several(2, (share) => effects.sparks.emit({ look: 'dust', at: top.clone().setY(top.y + 0.1 - share * 0.2), color: pick(share > 0 ? LIT : CLOUDS), size: size * (share > 0 ? 1 : 1.3), span: share > 0 ? 0.3 : 0.7 }));
}

function strike(effects: Effects, at: THREE.Vector3, width: number, soot: number): void {
  const top = footOf(at).add(SKY).add(new THREE.Vector3(spread(0.8), spread(0.2), 0));
  const isThick = width > 0.2;
  kindle(effects, top, 0.35 + width);
  bolt(effects, top, footOf(at).setY(0.05), { width, steps: 5, sway: 0.4, span: STRIKE_SPAN, halo: isThick, heart: isThick }, isThick ? 2 : 0);
  burn(effects, at, 0.7 + width * 1.5, soot);
  glow(effects, at, 0.6 + width * 1.5, 0.32);
  crackle(effects, at, 2);
  splinter(effects, footOf(at).setY(0.15), 2, GOLD, 0.1);
}

function finale(effects: Effects, { center, radius, points }: Cast): void {
  const home = points.length > 0 ? middleOf(points) : footOf(center);
  const targets = [0, 1, 2].map((i) => (points.length > 2 ? footOf(points[Math.trunc((i * points.length) / 3)]!) : home.clone().add(around((i * FULL_TURN) / 3, CROWD, 0))));
  effects.quake(center, radius, TREMOR);
  targets.forEach((at, i) => {
    const top = at.clone().add(SKY).add(new THREE.Vector3(spread(0.6), 0.3, -0.5));
    kindle(effects, top, 0.65);
    bolt(effects, top, at.clone().setY(0.05), { width: i === 0 ? 0.36 : 0.31, steps: 6, sway: 0.5, span: FINAL_SPAN, heart: true }, 2);
    burn(effects, at, 1.5, COOLED - FINAL);
    glow(effects, at, 1.5, 0.45);
    splinter(effects, at.clone().setY(0.2), 10, GOLD, 0.14);
  });
}

export const inazuma: Spell = {
  attack: (effects, { from, points }) => chain(effects, from, points),
  power: (effects, cast) => {
    const { center, points } = cast;
    overcast(effects, center);
    effects.dim(DUSK, DUSK_SPAN);
    levitate(effects, center, points);
    for (const at of points) effects.later(0.3, () => crackle(effects, at, 2));
    for (let i = 0; i < STRIKES; i++) {
      const aimed = points.length > 0 ? footOf(points[i % points.length]!).add(around(between(0, FULL_TURN), between(0, 0.3), 0)) : footOf(center).add(around(between(0, FULL_TURN), between(1, CROWD * 2), 0));
      const start = FIRST + BUILD * (i / (STRIKES - 1)) ** QUICKENING;
      const isSooty = i < Math.min(SOOTED, Math.max(1, points.length));
      effects.later(start, () => strike(effects, aimed, i % 3 === 0 ? between(0.22, 0.26) : between(0.11, 0.17), isSooty ? COOLED - start - 0.1 : 0));
    }
    effects.later(FINAL, () => finale(effects, cast));
    for (const at of points.slice(0, 12)) smoulder(effects, at, 1.7);
  },
};
