import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { footOf, roadPath, splinter } from './ground.ts';
import type { Cast, Road, Shot, Spell } from './spell.ts';

// lengths of the film, scaled to the map: x runs along the march, d is the distance from the middle of the road
const SIZE = 0.6;
const GROUND = -0.1;
const WHITE = '#ffffff';
const AIR = ['#ffffff', '#cfe8fb', '#9ccdf4'];
const STRAW = ['#efdcb2', '#ecd9ae', '#f6ead0'];
const LEAVES = ['#4f8f2c', '#86bf3f', '#d7e46b'];
const BENT = '#fffbd0';

const STRIKE = 0.18;
const SWIFT = 9;
const BLADE_HEIGHT = 0.55;
const RUN_UP = 1.5;
const BEYOND = 1.7;
const BLADE_SPAN = 0.28;
const WAKE_GROW = 0.2;
const WAKE_BEND = [0, 0.22, -0.18, 0.12, -0.1];
const LANES = [{ side: 0, late: 0, size: 1.35 }, { side: 0.9, late: 0.04, size: 1 }, { side: -0.9, late: 0.08, size: 0.9 }];
const CORRIDOR = [[0.45, 0.6], [0.65, -0.65], [0.95, 0.7], [1.15, -0.6]] as const;

const TREMOR = 0.3;
const CALM_AT = 1.95;
const GRASS_END = 2.4;
const TUFTS = 26;
const ENTRY = 7.8;
const SPEED = 13;
const GUST_GROW = 0.45;
const GUST_FADE = 0.4;
const LENGTH = 7;
const LAST = -6.8;
const SWELL = 0.7;
const LIP = 0.075;
const THREAD = 0.055;
const CLEAR_OF_DRAGON = 1.1;
const CLEAR_OF_ROAD = 1.05;
const MARKED = 7;
const DRAWN = { along: 4, across: 2.4 };

// lane, front, start, end, height, width; the road is about 1.4 on each side of 0
const BANDS = [
  [2.1, 6.8, 0.2, 1.45, 0.5, 0.95], [-2, 6.4, 0.26, 1.5, 0.4, 0.95], [3.1, 5.6, 0.36, 1.6, 0.6, 0.75], [-3.1, 4.6, 0.46, 1.75, 0.55, 0.8],
  [0.2, 5.4, 0.5, 1.6, 0.25, 0.6], [2, 1.6, 0.62, 1.95, 0.45, 0.9], [-1.9, 0.6, 0.7, 2.05, 0.4, 1], [3, -0.2, 0.8, 2.1, 0.6, 0.75],
  [-3, -0.4, 0.92, 2.2, 0.5, 0.75], [2.3, 6.6, 1.05, 2.35, 0.5, 0.9], [-2.2, 6.2, 1.14, 2.4, 0.45, 0.9],
] as const;

type Place = (x: number, d: number, height?: number) => THREE.Vector3;

const headingOf = (ahead: THREE.Vector3): number => Math.atan2(-ahead.z, ahead.x);
const isGrass = (road: Road, spot: THREE.Vector3): boolean => road.every(({ at }) => Math.hypot(at.x - spot.x, at.z - spot.z) > CLEAR_OF_ROAD);

/** The road of the film lies on the stretch of road closest to the dragon. */
function layOut({ center, radius, road }: Cast): { place: Place; ahead: THREE.Vector3; spot: THREE.Vector3 } {
  const home = footOf(center);
  const closest = roadPath(road, center, radius).flatMap((run) => run.slice(1).map((to, i) => {
    const [from, end] = [footOf(run[i]!), footOf(to)];
    return { at: new THREE.Line3(from, end).closestPointToPoint(home, true, new THREE.Vector3()), ahead: end.sub(from).normalize() };
  })).sort((a, b) => a.at.distanceTo(home) - b.at.distanceTo(home))[0];
  const ahead = closest?.ahead ?? new THREE.Vector3(1, 0, 0);
  const spot = closest?.at ?? home.clone().add(new THREE.Vector3(0, 0, 2 * SIZE));
  const back = new THREE.Vector3(ahead.z, 0, -ahead.x);
  if (home.clone().sub(spot).dot(back) < 0) back.negate();
  return { ahead, spot, place: (x, d, height = 0) => spot.clone().addScaledVector(ahead, x * SIZE).addScaledVector(back, d * SIZE).setY(height) };
}

function tuft(effects: Effects, at: THREE.Vector3, turn: number, height: number, flat: number, rest: number, end: number): void {
  const foot = at.clone().setY(GROUND);
  const show = (start: number, stop: number, size: THREE.Vector3, rise: number, fall: number, tint: string): void => {
    effects.later(start, () => effects.pieces.show('tuft', foot, { size, span: stop - start, turn, tint, rise: rise / (stop - start), fall: fall / (stop - start) }));
  };
  const upright = new THREE.Vector3(height, height, height);
  show(0, flat, upright, 0.12, 0, WHITE);
  show(flat, rest, new THREE.Vector3(height * 1.7, height * 0.3, height * 0.8), 0.001, 0, BENT);
  show(rest, end, upright, 0.25, 0.3, WHITE);
}

/** A razor-thin sickle lying flat, its bulge towards where it flies; drawn from both horns at once to stay whole. */
function crescent(effects: Effects, at: THREE.Vector3, turn: number, size: number, span: number): void {
  for (const tilt of [0, Math.PI]) effects.ribbons.blade('wind', at, { radius: size, tilt, turn }, size * 0.15, span);
}

function leaves(effects: Effects, at: () => THREE.Vector3, ahead: THREE.Vector3, count: number, pace: number): void {
  effects.several(count, () => {
    const velocity = ahead.clone().multiplyScalar(pace * between(0.6, 1.3)).add(new THREE.Vector3(spread(1), between(0.8, 2.2), spread(1)));
    effects.sparks.emit({ look: 'petal', at: at(), velocity, color: pick(LEAVES), size: between(0.12, 0.2), span: between(0.6, 0.95), gravity: 2.4 });
  });
}

function puffs(effects: Effects, at: (share: number) => THREE.Vector3, ahead: THREE.Vector3, count: number, pace: number, size: number): void {
  effects.several(count, (share) => {
    const velocity = ahead.clone().multiplyScalar(pace * between(0.5, 1)).setY(between(0.2, 0.6));
    effects.sparks.emit({ look: 'dust', at: at(share), velocity, color: pick(STRAW), size: size * between(0.8, 1.3), span: between(0.5, 0.85) });
  });
}

/** Sickles of pressed air, one behind the other, ride a gust through the target and whip the grass down. */
function blade(effects: Effects, { center, points: [target], road, special }: Shot): void {
  const start = footOf(center).lerp(footOf(target), 0.15).setY(BLADE_HEIGHT);
  const aim = footOf(target).sub(footOf(start));
  const reach = aim.length();
  const ahead = aim.normalize();
  const turn = Math.atan2(ahead.z, ahead.x);
  const side = new THREE.Vector3(-ahead.z, 0, ahead.x);
  const along = (distance: number, shift: number): THREE.Vector3 => start.clone().addScaledVector(ahead, distance).addScaledVector(side, shift);
  const runUp = Math.min(reach, RUN_UP);
  const stations = special ? 4 : 5;
  for (const { side: shift, late, size } of LANES.slice(0, special ? 3 : 1)) {
    const wake = (width: number, tip: number, off: number, height: number): void => {
      const path = WAKE_BEND.map((bend, i) => along(((reach + BEYOND) * i) / 4, (shift * i) / 4 + bend + off).setY(height));
      effects.streams.run('wind', path, { width, tip, span: 0.6, grow: WAKE_GROW, fade: 0.3, ragged: 0.3, height: 0.1 });
    };
    effects.later(late, () => {
      wake(0.3, 0.8, 0, 0.1);
      wake(LIP, LIP, 0.32, 0.16);
      if (!special) wake(THREAD, THREAD, -0.5, 0.2);
    });
    for (let i = 0; i < stations; i++) {
      const distance = reach - runUp + ((runUp + BEYOND) * i) / (stations - 1);
      effects.later(late + Math.max(0, STRIKE + (distance - reach) / SWIFT), () => {
        crescent(effects, along(distance, shift), turn, size * (0.85 + (0.3 * i) / stations), BLADE_SPAN);
      });
    }
  }
  CORRIDOR.forEach(([share, shift]) => {
    const at = along(share * reach, shift);
    if (at.distanceTo(footOf(center).setY(at.y)) > CLEAR_OF_DRAGON && isGrass(road, at)) tuft(effects, at, headingOf(ahead), between(0.45, 0.6), STRIKE * share, between(0.6, 0.7), 1.1);
  });
  effects.later(STRIKE, () => {
    effects.rings.mark('gash', footOf(target).addScaledVector(ahead, 0.2), { radius: 0.62, span: 0.9, turn, fill: ['#b3966a', '#cdb487'] });
    splinter(effects, target, 6, AIR, 0.1);
    leaves(effects, () => footOf(target).setY(0.25), ahead, special ? 18 : 14, 2.6);
    puffs(effects, (share) => footOf(target).addScaledVector(ahead, share * 1.3).setY(0.2), ahead, 9, 1.6, 0.42);
  });
}

/** One long torn band of air running back along the road, with its white lip and a loose thread beside it. */
function wave(effects: Effects, place: Place, [lane, front, start, end, height, width]: (typeof BANDS)[number], seed: number): void {
  const back = Math.max(LAST, front - LENGTH);
  const run = (from: number, to: number, side: number, wide: number, tip: number, count: number, late: number): void => {
    const path = Array.from({ length: count }, (_, i) => {
      const x = THREE.MathUtils.lerp(from, to, i / (count - 1));
      return place(x, lane + side + SWELL * Math.sin((x * FULL_TURN) / 6.4 + seed * 0.45), height);
    });
    effects.later(start + late, () => effects.streams.run('wind', path, { width: wide, tip, span: end - start - late, grow: GUST_GROW, fade: GUST_FADE, ragged: 0.3, height: 0.2 }));
  };
  const lip = (width * 0.5) / SIZE;
  run(front, back, 0, width, width * 0.55, 5, 0);
  run(front - 0.3, back + 1, lip, LIP, LIP, 5, 0.02);
  run(front - 1.2, back + 0.4, -lip - 0.35, THREAD, THREAD, 4, 0.08);
}

function meadow(effects: Effects, place: Place, ahead: THREE.Vector3, { center, road }: Cast): void {
  for (let i = 0; i < TUFTS; i++) {
    const x = -6 + (Math.floor(i / 2) * 24) / (TUFTS - 2) + spread(0.3);
    const at = place(x, (i % 2 ? -1 : 1) * between(1.8, 3.4));
    if (at.distanceTo(footOf(center)) < CLEAR_OF_DRAGON || !isGrass(road, at)) continue;
    const arrival = 0.3 + (ENTRY - x) / SPEED;
    tuft(effects, at, headingOf(ahead) + spread(0.3), between(0.4, 0.58), arrival, CALM_AT + between(-0.15, 0.15), GRASS_END);
  }
}

function sweep(effects: Effects, place: Place, ahead: THREE.Vector3): void {
  effects.several(48, (share) => effects.later(0.3 + share * 1.2, () => {
    const at = place(between(-2, 6), between(-2.6, 2.4), between(0.2, 1.1));
    const velocity = ahead.clone().multiplyScalar(-between(3.5, 6)).add(new THREE.Vector3(spread(0.6), between(0.2, 1.2), spread(0.6)));
    effects.sparks.emit({ look: 'petal', at, velocity, color: pick(LEAVES), size: between(0.12, 0.2), span: between(0.55, 0.85), gravity: 1.4 });
  }));
  effects.several(24, (share) => effects.later(0.32 + share * 0.9, () => {
    const at = place(6 - share * 12, spread(0.9), 0.15);
    effects.sparks.emit({ look: 'dust', at, velocity: ahead.clone().multiplyScalar(-between(1.5, 3)).setY(between(0.2, 0.5)), color: pick(STRAW), size: between(0.35, 0.55), span: between(0.55, 0.85) });
  }));
}

/** Enemies swept outside the drawing still get their gust. */
function buffet(effects: Effects, { points }: Cast, spot: THREE.Vector3, ahead: THREE.Vector3): void {
  const outside = points.map(footOf).filter((at) => {
    const reach = at.clone().sub(spot);
    const along = reach.dot(ahead);
    return Math.abs(along) > DRAWN.along || reach.addScaledVector(ahead, -along).length() > DRAWN.across;
  });
  const back = ahead.clone().negate();
  const side = new THREE.Vector3(-ahead.z, 0, ahead.x);
  outside.slice(0, MARKED).forEach((at, i) => effects.later(0.45 + i * 0.05, () => {
    const path = [0.3, -0.2, 0.15].map((bend, k) => at.clone().addScaledVector(back, 0.8 * (k - 1)).addScaledVector(side, bend).setY(0.15));
    effects.streams.run('wind', path, { width: 0.5, tip: 0.3, span: 0.9, grow: 0.2, fade: 0.4, ragged: 0.3 });
    puffs(effects, () => at.clone().add(around(between(0, FULL_TURN), 0.3, 0.15)), back, 3, 1.2, 0.3);
  }));
}

export const hayate: Spell = {
  attack: blade,
  power: (effects, cast) => {
    const { place, ahead, spot } = layOut(cast);
    effects.quake(cast.center, cast.radius, TREMOR);
    effects.dust(cast.center, 1, 6, STRAW[0]!);
    meadow(effects, place, ahead, cast);
    BANDS.forEach((each, i) => wave(effects, place, each, i));
    sweep(effects, place, ahead);
    buffet(effects, cast, spot, ahead);
  },
};
