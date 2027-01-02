import * as THREE from 'three';
import { seatOf } from '../caps.ts';
import type { Effects } from '../effects.ts';
import { isCalm } from '../motion.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, CHEST, footOf, MANY } from './ground.ts';
import type { Cast, Spell } from './spell.ts';

const DUSTS = ['#dca95c', '#e6c487', '#cf9a48'];
const SPORES = ['#d09a48', '#e0bd80', '#b07a38'];
const FLAKE = '#dca95c';
const FLESH = ['#ecd9b4', '#d2a768', '#c79a63'];
const SKIN = '#a8483a';
const WIND = new THREE.Vector3(0.5, 0, 0.17);

const FLIGHT = 0.14;
const TRAIL = 0.05;
const BREAST = 0.35;

const ASIDE = -0.15;
const DRAWN = { ahead: 0.1, height: 0.45 };
const PUMP = { ahead: 1, height: 0.25, size: 1.3, span: 0.11 };
const CROUCH = { ahead: 0.1, height: 0.35 };
const REAR = { ahead: -0.3, height: 1.72, size: 1.62, span: 0.62, tilt: { from: -0.38, to: -0.9 }, rise: 0.36, fall: 0.3 };
const CREST = { ahead: -0.85, height: 2.35 };
const COPIED = { ahead: 0, height: 1.5 };

const SHAKE = 0.08;
const GUSTS = 4;
const GUST = 0.11;
const FLAKES = 110;
const BURST = 0.35;
const FALL = 1.2;
const REACHED = 0.8;
const CLUSTERS = 13;
const SPOTS = 70;
const GOLDEN_ANGLE = 2.4;
const ROAD_ROOM = 1.35;
const DRAGON_ROOM = 1.5;
const APART = 1.75;
const CLUSTER = [[0, 0, 1.05], [0.8, 2.7, 0.7], [0.72, -0.9, 0.52], [0.78, 0.9, 0.62]] as const;
const SPROUTED = 0.72;
const WITHERED = 2.3;

const TOP = new THREE.Vector3(0, 1.49, -0.72);
const POP = 0.07;
const CHAIN = 400;
const ALONE = 2;
let chain = { count: 0, last: -CHAIN };

const flatGap = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

function dust(effects: Effects, at: THREE.Vector3, velocity: THREE.Vector3, size: number, span: number): void {
  effects.sparks.emit({ look: 'dust', at, velocity, color: pick(DUSTS), size, span });
}

function spore(effects: Effects, at: THREE.Vector3, velocity: THREE.Vector3, size: number, span: number, gravity: number): void {
  effects.sparks.emit({ look: 'petal', at, velocity, color: pick(SPORES), size, span, gravity });
}

function cloud(effects: Effects, at: THREE.Vector3, puffs: number, spores: number, pace: number): void {
  effects.several(puffs, (share) => {
    const way = around(share * FULL_TURN + spread(0.4), pace * between(0.3, 0.8), between(0, 0.5));
    dust(effects, at.clone().addScaledVector(way, 0.25), way.add(WIND), between(0.4, 0.62), between(0.4, 0.6));
  });
  effects.several(spores, (share) => spore(effects, at.clone().setY(at.y + spread(0.25)), around(share * FULL_TURN + spread(0.5), pace * between(0.6, 1.6), between(0.8, 2.4)), between(0.06, 0.09), between(0.45, 0.65), 7));
}

interface Spot {
  ahead: number;
  height: number;
}

const headingOf = (center: THREE.Vector3, toward: THREE.Vector3): number => Math.atan2(toward.x - center.x, toward.z - center.z);
const onBody = (center: THREE.Vector3, heading: number, { ahead, height }: Spot): THREE.Vector3 => new THREE.Vector3(ASIDE, height, ahead).applyAxisAngle(THREE.Object3D.DEFAULT_UP, heading).add(center);

function gardens({ center, radius, road, dragons }: Cast): THREE.Vector3[][] {
  const isFree = (at: THREE.Vector3): boolean => flatGap(at, center) < radius && road.every((cell) => flatGap(cell.at, at) > ROAD_ROOM) && dragons.every((dragon) => flatGap(dragon, at) > DRAGON_ROOM);
  const start = between(0, FULL_TURN);
  const hearts: THREE.Vector3[] = [];
  for (let i = 0; i < SPOTS && hearts.length < CLUSTERS; i++) {
    const at = footOf(center).add(around(start + i * GOLDEN_ANGLE, radius * 0.92 * Math.sqrt((i + 1) / SPOTS), 0));
    if (isFree(at) && hearts.every((heart) => flatGap(heart, at) > APART)) hearts.push(at);
  }
  return hearts.map((heart) => {
    const turn = spread(0.7);
    return CLUSTER.map(([reach, angle]) => heart.clone().add(around(angle + turn, reach, 0))).filter(isFree);
  });
}

function sprout(effects: Effects, at: THREE.Vector3, size: number, start: number): void {
  effects.later(start, () => {
    const span = WITHERED + spread(0.1) - start;
    effects.pieces.show('redcap', at, { size: new THREE.Vector3(size, size * between(0.9, 1.15), size), span, turn: between(0, FULL_TURN), rise: 0.26 / span, fall: 0.22 / span, sway: 0.05, ...(!isCalm() && { tilt: { from: 0, to: 0.6, start: 1 - 0.25 / span, end: 1 } }) });
  });
}

function shake(effects: Effects, { center, radius }: Cast, crest: THREE.Vector3, beds: readonly THREE.Vector3[]): void {
  effects.several(FLAKES, (share) => {
    const i = Math.round(share * FLAKES);
    const bed = i % 2 === 0 && beds.length > 0 ? pick(beds).clone().add(around(between(0, FULL_TURN), 0.4, 0)) : footOf(center).add(around(between(0, FULL_TURN), radius * Math.sqrt(between(0.05, 0.95)), 0));
    const at = crest.clone().add(around(between(0, FULL_TURN), 0.5, 0));
    const height = crest.clone().lerp(bed, 0.8).setY(between(1.2, 2.4));
    const fall = between(0.5, 1.1);
    const isPuff = i % 5 < 2;
    const size = isPuff ? between(0.18, 0.28) : between(0.08, 0.12);
    const flake = (from: THREE.Vector3, to: THREE.Vector3, span: number, gravity: number): void => {
      const velocity = to.clone().sub(from).divideScalar(span).setY((to.y - from.y) / span + (gravity * span) / 2);
      if (isPuff) effects.sparks.emit({ look: 'dust', at: from, velocity, color: FLAKE, size, span, gravity });
      else spore(effects, from, velocity, size, span, gravity);
    };
    effects.later(SHAKE + GUST * (i % GUSTS), () => {
      flake(at, height, BURST, 0);
      effects.later(BURST, () => flake(height, bed, fall, FALL));
    });
  });
  effects.several(20, (share) => effects.later(SHAKE + GUST * (Math.round(share * 20) % GUSTS), () => {
    const way = around(share * FULL_TURN * GUSTS + spread(0.5), between(0.9, 2), between(0, 0.5));
    dust(effects, crest.clone().addScaledVector(way, 0.3), way.add(WIND), between(0.45, 0.7), between(0.5, 0.75));
  }));
}

function shred(effects: Effects, at: THREE.Vector3, peels: number, scraps: number): void {
  effects.several(peels, (share) => {
    const fallen = footOf(at).add(around(share * FULL_TURN + spread(0.6), between(0.7, 1.3), 0.08));
    effects.pieces.show('peel', fallen, { size: new THREE.Vector3(0.66, 0.5, 0.36), span: between(0.65, 0.8), from: at, turn: between(0, FULL_TURN), tint: SKIN, rise: 0.55, fall: 0.25 });
  });
  effects.several(scraps, (share) => effects.sparks.emit({ look: 'petal', at, velocity: around(share * FULL_TURN + spread(0.5), between(0.9, 1.9), between(1.6, 3)), color: pick(FLESH), size: between(0.11, 0.17), span: between(0.55, 0.75), gravity: 8 }));
}

export function burstSpores(effects: Effects, at: THREE.Vector3): void {
  const now = performance.now();
  chain = { count: now - chain.last < CHAIN ? chain.count + 1 : 1, last: now };
  const isAlone = chain.count <= ALONE;
  for (let i = 0; i < (isAlone ? 3 : 1); i++) {
    const { at: foot, way, size } = seatOf(i, at.clone().add(TOP), 1);
    const wait = POP * (i + 1);
    effects.pieces.show('redcap', foot, { size: new THREE.Vector3(size * 1.5, size * 1.15, size * 1.5), span: wait, way, rise: 0.01, fall: 0.01 });
    effects.later(wait, () => {
      const heart = foot.clone().add(new THREE.Vector3(0, size * 0.7, 0).applyQuaternion(way));
      cloud(effects, heart, isAlone ? 6 : 3, isAlone ? 5 : 4, 1.3);
      shred(effects, heart, isAlone ? 3 : 2, isAlone ? 6 : 4);
    });
  }
}

export const kinoko: Spell = {
  attack: (effects, { from, center, points: [target], walks: [walk], copied }) => {
    if (!copied && !isCalm()) effects.pieces.show('redcap', onBody(center, headingOf(center, target), PUMP), { size: PUMP.size, span: PUMP.span, from: onBody(center, headingOf(center, target), DRAWN), rise: 0.5, fall: 0.25 });
    const at = above(walk ? walk(FLIGHT) : target, BREAST);
    const way = at.clone().sub(from).divideScalar(FLIGHT);
    effects.several(6, (share) => effects.later(share * TRAIL, () => {
      const aside = new THREE.Vector3(spread(1), spread(0.8), spread(1));
      dust(effects, from.clone(), way.clone().add(aside), between(0.4, 0.55), FLIGHT * 1.2);
      spore(effects, from.clone(), way.clone().add(aside.multiplyScalar(1.6)), between(0.06, 0.09), FLIGHT, 0);
    }));
    effects.later(FLIGHT, () => cloud(effects, at, 9, 16, 0.9));
  },
  power: (effects, cast) => {
    const { center, points, walks, copied } = cast;
    const heading = headingOf(center, points[0] ?? center);
    if (!copied && !isCalm()) {
      const { size, span, tilt, rise, fall } = REAR;
      effects.pieces.show('redcap', onBody(center, heading, REAR), { size, span, tilt, rise, fall, turn: heading, from: onBody(center, heading, CROUCH) });
    }
    const beds = gardens(cast);
    shake(effects, cast, onBody(center, heading, copied ? COPIED : CREST), beds.flat());
    beds.forEach((bed, n) => bed.forEach((at, k) => sprout(effects, at, CLUSTER[k]![2] * between(0.9, 1.15), SPROUTED + 0.045 * n + 0.07 * k)));
    points.forEach((point, i) => effects.later(REACHED, () => cloud(effects, above(walks[i]?.(REACHED) ?? point, CHEST), points.length > MANY ? 1 : 2, points.length > MANY ? 1 : 4, 0.6)));
  },
};
