import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { CHEST, footOf, QUARTER, roadPath, toss } from './ground.ts';
import type { Cast, Spell } from './spell.ts';

const DROP = '#1f8fdc';
const BEADS = ['#d9f7ff', '#6fd3f2', '#2f9be0'];
const RAIN = ['#e6f8ff', '#bfe8ff', '#9ad6fb'];

const FLIGHT = 0.18;
// ahead, aside, width: the puddle runs on along the flight of the drop
const PUDDLE = [[0, 0, 0.92], [0.46, 0.08, 0.76], [0.92, -0.08, 0.48], [0.1, 0.42, 0.36], [1.3, 0.16, 0.24]] as const;
const SPLASHED = { reach: 1.4, grow: 0.12, hold: 0.08, ebb: 0.2, fade: 0.5 };
const CROWN = [[-0.95, 0.75], [-0.45, 1.15], [0, 1.4], [0.5, 1.1], [1, 0.7], [2.7, 0.5]] as const;

const CALL = 0.06;
const RAINING = 0.42;
const LAST_DROP = 1.72;
const DUSK = 0.3;
const SLANT = new THREE.Vector3(0.34, 1, 0.1);
const SKY = 5.5;
const FALL = 13;
const FLOODED = { grow: 0.85, hold: 0.45, ebb: 0.78, fade: 2.28 };
const REACH = 0.62;
const ROAD_WIDTH = 2;
// one cell of the road in three overflows into the grass, on one side then on the other
const BANKS = [{ away: 1.5, width: 2.2 }, { away: 1.25, width: 1.7 }, { away: 1.6, width: 2 }];
// bearing, distance in reaches, width
const LONE = [[0.5, 0.9, 1], [2.5, 0.94, 0.85], [4.3, 0.88, 1.1]] as const;
const ASIDE = 1.5;
const MOST = 10;

const gap = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

function burst(effects: Effects, from: THREE.Vector3, target: THREE.Vector3): void {
  const foot = footOf(target);
  const turn = Math.atan2(target.z - from.z, target.x - from.x) + spread(0.3);
  const hand = pick([-1, 1]);
  const at = (ahead: number, aside: number): THREE.Vector3 => foot.clone().add(around(turn, ahead, 0)).add(around(turn + QUARTER, aside * hand, 0));
  effects.spreads.cover('water', PUDDLE.map(([ahead, aside]) => at(ahead, aside)), { from: foot, width: PUDDLE.map(([, , width]) => width), ...SPLASHED });
  for (const [side, far] of CROWN) effects.ribbons.trail('water', target.clone().setY(target.y * 0.7), foot.clone().add(around(turn + side, far, 0.05)), 0.11, between(0, FULL_TURN), 0.3);
  effects.several(12, (share) => {
    const side = (share - 0.5) * FULL_TURN;
    effects.sparks.emit({ look: 'drop', at: target, velocity: around(turn + side + spread(0.2), 1 + 1.6 * Math.cos(side / 2) * between(0.6, 1.2), between(1.6, 3.2)), color: pick(BEADS), size: between(0.06, 0.12), span: between(0.35, 0.45), gravity: 9 });
  });
}

interface Bed {
  cells: THREE.Vector3[];
  width: number[];
}

/** Where the water lies: the road in reach, bays in the grass, a few lone puddles, and the feet of the enemies left aside. */
function bedOf({ center, radius, road, points }: Cast): Bed {
  const home = footOf(center);
  const reach = radius * REACH;
  const bed: Bed = { cells: [], width: [] };
  const lay = (at: THREE.Vector3, width: number): void => {
    bed.cells.push(footOf(at));
    bed.width.push(width);
  };
  let bays = 0;
  for (const run of roadPath(road, center, reach)) run.forEach((cell, i) => {
    lay(cell, ROAD_WIDTH);
    if (i % 3 !== 1) return;
    const [before, after] = [run[i - 1]!, run[i + 1] ?? cell];
    const { away, width } = BANKS[bays % BANKS.length]!;
    const side = new THREE.Vector3(before.z - after.z, 0, after.x - before.x).setLength(bays++ % 2 === 0 ? away : -away);
    const bay = cell.clone().add(side);
    if (gap(bay, home) < reach) lay(bay, width);
  });
  if (bed.cells.length > 0) for (const [bearing, share, width] of LONE) lay(home.clone().add(around(bearing, reach * share, 0)), width);
  for (const at of points.slice(0, MOST)) if (bed.cells.every((cell) => gap(cell, at) > ASIDE)) lay(at, 1.3);
  if (bed.cells.length === 0) lay(home, ROAD_WIDTH);
  return bed;
}

/** Four lashes of water leave the ground, wind up around the dragon and go to fetch the rain. */
function call(effects: Effects, center: THREE.Vector3): void {
  const home = footOf(center);
  for (let i = 0; i < 4; i++) {
    const turn = i * QUARTER + 0.4;
    effects.later(CALL + i * 0.04, () => {
      effects.ribbons.orbit('water', home, { radius: 1.25, height: 1.7, spin: 3.4 }, 0.12, turn, 2, 0.45);
      const start = home.clone().add(around(turn + 1.6, 0.8, 0.9));
      effects.later(0.14, () => effects.ribbons.trail('water', start, start.clone().addScaledVector(SLANT, SKY).add(around(turn, 0.6, 0)), 0.13, turn, 0.42));
    });
  }
}

function rain(effects: Effects, { cells }: Bed): void {
  const over = (): THREE.Vector3 => pick(cells).clone().add(around(between(0, FULL_TURN), between(0, 1.6), 0));
  const during = (share: number): number => RAINING - 0.05 + share * (LAST_DROP - RAINING);
  effects.several(96, (share) => effects.later(during(share), () => {
    const foot = over();
    const tall = between(2.2, 4);
    const low = foot.clone().addScaledVector(SLANT, between(0.1, 3));
    effects.ribbons.beam('wind', low, low.clone().addScaledVector(SLANT, tall), 0.055, 0.36);
  }));
  effects.several(170, (share) => effects.later(during(share), () => {
    const foot = over();
    const span = SKY / FALL;
    effects.sparks.emit({ look: 'drop', at: foot.clone().addScaledVector(SLANT, SKY), velocity: SLANT.clone().multiplyScalar(-FALL), color: pick(RAIN), size: between(0.05, 0.08), span });
    if (share % 0.05 < 0.02) effects.later(span, () => {
      for (const side of [-1, 1]) effects.sparks.emit({ look: 'drop', at: foot.clone().setY(0.08), velocity: new THREE.Vector3(side * between(0.4, 0.8), between(1.2, 1.9), spread(0.4)), color: '#f2fcff', size: 0.055, span: 0.26, gravity: 12 });
    });
  }));
}

/** The stream splits on each enemy, and water runs off its hat. */
function wade(effects: Effects, points: readonly THREE.Vector3[]): void {
  points.slice(0, MOST).forEach((point, i) => {
    const foot = footOf(point);
    for (const wait of [0.75, 1.2]) effects.later(wait + (i % 4) * 0.06, () => effects.ribbons.orbit('water', foot, { radius: 0.62, height: 0.04, spin: 0.9 }, 0.06, i * 1.9, 2.6, 0.55));
    effects.several(4, (share) => effects.later(0.8 + share * 1.1, () => effects.sparks.emit({ look: 'drop', at: point.clone().add(around(between(0, FULL_TURN), 0.33, CHEST)), color: pick(BEADS), size: 0.055, span: 0.4, gravity: 9 })));
  });
}

export const shizuku: Spell = {
  attack: (effects, { from, points: [target] }) => {
    const way = target.clone().sub(from);
    toss(effects, DROP, 0.27, from, target, FLIGHT);
    for (const [size, lag] of [[0.12, 0.1], [0.08, 0.2]] as const) toss(effects, BEADS[2]!, size, from.clone().addScaledVector(way, -lag), target, FLIGHT);
    effects.later(FLIGHT, () => burst(effects, from, target));
  },
  power: (effects, cast) => {
    const bed = bedOf(cast);
    call(effects, cast.center);
    effects.dim(DUSK, 2.1);
    rain(effects, bed);
    wade(effects, cast.points);
    effects.later(RAINING, () => effects.spreads.cover('water', bed.cells, { from: footOf(cast.center), reach: cast.radius, width: bed.width, ...FLOODED }));
  },
};
