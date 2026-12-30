import * as THREE from 'three';
import type { Effects } from '../effects.ts';
import { HEAVE, NEEDLES, SEWING, SEWN, sewnAt, STITCH } from '../threads.ts';
import { around, between, FULL_TURN, pick, spread } from './chance.ts';
import { footOf, MANY, QUARTER } from './ground.ts';
import type { Spell, Walk } from './spell.ts';

const SILK = ['#8f1f33', '#b83344'];
const DUST = '#d8c69a';

const GIRTH = 0.055;
const LENGTH = 1.05;
const PITCH = 1.7;
const BURIED = -0.14;
const EYE = { behind: 0.46, high: 0.37 };
const TAUT = 0.08;
const BEHIND = 1.15;
const PLANTING = 0.14;

const LONG = 1.25;
const FIRST = 0.02;
const GAP = 0.03;
const RISE = 0.2;
const GO = 0.6;
const NAILING = 0.14;
const LET_GO = 1.85;
const STAY = 2.3;
const HOPS = 3;
const NAILED = SEWING + SEWN;
const BREAST = 0.85;
const HOOP = 0.5;
const ROOTS = [[-0.94, 0.28, 0], [-0.72, 0.26, -0.4], [-0.17, 1.2, 0.14], [-0.06, 1.2, 0.14], [0.78, 0.24, -0.36], [0.92, 0.24, 0.1]] as const;

interface Seam {
  start: number;
  end: number;
}

const headingOf = (from: THREE.Vector3, to: THREE.Vector3): number => Math.atan2(to.z - from.z, to.x - from.x);
const archOf = (from: THREE.Vector3, to: THREE.Vector3): number => Math.max(0, 0.3 * Math.hypot(to.x - from.x, to.z - from.z) - 0.5 * Math.abs(to.y - from.y));
const lifted = (at: THREE.Vector3, height: number): THREE.Vector3 => at.clone().add(new THREE.Vector3(0, height, -0.05));
const threaded = (eye: THREE.Vector3, heading: number, size: number): THREE.Vector3 => eye.clone().add(around(heading, EYE.behind * size, -EYE.high * size));

function thrust(effects: Effects, from: THREE.Vector3, to: THREE.Vector3, size: number, flight: number, span = flight): void {
  const heading = headingOf(from, to);
  effects.pieces.show('needle', threaded(to, heading, size), { size, span, from: threaded(from, heading, size), turn: QUARTER - heading, rise: Math.min(0.97, flight / span), fall: 0.02 });
}

function nail(effects: Effects, from: THREE.Vector3, heading: number, size: number, flight: number, span: number): THREE.Vector3 {
  const at = footOf(from).add(around(heading, BEHIND + EYE.behind * size, BURIED));
  effects.pieces.show('needle', at, { size: new THREE.Vector3(size, size * PITCH, size * 0.85), span, from: threaded(from, heading, size), turn: QUARTER - heading, rise: flight / span, fall: 0.2 / span });
  effects.later(flight, () => {
    const hole = footOf(at).add(around(heading, 0.3 * size, 0.08));
    effects.several(5, (share) => effects.crystals.toss('stone', hole, around(share * FULL_TURN + spread(0.5), between(0.6, 1.3), between(1.5, 2.6)), between(0.035, 0.065), 0.45, 10));
    effects.several(2, (share) => effects.sparks.emit({ look: 'dust', at: hole, velocity: around(share * FULL_TURN + spread(1), 0.5, 0.2), color: DUST, size: between(0.2, 0.3), span: 0.45 }));
  });
  return at.clone().add(around(heading, -EYE.behind * size * 0.85, EYE.high * size * PITCH));
}

function snip(effects: Effects, at: THREE.Vector3, count: number): void {
  effects.several(count, (share) => effects.sparks.emit({ look: 'petal', at, velocity: around(share * FULL_TURN + spread(0.6), between(0.8, 1.9), between(1.2, 2.6)), color: pick(SILK), size: between(0.06, 0.09), span: 0.45, gravity: 8 }));
}

function stitch(effects: Effects, center: THREE.Vector3, walk: Walk): void {
  const chest = lifted(walk(STITCH), 0.45);
  const facing = headingOf(center, chest);
  const ribbon = footOf(center).add(around(facing, 0.3, 1.2)).add(around(facing - QUARTER, 0.75, 0));
  thrust(effects, ribbon, chest, LENGTH, STITCH);
  effects.ribbons.cord(ribbon, chest, GIRTH, -archOf(ribbon, chest), 0.66, ribbon, STITCH);
  effects.later(STITCH, () => {
    const eye = nail(effects, chest, headingOf(ribbon, chest), LENGTH, PLANTING, 0.75);
    effects.ribbons.cord(chest, eye, GIRTH, 0.1, 0.6, chest, PLANTING);
    snip(effects, chest, 7);
  });
}

function seamOf(needle: number, count: number): Seam {
  const last = count - 1;
  const [start, next] = [needle, needle + 1].map((rank) => Math.min(last, Math.ceil((rank * count) / NEEDLES))) as [number, number];
  return { start, end: start < last ? Math.max(start + 1, next) : Math.max(0, last - 1) };
}

function raise(effects: Effects, root: THREE.Vector3, eye: THREE.Vector3, wait: number): void {
  effects.later(wait, () => {
    thrust(effects, root, eye, LONG, RISE, GO - wait);
    effects.ribbons.cord(root, eye, GIRTH, 0.2, GO + 0.05 - wait, root, RISE);
  });
}

function sew(effects: Effects, center: THREE.Vector3, walks: readonly Walk[], { start, end }: Seam, root: THREE.Vector3, eye: THREE.Vector3): void {
  const chestAt = (index: number, seconds: number): THREE.Vector3 => lifted(walks[index]!(seconds), BREAST);
  const hops = Math.min(HOPS, Math.abs(end - start));
  const stopAt = (hop: number): number => SEWING + (SEWN * hop) / hops;
  const chestOf = (hop: number): THREE.Vector3 => chestAt(Math.round(start + ((end - start) * hop) / hops), stopAt(hop));
  const first = chestAt(start, SEWING);
  effects.later(GO, () => {
    thrust(effects, eye, first, LONG, SEWING - GO);
    effects.ribbons.cord(root, first, GIRTH, -HOOP, HEAVE - GO, eye, SEWING - GO);
  });
  effects.later(HEAVE - TAUT, () => effects.ribbons.cord(root, chestAt(start, HEAVE), GIRTH, 0, LET_GO - HEAVE + TAUT, first, TAUT));
  for (let hop = 0; hop < hops; hop++) effects.later(stopAt(hop), () => thrust(effects, chestOf(hop), chestOf(hop + 1), LONG, SEWN / hops));
  effects.later(NAILED, () => {
    const chest = chestAt(end, NAILED);
    const nailed = nail(effects, chest, headingOf(center, chest), LONG, NAILING, STAY - NAILED);
    effects.ribbons.cord(chest, nailed, GIRTH, 0.2, HEAVE - NAILED, chest, NAILING);
    effects.later(HEAVE - TAUT - NAILED, () => effects.ribbons.cord(nailed, chestAt(end, HEAVE + 0.2), GIRTH, 0, STAY - HEAVE, chest, TAUT));
  });
}

export const enishi: Spell = {
  attack: (effects, { center, walks }) => walks.forEach((walk) => stitch(effects, center, walk)),
  power: (effects, { center, walks }) => {
    const foot = footOf(center);
    const at = walks.map((walk) => walk(0));
    if (!at[0]) return;
    const facing = QUARTER - headingOf(center, at[0]);
    const roots = ROOTS.map((place) => new THREE.Vector3(...place).applyAxisAngle(THREE.Object3D.DEFAULT_UP, facing).add(foot)).sort((a, b) => a.x - b.x);
    const seams = roots.map((_, needle) => seamOf(needle, walks.length)).sort((a, b) => at[a.start]!.x - at[b.start]!.x);
    roots.forEach((root, i) => {
      const angle = Math.PI * (0.97 - 0.188 * i);
      const eye = foot.clone().add(new THREE.Vector3(2.9 * Math.cos(angle), 1.5 + 1.75 * Math.sin(angle), -0.3 - 1.5 * Math.sin(angle)));
      raise(effects, root, eye, FIRST + GAP * i);
      sew(effects, center, walks, seams[i]!, root, eye);
    });
    walks.slice(1).forEach((walk, i) => {
      const seconds = sewnAt(i, walks.length);
      effects.later(seconds, () => effects.ribbons.cord(lifted(walks[i]!(seconds + 0.2), BREAST), lifted(walk(seconds + 0.2), BREAST), GIRTH, 0.3, 0.42));
    });
    for (const walk of walks) effects.later(HEAVE, () => snip(effects, lifted(walk(HEAVE), BREAST), walks.length > MANY ? 1 : 4));
  },
};
