import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import type { PieceStyle } from '../pieces.ts';
import { around, between, FULL_TURN, middleOf, pick, spread } from './chance.ts';
import { footOf, roadPath } from './ground.ts';
import type { Cast, Spell } from './spell.ts';

const GROUND = -0.1;
const EMBERS = ['#fff0d2', '#ffc58c', '#ff9a62', '#8fb0ff'];
const HAZE = '#c3b8cc';
const EARTH = '#c8b8a4';
const SOIL = ['stone', 'stone', 'stone', 'bone'] as const;

const FLIGHT = 0.22;
const STEP = 0.09;
const SKY = new THREE.Vector3(-3.3, 5.4, -1.6);
const STREAKS = 2;
const STAR = 1;
// colour of the planted star as it cools, and until when
const COOLING = [['#ffe9b4', 0.78], ['#c9b4c4', 0.98], ['#8d84a6', 1.45]] as const;
const OVERLAP = 0.04;

// the radius the power really hits
const AREA = 2.6;
const DARK = 0.3;
const NIGHT = 2.2;
const LEAVING = 0.08;
const TOUCH = 0.52;
const HIT = 0.84;
const END = 2.42;
const LENGTH = 3.25;
const AHEAD = 0.95;
const NOSE = 0.75;
const SLANT = 0.69;
const COURSE = new THREE.Vector3(-0.77, 0, 0.638);
const FAR = 5;
const HEIGHT = 3.9;
const SPREAD = 5;
const HOPS = 3;
// each streak of the tail: how far to the side, how long, its colour
const TAILS = [[0, 3.2, 'lightning'], [-0.42, 1.9, 'coral'], [0.42, 1.9, 'storm'], [-0.22, 2.7, 'ice'], [0.22, 2.7, 'lightning']] as const;
const COMET = 1.05;
const CORE = '#4a3f70';
const CRACKS = '#ffb46a';
const FACETS = ['#ffa04e', '#7a5ce0', '#ff6f5a'];
const BANKS = 58;
const HEAP = 16;
const SHARDS = 11;
const SPIKES = 15;
const RAYS = [-1, -0.45, 0.1, 0.6, 1.1];
const GLINTS = 26;

type Place = (along: number, side?: number) => THREE.Vector3;

const fallen = (share: number): number => share * (0.4 + 0.6 * share);

function streak(effects: Effects, at: THREE.Vector3): void {
  const place = (share: number): THREE.Vector3 => at.clone().addScaledVector(SKY, 1 - fallen(share));
  for (let step = 1; step <= STREAKS; step++) {
    const share = step / STREAKS;
    effects.later(FLIGHT * (share - 0.75 / STREAKS), () => {
      const [head, tail] = [place(share), place(Math.max(0, share - 0.75))];
      effects.crystals.link('lightning', head, tail, 0.13, 0.17);
      effects.ribbons.beam('ice', tail, head, 0.12, 0.16);
    });
  }
}

function plant(effects: Effects, point: THREE.Vector3, i: number): void {
  const foot = footOf(point).add(around(i * 2.4, 0.5, 0));
  const at = foot.clone().setY(0.02);
  const pose = { size: new THREE.Vector3(STAR, STAR, STAR), turn: Math.sin(i * 7) * 0.35, rise: 0 };
  streak(effects, at.clone().setY(0.25));
  COOLING.forEach(([tint, end], step) => {
    const start = COOLING[step - 1]?.[1] ?? 0;
    const span = end - start + (step < COOLING.length - 1 ? OVERLAP : 0);
    const style = step === 0 ? { rise: FLIGHT / span, from: at.clone().add(SKY) } : {};
    effects.later(start, () => effects.pieces.show('star', at, { ...pose, ...style, tint, span, fall: step < COOLING.length - 1 ? 0 : 0.5 }));
  });
  effects.later(FLIGHT, () => {
    effects.streams.run('gouge', [foot], { width: 0.95, span: 1.2, grow: 0.06, fade: 0.3, ragged: 0.5 });
    for (const side of [-1, 1]) effects.crystals.toss('stone', at.clone().add(new THREE.Vector3(side * 0.12, 0.02, 0.2)), new THREE.Vector3(side * 0.9, 1.4, 0.3), between(0.09, 0.13), 1.15);
    effects.sparks.emit({ look: 'sun', at: at.clone().setY(0.35), color: '#ffd9a0', size: 0.6, span: 0.3 });
    effects.sparks.emit({ look: 'dust', at: foot.clone().setY(0.15), velocity: new THREE.Vector3(0, 0.3, 0), color: HAZE, size: 0.42, span: 0.5 });
    effects.several(5, (share) => effects.sparks.emit({ look: 'shard', at: at.clone().setY(0.25), velocity: around(share * FULL_TURN + i, between(1.4, 2.4), between(1.6, 2.8)), color: pick(EMBERS), size: 0.1, span: 0.4, gravity: 8 }));
  });
}

/** The furrow crosses the road at a slant and comes from the top of the screen, as in the film. */
function courseOf(road: Cast['road'], center: THREE.Vector3): THREE.Vector3 {
  const closest = roadPath(road, center, SPREAD).flatMap((run) => run.slice(1).map((to, i) => ({ middle: run[i]!.clone().lerp(to, 0.5), ahead: footOf(to).sub(footOf(run[i]!)).normalize() }))).sort((a, b) => a.middle.distanceTo(center) - b.middle.distanceTo(center))[0];
  const ahead = closest?.ahead ?? new THREE.Vector3(1, 0, 0);
  const courses = [SLANT, -SLANT, Math.PI + SLANT, Math.PI - SLANT].map((turn) => ahead.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn));
  return courses.sort((a, b) => b.dot(COURSE) - a.dot(COURSE))[0]!;
}

/** From the tail of the furrow, 0, to the point of impact, 1: it wanders a little. */
function furrow(impact: THREE.Vector3, course: THREE.Vector3): Place {
  const across = new THREE.Vector3(-course.z, 0, course.x);
  return (along, side = 0) => {
    const drift = 0.2 * Math.sin((along - 1) * 5.6);
    return impact.clone().addScaledVector(course, (along - 1) * LENGTH).addScaledVector(across, drift + side);
  };
}

const wideAt = (along: number): number => THREE.MathUtils.lerp(0.42, 0.84, along);
const passing = (along: number): number => TOUCH + (HIT - TOUCH) * (1 - Math.sqrt(1 - THREE.MathUtils.clamp(along, 0, 1)));

function shove(effects: Effects, from: THREE.Vector3, to: THREE.Vector3, size: number, lift: number, span: number): void {
  const gravity = 11;
  const height = 0.03 + size * 0.5;
  const velocity = to.clone().sub(from).divideScalar((2 * lift) / gravity).setY(lift);
  effects.crystals.toss(pick(SOIL), from.clone().setY(height), velocity, size, span, gravity);
}

/** The ground torn open: earth piles up on both banks and in front of the comet. */
function plough(effects: Effects, place: Place, impact: THREE.Vector3, course: THREE.Vector3): void {
  const path = [0, 0.18, 0.36, 0.54, 0.72, 0.88].map((along) => place(along)).concat(impact.clone().addScaledVector(course, NOSE));
  effects.later(TOUCH, () => effects.streams.run('gouge', path, { width: 1, tip: 2, span: END - TOUCH, grow: HIT - TOUCH, fade: 0.3, ragged: 0.6 }));
  effects.several(BANKS, (share) => {
    const along = 0.03 + 0.95 * share ** 0.7;
    const bank = Math.round(share * BANKS) % 2 ? 1 : -1;
    const wide = wideAt(along);
    const to = place(along + spread(0.04), bank * wide * between(0.72, 1.12));
    const size = (0.06 + 0.16 * Math.random() ** 2) * (0.7 + 0.5 * along);
    effects.later(passing(along), () => shove(effects, place(along, bank * wide * 0.4), to, size, between(1.2, 2.6), END - passing(along) - between(0, 0.25)));
  });
  effects.later(HIT, () => effects.several(HEAP, (share) => {
    const way = course.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, (share - 0.47) * 2.9);
    shove(effects, impact.clone().addScaledVector(way, 0.5), impact.clone().addScaledVector(way, between(0.78, 1)), between(0.1, 0.22), between(1.4, 2.6), END - HIT - between(0, 0.25));
  }));
  effects.several(16, (share) => effects.later(passing(share), () => {
    const bank = Math.round(share * 16) % 2 ? 1 : -1;
    const away = place(share, bank).sub(place(share)).normalize();
    effects.sparks.emit({ look: 'dust', at: place(share, bank * wideAt(share)).setY(0.25), velocity: away.multiplyScalar(between(0.8, 1.4)).setY(0.3), color: pick([HAZE, EARTH]), size: 0.35 + 0.25 * share, span: between(0.45, 0.7) });
  }));
}

/** A dark boulder with glowing cracks: crossed blocks fill a crystal of which only the edges shine. */
function boulder(effects: Effects, at: THREE.Vector3, size: number, turn: number, style: Pick<PieceStyle, 'span' | 'rise' | 'fall' | 'from'>): void {
  for (const shift of [0, 0.8]) effects.pieces.show('block', at.clone().setY(at.y + size * 0.1), { ...style, size: new THREE.Vector3(size * 0.8, size * 0.8, size * 0.74), tint: CORE, turn: turn + shift });
  effects.pieces.show('icecube', at, { ...style, size, tint: CRACKS, turn });
}

function comet(effects: Effects, place: Place, course: THREE.Vector3): void {
  const sky = place(0).addScaledVector(course, -FAR).setY(HEIGHT);
  const across = new THREE.Vector3(-course.z, 0, course.x);
  const hop = (HIT - TOUCH) / HOPS;
  const legs = [{ from: sky, to: place(0).setY(0), start: LEAVING, span: TOUCH - LEAVING }];
  for (let i = 0; i < HOPS; i++) legs.push({ from: place(i / HOPS).setY(0), to: place((i + 1) / HOPS).setY(GROUND), start: TOUCH + hop * i, span: hop });
  legs.forEach(({ from, to, start, span }, leg) => {
    const isFalling = leg === 0;
    const style = { span: span + 0.02, rise: span / (span + 0.02), fall: 0, from };
    const back = (isFalling ? sky.clone().sub(to) : course.clone().negate().setY(0.35)).normalize();
    effects.later(start, () => {
      FACETS.forEach((tint, i) => effects.pieces.show('block', to.clone().addScaledVector(back, -0.3).setY(to.y + 0.06 * i), { ...style, from: from.clone().addScaledVector(back, -0.3), size: new THREE.Vector3(0.92, 0.8, 0.84).multiplyScalar(COMET * (0.95 - i * 0.05)), tint, turn: leg * 0.8 + i * 1.1 }));
      effects.pieces.show('sun', to.clone().addScaledVector(back, 0.2), { ...style, from: from.clone().addScaledVector(back, 0.2), size: COMET * 1.4 });
    });
    const steps = isFalling ? 6 : 1;
    const headAt = (step: number): THREE.Vector3 => to.clone().lerp(from, 1 - fallen(step / steps)).add(new THREE.Vector3(0, COMET / 2, 0));
    for (let step = 1; step <= steps; step++) {
      const head = headAt(step - 0.6);
      const pace = headAt(step).sub(headAt(step - 1)).multiplyScalar(steps / span);
      effects.later(start + (span * (step - 1)) / steps, () => {
        for (const [side, reach, color] of TAILS) {
          const root = head.clone().addScaledVector(across, side);
          effects.crystals.link(color, root, root.clone().addScaledVector(across, side * 1.1).addScaledVector(back, reach * (isFalling ? 1 : 0.6)), 0.15, span / steps + 0.05);
        }
        effects.several(4, () => effects.sparks.emit({ look: 'flame', at: head.clone().addScaledVector(back, between(0.5, 1.3)).add(new THREE.Vector3(spread(0.3), spread(0.25), spread(0.3))), velocity: back.clone().multiplyScalar(2.4), size: between(0.18, 0.3), span: between(0.14, 0.24) }));
        effects.sparks.emit({ look: 'sun', at: headAt(step - 1).add(new THREE.Vector3(0, 0.6, 0.5)), velocity: pace, color: '#ffb469', size: COMET * 0.8, span: span / steps + 0.06 });
        effects.sparks.emit({ look: 'shard', at: head, velocity: back.clone().multiplyScalar(3).add(new THREE.Vector3(spread(1.2), spread(0.8), spread(1.2))), color: pick(EMBERS), size: 0.13, span: 0.45 });
      });
    }
  });
}

/** What the impact throws ahead: rays of light on the ground and shards of star that stay planted. */
function shatter(effects: Effects, center: THREE.Vector3, impact: THREE.Vector3, course: THREE.Vector3): void {
  const thrown = (angle: number, reach: number): THREE.Vector3 => {
    const at = impact.clone().addScaledVector(course.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, angle), reach);
    return center.clone().add(at.sub(center).clampLength(0, AREA - 0.05));
  };
  RAYS.forEach((angle, i) => effects.ribbons.beam(i % 2 ? 'ice' : 'comet', thrown(angle, 0.9).setY(0.06), thrown(angle, 2).setY(0.06), 0.07, 0.5));
  for (let i = 0; i < SHARDS; i++) {
    const at = thrown(((i + 0.5) / SHARDS - 0.5) * 2.4 + spread(0.1), between(1.35, 2.1)).setY(GROUND);
    const size = between(0.4, 0.6);
    const pose = { size: new THREE.Vector3(size, size * 1.7, size * 1.3), turn: spread(0.7) };
    const flight = between(0.18, 0.34);
    const dimming = 0.95 - HIT * 0.4 + (i % 5) * 0.05;
    const [bright, dull] = i % 2 ? ['#ffe9b4', '#a79cc8'] : ['#b4ccff', '#7f93d6'];
    effects.pieces.show('star', at, { ...pose, tint: bright, span: dimming + OVERLAP, rise: flight / (dimming + OVERLAP), fall: 0, from: impact.clone().setY(0.2) });
    effects.later(dimming, () => effects.pieces.show('star', at, { ...pose, tint: dull, span: END - HIT - dimming - (i % 7) * 0.04, rise: 0, fall: 0.35 }));
  }
  for (let i = 0; i < SPIKES; i++) {
    const angle = ((i + 0.5) / SPIKES - 0.5) * 2.4;
    const reach = between(1.1, 1.6);
    const tall = between(0.55, 1);
    effects.later(0.03 + reach * 0.06, () => effects.crystals.sprout(i % 2 ? 'ice' : 'storm', thrown(angle, reach).setY(-0.05), thrown(angle, reach + tall).setY(tall * 0.75), between(0.08, 0.13), END - HIT - 0.4 + (i % 5) * 0.05));
  }
}

function crash(effects: Effects, center: THREE.Vector3, impact: THREE.Vector3, course: THREE.Vector3): void {
  effects.quake(center, AREA, 0.6);
  boulder(effects, impact.clone().setY(GROUND), 0.95, 0.5, { span: END - HIT - 0.02, rise: 0, fall: 0.2 });
  effects.sparks.emit({ look: 'sun', at: impact.clone().setY(0.6), color: '#ffb27a', size: 1.5, span: 0.3 });
  effects.several(12, (share) => effects.sparks.emit({ look: 'flame', at: impact.clone().setY(0.2), velocity: course.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, (share - 0.5) * 2.6).multiplyScalar(between(1.2, 3)).setY(between(1, 2.6)), size: between(0.18, 0.3), span: between(0.2, 0.36), gravity: 3 }));
  effects.several(16, () => effects.sparks.emit({ look: 'shard', at: impact.clone().setY(0.3), velocity: around(between(0, FULL_TURN), between(1, 3), between(2, 4.5)), color: pick(EMBERS), size: between(0.08, 0.14), span: between(0.5, 0.8), gravity: 9 }));
  shatter(effects, center, impact, course);
}

function night(effects: Effects, center: THREE.Vector3): void {
  effects.dim(DARK, NIGHT);
  effects.several(GLINTS, (share) => effects.later(share * 1.5, () => {
    effects.sparks.emit({ look: 'sun', at: center.clone().add(new THREE.Vector3(spread(5.5), between(0.6, 2.4), spread(4.5))), color: '#eef2ff', size: between(0.12, 0.22), span: between(0.35, 0.6) });
  }));
}

export const ryusei: Spell = {
  attack: (effects, { points }) => points.forEach((point, i) => effects.later(i * STEP, () => plant(effects, point, i))),
  power: (effects, { points, place: met, road }) => {
    const center = points.length > 0 ? middleOf(points) : footOf(met);
    const course = courseOf(road, center);
    const impact = center.clone().addScaledVector(course, AHEAD);
    const place = furrow(impact, course);
    night(effects, center);
    comet(effects, place, course);
    plough(effects, place, impact, course);
    effects.later(passing(0.6), () => effects.rings.burst('dust', center, 1.4, 0.4));
    effects.later(HIT, () => crash(effects, center, impact, course));
    effects.several(10, (share) => effects.later(HIT + 0.3 + share * 0.6, () => effects.sparks.emit({ look: 'dust', at: place(between(0.2, 1), spread(0.3)).setY(0.2), velocity: new THREE.Vector3(spread(0.15), 0.6, spread(0.15)), color: HAZE, size: between(0.25, 0.4), span: 0.7 })));
  },
};
