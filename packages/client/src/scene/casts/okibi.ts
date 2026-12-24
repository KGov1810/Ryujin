import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { above, footOf, QUARTER, roadPath } from './ground.ts';
import type { Cast, Road, Spell } from './spell.ts';

const EMBERS = ['#ffc23a', '#ff8a1e', '#ff5a12'];
const SMOKE = '#54453c';

const BLADE = 0.94;
const CURL = 0.406;
const SUNK = 0.5;
const TALL = 0.75;

// bearing around the aim and length of each tongue of the breath, as in the film
const TONGUES = [[-0.33, 0.85], [0.32, 0.9], [-0.2, 0.98], [0.2, 1], [0, 1.05]] as const;
// share of the way where each wave of the breath starts and ends
const WAVES = [[0, 0.46], [0.3, 0.76], [0.6, 1.04]] as const;
const AFTER = [[-0.31, 0.64, 0.62], [0.04, 0.6, 0.66], [0.32, 0.74, 0.7], [-0.12, 0.84, 0.74]] as const;
// bearing, share of the length and width of the burnt ground
const SCAR = [[0, 0.36, 0.95], [0, 0.52, 1.25], [-0.17, 0.68, 1.15], [0.17, 0.68, 1.15], [-0.26, 0.84, 0.85], [0.26, 0.84, 0.95], [0, 0.8, 0.9], [-0.31, 0.95, 0.55], [0.3, 0.96, 0.6], [-0.33, 1.02, 0.34], [0.32, 1.04, 0.36], [-0.34, 1.06, 0.18], [0.33, 1.09, 0.18], [0.02, 0.94, 0.5], [0.03, 1.02, 0.25]] as const;
const SHORTEST = 2.6;
const BEYOND = 0.75;

const SIZE = 0.6;
const TAIL = new THREE.Vector3(0.98, 1.6, -0.1);
const TOUCH: Hold = [0.15, -1.35];
const IN_FRONT = 1.2;
const IGNITION = 0.3;
const FIRE = { reach: 5.6, grow: 1.7, hold: 0.35, ebb: 1.2, fade: 1.6 };
// the front crosses its reach in this share of the growth, see scene/spreads.ts
const FRONT = (0.62 * FIRE.grow) / FIRE.reach;
const ZONE = 0.62;
// space between two points of a claw, in widths
const PACE = 0.7;
const TIP = 0.12;
const LANE = 1.5;
const TAPER = 2.6;
const BROAD = 0.35;
const FLAMES = 37;
const HEIGHTS = [0.6, 1.1, 0.75, 1.3, 0.9];
const BURNING = 12;
const OUT = 2.45;

type Hold = readonly [along: number, back: number];

interface Claw {
  path: readonly Hold[];
  root: number;
}

// the dragon is at 0, 0 and the road runs along -2
const CLAWS: readonly Claw[] = [
  { path: [[0.15, -1.35], [-1.6, -1.9], [-3.4, -1.75], [-5.6, -2.1]], root: 2 },
  { path: [[0.15, -1.35], [1.5, -2], [3.4, -2.2], [6.2, -2]], root: 2 },
  { path: [[-3.7, -1.6], [-3.4, -0.4], [-2.3, 0.6], [-1.5, 2], [-0.2, 3.3]], root: 1.45 },
  { path: [[-4, -1.8], [-5.2, -1.2], [-5.4, 0]], root: 0.85 },
  { path: [[1, -1.6], [2.2, -0.7], [3.4, 0.7], [5.3, 1.9]], root: 1.5 },
  { path: [[2.9, 0.1], [3.2, 1.4], [4, 2.9]], root: 0.85 },
  { path: [[2.6, -1.6], [4.4, -0.8], [6.3, -0.1]], root: 1.05 },
  { path: [[-3.8, -2], [-3.2, -3.1], [-1.7, -3.7], [-0.2, -5]], root: 1.25 },
  { path: [[-1, -2], [0.5, -3.1], [2.2, -3.7], [4.2, -5]], root: 1.45 },
  { path: [[2, -2.3], [3.8, -3.1], [5.8, -3.4]], root: 1.15 },
];

interface Spot {
  at: THREE.Vector3;
  width: number;
}

type Place = (along: number, back: number) => THREE.Vector3;

const gap = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);

/** A tongue thrown from one point to another, bent to one side. */
function lash(effects: Effects, from: THREE.Vector3, to: THREE.Vector3, side: 1 | -1, width: number, span: number): void {
  const reach = to.clone().sub(from);
  const radius = Math.max(0.1, reach.length()) / (2 * BLADE);
  const pitch = Math.atan2(reach.y, Math.hypot(reach.x, reach.z));
  const turn = Math.atan2(reach.z, reach.x) - side * QUARTER;
  const middle = from.clone().lerp(to, 0.5).add(around(turn, radius * CURL, 0));
  effects.ribbons.blade('fire', middle, { radius, tilt: side > 0 ? pitch : Math.PI - pitch, turn }, width, span);
}

/** One flame: a tall tongue, and beside a tall one a shorter tongue that curls away from it. */
function lick(effects: Effects, foot: THREE.Vector3, height: number, span: number): void {
  const side = pick([1, -1]);
  const tongue = (away: number, tall: number, bend: number, long: number): void => {
    const radius = tall * 0.75;
    effects.ribbons.blade('fire', foot.clone().add(new THREE.Vector3(away, radius * SUNK, 0)), { radius, tilt: QUARTER, turn: QUARTER + bend * between(0.3, 0.7) }, tall * 0.2, long);
  };
  tongue(0, height, side, span);
  if (height > TALL) tongue(-side * height * 0.24, height * 0.6, -side, span * 0.8);
  // it breaks up in a last puff of fire, which hides the tongue as it fades
  effects.later(span * 0.45, () => effects.sparks.emit({ look: 'flame', at: above(foot, height * 0.4), velocity: new THREE.Vector3(0.2, height * 1.1, -0.1), size: height * 0.25, span: span * 0.68 }));
}

function ember(effects: Effects, at: THREE.Vector3): void {
  effects.sparks.emit({ look: 'shard', at, velocity: new THREE.Vector3(between(0.1, 0.9), between(0.9, 2.1), spread(0.4)), color: pick(EMBERS), size: between(0.035, 0.065), span: between(0.4, 0.75) });
}

function smoke(effects: Effects, at: THREE.Vector3, size: number, span: number): void {
  effects.sparks.emit({ look: 'dust', at: above(at, 0.3), velocity: new THREE.Vector3(0.35, 0.75, -0.1), color: SMOKE, size, span });
}

/** Little flames that ride on an enemy while he walks away. */
function burn(effects: Effects, walkerAt: (seconds: number) => THREE.Vector3, moments: readonly number[]): void {
  for (const moment of moments) effects.later(moment, () => {
    const at = walkerAt(moment);
    const velocity = walkerAt(moment + 0.3).sub(at).divideScalar(0.3).setY(0.55);
    effects.several(1, () => effects.sparks.emit({ look: 'flame', at: at.add(new THREE.Vector3(spread(0.12), between(0.9, 1.05), -0.05)), velocity, size: between(0.17, 0.25), span: between(0.28, 0.38) }));
  });
}

const NEIGHBOUR = 1.9;
// cells a common soldier walks in a second
const MARCH = 0.8;

const nextOf = (road: Road, cell: Road[number]): Road[number] | undefined => road.find((other) => Math.round(cell.order - other.order) === 1 && gap(cell.at, other.at) < NEIGHBOUR);

type Walk = (at: THREE.Vector3, seconds: number) => THREE.Vector3;

/** Where an enemy will be, if it keeps walking along the road. */
function walkOf(road: Road): Walk {
  const stretches = road.flatMap((cell) => {
    const next = nextOf(road, cell);
    return next ? [new THREE.Line3(footOf(cell.at), footOf(next.at))] : [];
  });
  return (at, seconds) => {
    const foot = footOf(at);
    const away = (line: THREE.Line3): number => line.closestPointToPoint(foot, true, new THREE.Vector3()).distanceTo(foot);
    const start = stretches.toSorted((a, b) => away(a) - away(b))[0];
    if (!start || away(start) > NEIGHBOUR) return at.clone();
    const offset = at.clone().sub(start.closestPointToPoint(foot, true, new THREE.Vector3()));
    let line: THREE.Line3 = start;
    let gone = start.closestPointToPointParameter(foot, true) + MARCH * seconds;
    for (; gone > 1; gone--) {
      const { end } = line;
      const following = stretches.find((other) => other.start.equals(end));
      if (!following) break;
      line = following;
    }
    return line.at(Math.min(1, gone), new THREE.Vector3()).add(offset);
  };
}

/** Lays the film on the map: its road lies along the stretch nearest to the dragon. */
function layOut({ center, road }: Cast): Place {
  const home = footOf(center);
  const cost = ({ at }: Road[number]): number => gap(at, home) + (at.z < home.z ? IN_FRONT : 0);
  const near = road.filter((cell) => nextOf(road, cell)).toSorted((a, b) => cost(a) - cost(b))[0];
  const along = near ? footOf(nextOf(road, near)!.at).sub(footOf(near.at)).normalize() : new THREE.Vector3(1, 0, 0);
  const back = new THREE.Vector3(along.z, 0, -along.x);
  if (near && footOf(near.at).sub(home).dot(back) > 0) back.negate();
  return (forward, behind) => home.clone().addScaledVector(along, forward * SIZE).addScaledVector(back, behind * SIZE);
}

/** Points closer and closer as the burnt ground gets thinner, so that its edges stay smooth up to the tip. */
function spotsAlong(path: THREE.Vector3[], widthAt: (at: THREE.Vector3, share: number) => number): Spot[] {
  if (path.length < 2) return path.map((at) => ({ at, width: widthAt(at, 0) }));
  const curve = new THREE.CatmullRomCurve3(path);
  const length = curve.getLength();
  const spots: Spot[] = [];
  for (let gone = 0; gone < length;) {
    const at = curve.getPointAt(gone / length);
    const width = widthAt(at, gone / length);
    spots.push({ at, width });
    gone += width * PACE;
  }
  return spots;
}

/** The road burns on both sides of the dragon, down to a point at each end. */
function laneSpots({ center, radius, road }: Cast): Spot[] {
  return roadPath(road, center, radius * ZONE).flatMap((run) => {
    const ends = [run[0]!, run[run.length - 1]!];
    return spotsAlong(run.map(footOf), (at) => THREE.MathUtils.lerp(TIP, LANE, Math.min(1, ...ends.map((end) => gap(at, end) / TAPER))));
  });
}

function flare(effects: Effects, tail: THREE.Vector3, touch: THREE.Vector3): void {
  effects.sparks.emit({ look: 'sun', at: tail, color: '#ffb03a', size: 0.95, span: 0.55 });
  effects.several(8, (share) => effects.later(share * 0.12, () => {
    const angle = share * FULL_TURN;
    const out = new THREE.Vector3(Math.cos(angle), Math.sin(angle) * 0.9, 0.2);
    lash(effects, tail.clone().addScaledVector(out, 0.1), tail.clone().addScaledVector(out, between(0.6, 0.85)), 1, 0.1, 0.38);
  }));
  // the ball of the tail throws the first fire into the grass
  const knee = tail.clone().lerp(touch, 0.45);
  effects.later(IGNITION - 0.14, () => lash(effects, tail, knee, 1, 0.17, 0.32));
  effects.later(IGNITION - 0.07, () => lash(effects, knee, touch, -1, 0.2, 0.36));
  effects.several(7, (share) => effects.later(IGNITION - 0.16 + share * 0.14, () => effects.sparks.emit({ look: 'flame', at: tail, velocity: touch.clone().sub(tail).multiplyScalar(4), size: between(0.2, 0.3), span: 0.25 })));
}

function wildfire(effects: Effects, touch: THREE.Vector3, spots: readonly Spot[], enemiesAt: (seconds: number) => THREE.Vector3[]): void {
  effects.several(Math.min(FLAMES, spots.length), (share) => {
    const i = Math.min(spots.length - 1, Math.floor(share * spots.length + between(0, spots.length / FLAMES)));
    const { at, width } = spots[i]!;
    const foot = at.clone().add(new THREE.Vector3(spread(width * 0.35), 0, spread(width * 0.35)));
    const start = IGNITION + gap(touch, foot) * FRONT + between(0, 0.12);
    const hides = enemiesAt(start + 0.2).some((enemy) => foot.z > enemy.z - 0.1 && foot.z - enemy.z < 1 && Math.abs(foot.x - enemy.x) < 0.8);
    const height = pick(HEIGHTS) * between(0.85, 1.15) * (hides ? 0.45 : 1);
    effects.later(start, () => {
      lick(effects, foot, height, between(0.46, 0.62));
    });
  });
}

export const okibi: Spell = {
  attack: (effects, { from, center, points, road }) => {
    const home = footOf(center);
    const reach = footOf(points[0]).sub(home);
    const aim = Math.atan2(reach.z, reach.x);
    const length = Math.max(SHORTEST, reach.length() + BEYOND);
    const on = (bearing: number, share: number, height = 0): THREE.Vector3 => home.clone().add(around(aim + bearing, length * share, height));
    effects.spreads.cover('scorch', SCAR.map(([bearing, share]) => on(bearing, share)), { from: on(0, 0.3), reach: length, width: SCAR.map(([, , width]) => width * (length / 3.6)), grow: 0.3, hold: 0.45, ebb: 0.45, fade: 0.65 });
    effects.sparks.emit({ look: 'sun', at: from, color: '#ffb03a', size: 0.6, span: 0.3 });
    TONGUES.forEach(([bearing, share], i) => {
      const end = on(bearing, share, 0.3);
      WAVES.forEach(([first, last], wave) => effects.later(0.06 * wave + 0.01 * i, () => {
        const [start, stop] = [from.clone().lerp(end, first), from.clone().lerp(end, last)];
        const isInward = wave === 1 ? -1 : 1;
        lash(effects, start, stop, bearing * isInward > 0 ? 1 : -1, (0.1 + 0.03 * wave) * Math.max(1, start.distanceTo(stop)), 0.36);
        if (wave === 0) effects.sparks.emit({ look: 'flame', at: start, velocity: end.clone().sub(from).multiplyScalar(2), size: 0.18, span: 0.34 });
      }));
    });
    TONGUES.forEach(([bearing, share], i) => effects.later(0.15 + 0.012 * i, () => lick(effects, on(bearing, share * 0.92), TALL, 0.4)));
    AFTER.forEach(([bearing, share, height], i) => effects.later(0.2 + 0.03 * i, () => lick(effects, on(bearing, share), height, 0.55)));
    effects.several(8, (share) => effects.later(share * 0.4, () => ember(effects, on(spread(0.42), between(0.4, 1), 0.2))));
    effects.several(3, (share) => effects.later(0.45 + share * 0.2, () => smoke(effects, on(spread(0.3), between(0.5, 0.9)), 0.42, 0.6)));
    const walk = walkOf(road);
    for (const point of points.slice(0, 4)) burn(effects, (seconds) => walk(above(point, -0.4), seconds), [0.25, 0.5, 0.75]);
  },
  power: (effects, cast) => {
    const { center, radius, points, road } = cast;
    const place = layOut(cast);
    const home = footOf(center);
    const touch = place(...TOUCH);
    const spots = [{ at: home, width: 1.4 }, ...laneSpots(cast), ...CLAWS.flatMap(({ path, root }) => spotsAlong(path.map((spot) => place(...spot)), (_, share) => THREE.MathUtils.lerp(root * SIZE, TIP, share)))];
    const broad = spots.filter(({ width }) => width > BROAD);
    const heading = points[0] ? Math.atan2(points[0].x - center.x, points[0].z - center.z) : 0;
    const walk = walkOf(road);
    flare(effects, TAIL.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), heading).add(center), touch);
    effects.later(IGNITION, () => {
      effects.spreads.cover('scorch', spots.map(({ at }) => at), { ...FIRE, from: touch, width: spots.map(({ width }) => width) });
      effects.quake(center, radius * ZONE, 0.35);
    });
    wildfire(effects, touch, broad, (seconds) => points.map((point) => walk(point, seconds)));
    effects.several(50, (share) => effects.later(IGNITION + 0.1 + share * 1.2, () => ember(effects, above(pick(broad).at, 0.2))));
    effects.several(16, (share) => effects.later(0.95 + share * 0.7, () => smoke(effects, pick(broad).at, between(0.45, 0.65), 0.8)));
    points.slice(0, BURNING).forEach((point) => {
      const start = IGNITION + gap(touch, point) * FRONT;
      const moments = Array.from({ length: Math.floor((OUT - 0.38 - start) / 0.17) }, (_, i) => start + i * 0.17);
      burn(effects, (seconds) => walk(point, seconds), moments);
    });
  },
};
