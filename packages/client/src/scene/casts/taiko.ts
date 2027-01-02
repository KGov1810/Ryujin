import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { isCalm } from '../motion.ts';
import { around, between, FULL_TURN, middleOf, pick, spread } from './chance.ts';
import { above, footOf, roadPath, sideOf } from './ground.ts';
import type { Road, Spell } from './spell.ts';

const RED = ['#a81c12', '#8c1016', '#c02a1c'];
const CREAM = '#e9dcbc';
const DUST = '#d2bd90';
const SKIN = 1;

type Spot = readonly [along: number, across: number];

interface Line {
  points: THREE.Vector3[];
  length: number;
}

const STROKES = [
  { start: 0, share: 0.1, half: 0.5, width: 0.42, lean: 0.08, bends: [-0.3, 0, 0.12, 0.06, -0.2] },
  { start: 0.05, share: 0.5, half: 0.85, width: 0.6, lean: -0.14, bends: [-0.24, 0.02, 0.1, 0.08, -0.28] },
  { start: 0.1, share: 1, half: 1.25, width: 0.82, lean: 0.1, bends: [-0.34, -0.04, 0.1, 0.07, -0.14] },
] as const;
const HIT = 0.22;
const FULL = 3.4;
const SHORT = 1.15;
const FACING = 0.7;
const FLAKING = 0.28;

const WIDE = 5.3;
const COMMAS: readonly { center: number; width: number; path: readonly Spot[] }[] = [
  { center: -0.3, width: 1, path: [[0.75, -1.1], [0.2, -1.3], [-0.45, -0.95], [-0.75, -0.2], [-0.5, 0.5]] },
  { center: 2.4, width: 1.15, path: [[-0.85, 0.95], [-0.3, 1.3], [0.45, 1.05], [0.8, 0.2], [0.4, -0.75]] },
  { center: -2.7, width: 1.25, path: [[0.85, -1.2], [0.25, -1.55], [-0.55, -1.25], [-0.9, -0.35], [-0.45, 0.85]] },
  { center: 4.1, width: 1.35, path: [[-0.9, -1.25], [-0.2, -1.65], [0.6, -1.3], [0.95, -0.3], [0.4, 1]] },
  { center: -4.1, width: 1.4, path: [[0.95, 1.2], [0.25, 1.75], [-0.6, 1.35], [-0.95, 0.2], [-0.4, -1]] },
];
const WHIP = 0.05;
const SWEEP = 0.16;
const CRUMBLE = 0.32;
const ALONE = 0.7;
const PAINTED = 40;

const STAIN = 0.36;
const DAB = [[-0.24, 1.3, -0.3], [0.02, 1.1, -0.05], [0.22, 0.7, 0.2]] as const;

export interface Roll {
  left: number;
  seconds: number;
}

function spill(effects: Effects, at: THREE.Vector3, count: number, pace: number, push = new THREE.Vector3()): void {
  if (isCalm()) return;
  effects.several(count, (share) => effects.sparks.emit({ look: 'petal', at, velocity: around(share * FULL_TURN + spread(0.5), pace * between(0.4, 1), between(1, 2.6)).add(push), color: pick(RED), size: between(0.07, 0.13), span: between(0.35, 0.5), gravity: 10 }));
}

function flake(effects: Effects, path: readonly THREE.Vector3[], width: number, count: number): void {
  if (isCalm()) return;
  effects.several(count, (share) => {
    const from = path[Math.trunc(share * path.length)]!.clone().add(around(between(0, FULL_TURN), width * 0.3, 0.05));
    effects.pieces.show('petal', from.clone().add(around(between(0, FULL_TURN), between(0.2, 0.6), between(0.1, 0.5))), { size: between(0.1, 0.2), span: between(0.35, 0.5), from, turn: between(0, FULL_TURN), tilt: { from: 0, to: 5, end: 1 }, tint: pick(RED), rise: 0.8, fall: 0.5 });
  });
}

function mark(effects: Effects, at: THREE.Vector3): void {
  const way = pick([-1, 1]);
  effects.streams.run('lacquer', DAB.map(([x, y, z]) => new THREE.Vector3(x * way, y, z).add(at)), { width: 0.34, tip: 0.2, span: STAIN, grow: 0.06, fade: STAIN / 2 });
}

function lineOf(road: Road, center: THREE.Vector3, radius: number, points: readonly THREE.Vector3[]): Line {
  const measured = (path: THREE.Vector3[]): Line => ({ points: path, length: path.slice(1).reduce((sum, at, i) => sum + at.distanceTo(path[i]!), 0) });
  const [longest] = roadPath(road, center, radius).map(measured).sort((a, b) => b.length - a.length);
  if (longest && longest.length > 0) return longest;
  const middle = middleOf(points);
  const reach = sideOf(footOf(center), middle).multiplyScalar(Math.sqrt(Math.max(0, radius ** 2 - middle.distanceToSquared(footOf(center)))));
  return measured([middle.clone().sub(reach), middle.clone().add(reach)]);
}

function placeOn({ points }: Line, along: number): THREE.Vector3 {
  let left = along;
  for (const [i, to] of points.slice(1).entries()) {
    const from = points[i]!;
    const size = from.distanceTo(to);
    if (left <= size || i === points.length - 2) return from.clone().lerp(to, THREE.MathUtils.clamp(left / Math.max(size, 0.01), 0, 1));
    left -= size;
  }
  return points[0]!.clone();
}

function commaOn(line: Line, center: THREE.Vector3, radius: number, index: number): { path: THREE.Vector3[]; width: number } {
  const comma = COMMAS[index]!;
  const stretch = line.length / 2 / WIDE;
  const size = THREE.MathUtils.clamp(stretch, 0.6, 1);
  const middle = line.length / 2 + comma.center * stretch;
  const at = placeOn(line, middle);
  const [before, after] = [placeOn(line, middle - 1), placeOn(line, middle + 1)];
  const ahead = footOf(after).sub(footOf(before)).normalize();
  const inward = sideOf(before, after);
  if (inward.dot(center.clone().sub(at)) < 0) inward.negate();
  const path = comma.path.map(([along, across]) => {
    const away = at.clone().addScaledVector(ahead, along * size).addScaledVector(inward, across * size).sub(center).setY(0);
    return away.clampLength(0, radius).add(center).setY(at.y);
  });
  return { path, width: comma.width * size };
}

function quiver(effects: Effects, line: Line, force: number): void {
  if (isCalm()) return;
  effects.several(18, (share) => {
    const at = placeOn(line, line.length * (share + spread(0.03))).add(new THREE.Vector3(spread(0.8), 0.06, spread(0.8)));
    const lift = (1.6 + 2 * force) * between(0.6, 1.2);
    effects.crystals.toss('stone', at, new THREE.Vector3(spread(0.3), lift, spread(0.3)), between(0.05, 0.1), lift / 5 + 0.2, 10);
  });
  effects.several(10, (share) => effects.sparks.emit({ look: 'dust', at: placeOn(line, line.length * share).add(new THREE.Vector3(spread(0.9), 0.1, spread(0.9))), velocity: new THREE.Vector3(spread(0.3), 0.5 * force, spread(0.3)), color: DUST, size: between(0.3, 0.6) * (0.6 + force), span: between(0.35, 0.5) }));
}

function resound(effects: Effects, center: THREE.Vector3): void {
  if (isCalm()) return;
  effects.several(5, (share) => effects.sparks.emit({ look: 'dust', at: above(center, SKIN).add(new THREE.Vector3(share * 1.6 - 0.65, 0, 0.7)), velocity: new THREE.Vector3(share * 2 - 0.8, 1, 0.2), color: CREAM, size: between(0.2, 0.34), span: 0.3 }));
}

export function beat(effects: Effects, center: THREE.Vector3, radius: number, points: readonly THREE.Vector3[], roll?: Roll, road: Road = []): void {
  const index = roll ? (14 - (roll.left % 5)) % 5 : 0;
  const force = roll ? 0.4 + 0.15 * index : 0.7;
  const span = roll?.seconds ?? ALONE;
  const line = lineOf(road, center, radius, points);
  const { path, width } = commaOn(line, center, radius, index);
  const head = path[0]!;
  effects.quake(center, radius, 0.12 + 0.12 * force);
  resound(effects, center);
  quiver(effects, line, force);
  if (!isCalm()) effects.ribbons.cut('lacquer', above(center, SKIN).add(footOf(head).sub(footOf(center)).setLength(0.7)), head, 0.16, 0.5, 0.26);
  effects.later(WHIP, () => {
    effects.streams.run('lacquer', path, { width, tip: width * 0.16, span: span - WHIP, grow: SWEEP, fade: CRUMBLE });
    spill(effects, head, 8, 1.6);
  });
  effects.later(span - CRUMBLE * 0.8, () => flake(effects, path, width, 12));
  for (const point of points.slice(0, PAINTED)) mark(effects, point);
}

export const taiko: Spell = {
  attack: (effects, { from, center, points: [target], walks: [walk = () => target.clone()] }) => {
    const aim = walk(HIT);
    const start = from.clone().setY(center.y + SKIN);
    const end = above(aim, 0.6);
    const ahead = footOf(end).sub(footOf(start));
    const far = ahead.length();
    const size = THREE.MathUtils.clamp(far / FULL, 0.6, 1);
    const stop = Math.max(0, 1 - (SHORT * size) / Math.max(far, 0.01));
    ahead.normalize();
    const side = sideOf(start, end);
    resound(effects, center);
    STROKES.forEach(({ start: wait, share, half: full, width: wide, lean, bends }, i) => {
      const [half, width] = [full * size, wide * size];
      const way = i % 2 ? 1 : -1;
      const middle = start.clone().lerp(end, share * stop);
      const path = bends.map((bend, j) => {
        const across = (j / 2 - 1) * way * half;
        const spot = middle.clone().addScaledVector(side, across).addScaledVector(ahead, bend * half + across * lean);
        return spot.setY(Math.max(center.y + 0.05, spot.y - side.z * across * FACING));
      });
      const span = 0.78 + 0.1 * i - wait;
      effects.later(wait, () => {
        effects.streams.run('lacquer', path, { width, tip: width * 0.55, span, grow: 0.1, fade: FLAKING });
        spill(effects, path[3]!, 4, 0.8, ahead.clone().multiplyScalar(1.4));
      });
      effects.later(wait + span - FLAKING * 0.8, () => flake(effects, path, width, 4));
    });
    effects.later(HIT, () => {
      mark(effects, aim);
      spill(effects, above(aim, 0.8), 9, 1.5, ahead.clone().multiplyScalar(1.2));
    });
  },
  power: (effects, { center }) => {
    effects.quake(center, 4, 0.3);
    resound(effects, center);
    spill(effects, above(center, SKIN).add(new THREE.Vector3(0, 0, 0.7)), 16, 1.2);
    effects.dust(footOf(center), 1.6, 8, DUST);
  },
};
