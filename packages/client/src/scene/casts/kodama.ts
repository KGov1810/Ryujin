import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { footOf, QUARTER, roadPath } from './ground.ts';
import type { Cast, Road, Spell } from './spell.ts';

const HOP = 0.18;
const STAY = 0.46;
const GOLD = ['#ffc32e', '#ff9d1a', '#ffe27a'];
const CREAM = '#fff3bd';
// place around the target, size and wait of each spirit
const PERCHES = [[0, 0.78, -0.12, 0.92, 0], [-0.68, -0.2, 0.1, 0.8, 0.03], [0.66, -0.2, 0.16, 0.8, 0.06]] as const;
const STRIDE = 0.3;
const NEIGHBOUR = 1.9;

const SIZE = 0.6;
const THICKNESS = 0.72;
const START = 0.28;
const ENDS = [2.42, 2.3, 2.22] as const;
const RETREAT = 0.32;
const WIND = 1.86;
const ROAD_AWAY = 2;
const NEAREST = 1;
const FARTHEST = 2.6;
const REACH = 5;
const CLEARING = 0.95;
const LEAF_GAP = 0.36;
const KINDS = ['#ffffff', '#f0ff9c', '#ff9cc4', '#f4ffb2'];
const PETALS = ['#ffb3cf', '#fff48c'];
const EARLY = 14;
const POLLEN = 24;
const FOLIAGE = ['#ffffff', '#e8ffb0', '#ffc27a'];
const BESIDE = [[0.92, 1], [0.8, -1], [0.66, 1], [0.52, -1]] as const;

interface Bough {
  leaves?: readonly [parent: number, share: number];
  grow: number;
  width: readonly [start: number, tip: number];
  path: readonly (readonly [along: number, back: number])[];
}

// the dragon is at 0, 0 and the road runs along -2
const BOUGHS: readonly Bough[] = [
  { grow: 0.85, width: [0.74, 0.12], path: [[0, 0.1], [-0.35, -0.75], [-1.15, -1.15], [-2.1, -1], [-2.95, -1.45], [-3.25, -2.4], [-4.1, -3], [-5.1, -2.85], [-5.9, -3.25]] },
  { grow: 0.9, width: [0.72, 0.12], path: [[0.1, 0.1], [0.45, -0.8], [0.85, -1.55], [0.8, -2.5], [1.65, -3.1], [2.8, -2.95], [3.9, -3.35], [5, -2.95], [5.75, -3.2]] },
  { leaves: [1, 0.16], grow: 0.65, width: [0.6, 0.1], path: [[0.62, -1.15], [1.6, -0.85], [2.6, -1.1], [3.6, -0.7], [4.6, -1], [5.6, -0.55]] },
  { leaves: [0, 0.3], grow: 0.55, width: [0.54, 0.1], path: [[-1.75, -1.02], [-2.5, -0.45], [-3.5, -0.35], [-4.2, 0.3], [-5.3, 0.35]] },
  { leaves: [0, 0.16], grow: 0.6, width: [0.36, 0.1], path: [[-0.75, -1.02], [-1.2, -1.85], [-0.95, -2.9], [-1.35, -3.8], [-1, -4.75]] },
  { leaves: [0, 0.55], grow: 0.42, width: [0.26, 0.09], path: [[-3.3, -2.6], [-2.75, -3.4], [-3.05, -4.2], [-2.6, -4.8]] },
  { leaves: [2, 0.42], grow: 0.35, width: [0.26, 0.09], path: [[2.55, -1.1], [2.65, -1.9], [3, -2.45], [3.1, -2.7]] },
  { leaves: [1, 0.45], grow: 0.4, width: [0.28, 0.09], path: [[1.9, -3.12], [1.75, -3.9], [2.45, -4.5], [2.4, -5.05]] },
  { leaves: [2, 0.62], grow: 0.4, width: [0.24, 0.08], path: [[3.75, -0.72], [3.9, 0.1], [4.75, 0.5], [4.8, 1.15]] },
  { leaves: [3, 0.52], grow: 0.32, width: [0.22, 0.08], path: [[-3.4, -0.36], [-3.1, 0.45], [-3.55, 1.1]] },
  { leaves: [0, 0.76], grow: 0.32, width: [0.24, 0.08], path: [[-4.3, -3], [-4.5, -3.85], [-5.2, -4.3]] },
  { leaves: [1, 0.7], grow: 0.34, width: [0.24, 0.08], path: [[3.7, -3.3], [3.75, -4.1], [4.55, -4.55]] },
  { leaves: [4, 0.62], grow: 0.3, width: [0.2, 0.08], path: [[-1.1, -3.4], [-0.35, -3.75], [0.1, -4.35]] },
  { leaves: [2, 0.22], grow: 0.4, width: [0.26, 0.08], path: [[1.75, -0.86], [2.05, -0.05], [1.75, 0.6], [2.2, 1.2]] },
  { leaves: [3, 0.2], grow: 0.32, width: [0.22, 0.08], path: [[-2.2, -0.7], [-1.95, 0.1], [-2.35, 0.75]] },
];

// the thick foot of the two main boughs, off the road
const TRUNKS: readonly Bough[] = [
  { grow: 0.3, width: [1, 0.62], path: [[0, 0.1], [-0.35, -0.75], [-1.15, -1.15], [-2.1, -1]] },
  { grow: 0.26, width: [0.96, 0.62], path: [[0.1, 0.1], [0.45, -0.8], [0.72, -1.25]] },
];

// branch, share of its length and size of each spirit that comes to sit on the wood
const SEATS = [[0, 0.5, 0.82], [2, 0.3, 0.8], [3, 0.72, 0.72], [7, 0.55, 0.74], [5, 0.5, 0.7], [8, 0.5, 0.68]] as const;

interface Wood {
  path: THREE.Vector3[];
  length: number;
  width: readonly [start: number, tip: number];
  start: number;
  grow: number;
  depth: number;
}

const flat = (a: THREE.Vector3, b: THREE.Vector3): number => Math.hypot(a.x - b.x, a.z - b.z);
const reached = ({ start, grow }: Wood, share: number): number => start + grow * (1 - Math.sqrt(1 - share));
const facing = (bearing: number): number => QUARTER - bearing;

function walk({ path, length }: Wood, share: number): { at: THREE.Vector3; bearing: number } {
  let left = length * share;
  let step = 1;
  while (step < path.length - 1 && left > flat(path[step]!, path[step - 1]!)) left -= flat(path[step]!, path[step++ - 1]!);
  const [from, to] = [path[step - 1]!, path[step]!];
  return { at: from.clone().lerp(to, Math.min(1, left / flat(from, to))), bearing: Math.atan2(to.z - from.z, to.x - from.x) };
}

/** Where the drawing goes: its road lies on the stretch of road closest to the dragon. */
function layOut({ center, road }: Cast): (along: number, back: number) => THREE.Vector3 {
  const home = footOf(center);
  const closest = roadPath(road, center, REACH).flatMap((run) => run.slice(1).map((to, i) => {
    const [from, end] = [footOf(run[i]!), footOf(to)];
    return { at: new THREE.Line3(from, end).closestPointToPoint(home, true, new THREE.Vector3()), ahead: end.sub(from).normalize() };
  })).sort((a, b) => a.at.distanceTo(home) - b.at.distanceTo(home))[0];
  const ahead = closest?.ahead ?? new THREE.Vector3(1, 0, 0);
  const back = new THREE.Vector3(ahead.z, 0, -ahead.x);
  const gap = closest ? home.clone().sub(closest.at).dot(back) : ROAD_AWAY * SIZE;
  if (gap < 0) back.negate();
  const shift = THREE.MathUtils.clamp(Math.abs(gap), NEAREST, FARTHEST) - ROAD_AWAY * SIZE;
  return (along, away) => home.clone().addScaledVector(ahead, along * SIZE).addScaledVector(back, away * SIZE - shift * THREE.MathUtils.clamp(-away / ROAD_AWAY, 0, 1));
}

function grow(effects: Effects, cast: Cast): Wood[] {
  const place = layOut(cast);
  const wood: Wood[] = [];
  for (const { leaves, grow, width: [width, tip], path: drawn } of [...BOUGHS, ...TRUNKS]) {
    const parent = leaves && wood[leaves[0]]!;
    const path = drawn.map(([along, back]) => place(along, back));
    const bough: Wood = {
      path,
      length: path.slice(1).reduce((sum, at, i) => sum + flat(at, path[i]!), 0),
      width: [width * THICKNESS, tip * THICKNESS],
      start: parent ? reached(parent, leaves[1]) : START,
      grow,
      depth: parent ? parent.depth + 1 : 0,
    };
    wood.push(bough);
    effects.later(bough.start, () => effects.streams.run('bark', path, { width: bough.width[0], tip: bough.width[1], span: ENDS[bough.depth]! - bough.start, grow, fade: RETREAT, ragged: 0.35 }));
  }
  return wood;
}

function dress(effects: Effects, wood: readonly Wood[], home: THREE.Vector3): void {
  let count = 0;
  for (const bough of wood) {
    for (let along = LEAF_GAP; along < bough.length; along += LEAF_GAP) {
      const share = along / bough.length;
      const { at, bearing } = walk(bough, share);
      const side = count++ % 2 ? 1 : -1;
      const half = THREE.MathUtils.lerp(...bough.width, share) / 2;
      at.add(around(bearing + side * QUARTER, half * 0.6, 0.05));
      if (flat(at, home) < CLEARING) continue;
      const born = reached(bough, share) + 0.06;
      const tint = FOLIAGE[count % FOLIAGE.length]!;
      effects.later(born, () => effects.pieces.show('leaf', at, { size: between(0.28, 0.4), span: WIND + between(0.05, 0.25) - born, turn: facing(bearing + side * between(0.7, 1.1)), tint, rise: 0.18, fall: 0.15, sway: 0.06 }));
    }
  }
}

interface Flower {
  at: THREE.Vector3;
  born: number;
  gone: number;
  petal: string;
}

function open(effects: Effects, at: THREE.Vector3, size: number, born: number, index: number): Flower {
  const gone = WIND + 0.022 * (index % 7);
  const span = gone + 0.1 - born;
  effects.later(born, () => effects.pieces.show('blossom', at, { size, span, turn: spread(0.4), tint: KINDS[index % KINDS.length]!, rise: 0.26 / span, fall: 0.12, sway: 0.05 }));
  return { at, born, gone, petal: PETALS[index % PETALS.length]! };
}

/** The wind takes the petals, all the same way: a few early ones, then every flower. */
function blow(effects: Effects, flowers: readonly Flower[]): void {
  const each = (count: number, run: (flower: Flower, share: number) => void): void => effects.several(count, (share) => run(flowers[Math.trunc(share * count) % flowers.length]!, share));
  const carry = ({ at, petal }: Flower): void => effects.sparks.emit({ look: 'petal', at: at.clone().add(new THREE.Vector3(spread(0.15), 0.15, spread(0.15))), velocity: new THREE.Vector3(between(1.4, 2.8), between(0.7, 1.7), between(-0.8, -0.1)), color: petal, size: between(0.12, 0.19), span: between(0.4, 0.5), gravity: 1 });
  each(EARLY, (flower, share) => effects.later(1.35 + share * 0.5, () => carry(flower)));
  each(flowers.length * 2, (flower) => effects.later(flower.gone, () => carry(flower)));
  each(POLLEN, ({ at, born }) => effects.later(Math.min(born + between(0.35, 0.6), WIND - 0.1), () => effects.sparks.emit({ look: 'drop', at: at.clone().setY(0.35), velocity: new THREE.Vector3(spread(0.3), between(0.7, 1.2), spread(0.2)), color: pick(GOLD), size: 0.05, span: 0.7 })));
}

function bloom(effects: Effects, wood: readonly Wood[], home: THREE.Vector3): Flower[] {
  const flowers: Flower[] = [];
  const taken = SEATS.map(([bough, share, size]) => ({ at: walk(wood[bough]!, share).at, room: size * 0.7 }));
  const grow = (bough: Wood, share: number, side: number, size: number): void => {
    const { at, bearing } = walk(bough, share);
    at.add(around(bearing + side * QUARTER, THREE.MathUtils.lerp(...bough.width, share) / 2 + size * 0.3, 0.1 + size * 0.2));
    if (flat(at, home) < CLEARING || taken.some((other) => flat(other.at, at) < (other.room + size) * 0.46)) return;
    flowers.push(open(effects, at, size, reached(bough, Math.min(share, 0.95)) + 0.1 + 0.16 * share + between(0, 0.1), flowers.length));
    taken.push({ at, room: size });
  };
  for (const bough of wood) grow(bough, 1, 0, between(0.56, 0.7));
  for (const bough of wood) for (const [share, side] of BESIDE) if (bough.depth > 0 || share > 0.75) grow(bough, share, side, between(0.36, 0.48));
  return flowers;
}

function sit(effects: Effects, wood: readonly Wood[]): void {
  SEATS.forEach(([index, share, size], i) => {
    const bough = wood[index]!;
    const at = walk(bough, share).at.setY(0.08);
    const born = reached(bough, share) + 0.3;
    const span = WIND + 0.12 + 0.025 * i - born;
    effects.later(born, () => effects.pieces.show('spirit', at, { size, span, rise: 0.22 / span, fall: 0.11 / span, turn: spread(0.35), sway: 0.09 }));
  });
}

/** The step the target takes while the spirits sit on it. */
function strideOf(road: Road, at: THREE.Vector3): THREE.Vector3 {
  const here = [...road].sort((a, b) => flat(a.at, at) - flat(b.at, at))[0];
  const next = here && road.find((cell) => Math.round(here.order - cell.order) === 1 && flat(cell.at, here.at) < NEIGHBOUR);
  return next ? next.at.clone().sub(here.at).setY(0).setLength(STRIDE) : new THREE.Vector3();
}

export const kodama: Spell = {
  attack: (effects, { from, points: [target], road }) => {
    const stride = strideOf(road, target);
    PERCHES.forEach(([side, up, front, size, wait], i) => {
      const seat = target.clone().add(stride).add(new THREE.Vector3(side, up, front));
      const span = STAY - wait;
      effects.later(wait, () => {
        effects.pieces.show('spirit', seat, { size, span, from, rise: HOP / span, fall: 0.1, turn: -side * 0.5, sway: 0.12 });
        effects.several(2, (share) => effects.later(share * HOP, () => effects.sparks.emit({ look: 'drop', at: from.clone().lerp(seat, share + 0.2).setY(from.y + 0.2), velocity: around(FULL_TURN * share, 0.3, 0.2), color: CREAM, size: 0.06, span: 0.4 })));
      });
      effects.later(STAY - 0.04, () => {
        effects.several(7, (share) => effects.sparks.emit({ look: 'petal', at: seat.clone().add(around(share * FULL_TURN + i, 0.18, 0.35)), velocity: around(share * FULL_TURN + i, between(0.9, 1.7), between(0.8, 1.6)), color: pick(GOLD), size: between(0.14, 0.2), span: between(0.45, 0.6), gravity: 3 }));
        effects.several(3, (share) => effects.sparks.emit({ look: 'drop', at: seat.clone().setY(seat.y + 0.4), velocity: around(share * FULL_TURN + i, 0.4, between(0.9, 1.3)), color: CREAM, size: 0.06, span: 0.5 }));
      });
    });
  },
  power: (effects, cast) => {
    const home = footOf(cast.center);
    const wood = grow(effects, cast);
    effects.several(10, (share) => effects.sparks.emit({ look: 'petal', at: home.clone().add(around(share * FULL_TURN, 0.7, 0.2)), velocity: around(share * FULL_TURN + 1, 0.9, between(0.8, 1.6)), color: pick(GOLD), size: between(0.13, 0.18), span: between(0.6, 0.8), gravity: 2 }));
    effects.later(START - 0.04, () => {
      effects.pieces.show('lotus', home, { size: new THREE.Vector3(2.1, 1.1, 2.1), span: 2.1, rise: 0.2, fall: 0.15, sway: 0.03 });
      effects.dust(home, 1, 4, '#c9b28a');
    });
    const branches = wood.slice(0, BOUGHS.length);
    dress(effects, branches, home);
    blow(effects, bloom(effects, branches, home));
    sit(effects, branches);
  },
};
