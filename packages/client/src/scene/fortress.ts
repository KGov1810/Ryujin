import * as THREE from 'three';

const THICKNESS = 0.5;
const STANDOFF = 0.2;
const TURNS = 30;
const SPACES = [0.72, 0.85, 1];
const NEARBY = 1.7;
const TOWER_ROOM = 1.2;
const MISS = 3;
const QUARTER = Math.PI / 2;

interface Stretch {
  from: THREE.Vector2;
  to: THREE.Vector2;
  start: number;
  length: number;
}

interface Gate {
  road: readonly Stretch[];
  along: number;
  isEntry: boolean;
}

export interface Rampart {
  out: THREE.Vector2;
  face: number;
}

function stretchesOf(line: readonly THREE.Vector2[]): Stretch[] {
  let start = 0;
  return line.slice(1).map((to, i) => {
    const from = line[i]!;
    const stretch = { from, to, start, length: from.distanceTo(to) };
    start += stretch.length;
    return stretch;
  });
}

function placeAt(road: readonly Stretch[], along: number): THREE.Vector2 {
  const { from, to, start, length } = road.find((stretch) => along <= stretch.start + stretch.length) ?? road.at(-1)!;
  return from.clone().lerp(to, (along - start) / length);
}

function gatesOf(road: readonly Stretch[], radius: number): Gate[] {
  return road.flatMap(({ from, to, start, length }) => {
    const ahead = to.clone().sub(from).divideScalar(length);
    const middle = -from.dot(ahead);
    const half = Math.sqrt(radius ** 2 - from.lengthSq() + middle ** 2);
    return [{ along: middle - half, isEntry: true }, { along: middle + half, isEntry: false }]
      .filter(({ along }) => along >= 0 && along < length)
      .map(({ along, isEntry }) => ({ road, along: start + along, isEntry }));
  });
}

function cutsOf(road: readonly Stretch[], ramparts: readonly Rampart[]): number[] {
  return road.flatMap(({ from, to, start, length }) => ramparts.flatMap(({ out, face }) => {
    const [before, after] = [out.dot(from) - face, out.dot(to) - face];
    if (before > 0 === after > 0) return [];
    const share = before / (before - after);
    const at = from.clone().lerp(to, share);
    return ramparts.every((other) => other.out.dot(at) <= other.face + 0.001) ? [start + share * length] : [];
  }));
}

const targetOf = ({ road, along, isEntry }: Gate): THREE.Vector2 => placeAt(road, along + (isEntry ? STANDOFF : 0));

function flawsOf(ramparts: readonly Rampart[], roads: readonly (readonly Stretch[])[], gates: readonly Gate[], radius: number): number {
  let flaws = 0;
  for (const road of roads) {
    const cuts = cutsOf(road, ramparts);
    const mine = gates.filter((gate) => gate.road === road);
    for (const { along, isEntry } of mine) {
      const miss = Math.min(MISS, ...cuts.map((cut) => Math.abs(cut - along - (isEntry ? STANDOFF : 0))));
      flaws += isEntry ? 10 * miss + 100 * Math.max(0, miss - 0.1) : miss;
      const at = placeAt(road, along);
      const reaches = ramparts.map(({ out, face }) => Math.abs(face - out.dot(at))).sort((a, b) => a - b);
      flaws += Math.max(0, TOWER_ROOM - reaches[1]!) * (isEntry ? 2 : 1);
    }
    for (const cut of cuts) if (mine.every(({ along }) => Math.abs(cut - along) > 0.6)) flaws += placeAt(road, cut).length() > radius ? 4 : 1;
  }
  return flaws;
}

/** The four outer faces of the fortress, each across the road where the wall of the rules stops the walkers. */
export function rampartsOf(center: THREE.Vector3, radius: number, lines: readonly (readonly THREE.Vector3[])[]): Rampart[] {
  const roads = lines.map((line) => stretchesOf(line.map(({ x, z }) => new THREE.Vector2(x - center.x, z - center.z))).filter(({ from, to }) => Math.min(from.length(), to.length()) < radius * NEARBY)).filter((road) => road.length > 0);
  const gates = roads.flatMap((road) => gatesOf(road, radius));
  let best: Rampart[] = [];
  let least = Infinity;
  for (let i = 0; i < TURNS; i++) {
    const turn = (i / TURNS - 0.5) * QUARTER;
    const outs = [0, 1, 2, 3].map((side) => new THREE.Vector2(Math.cos(turn + side * QUARTER), Math.sin(turn + side * QUARTER)));
    const reached = outs.map((): { reach: number; isEntry: boolean }[] => []);
    for (const gate of gates) {
      const reaches = outs.map((out) => out.dot(targetOf(gate)));
      const reach = Math.max(...reaches);
      reached[reaches.indexOf(reach)]!.push({ reach, isEntry: gate.isEntry });
    }
    const choices = reached.map((found) => {
      const entries = found.filter(({ isEntry }) => isEntry);
      const kept = (entries.length > 0 ? entries : found).map(({ reach }) => reach);
      return kept.length > 0 ? [(Math.min(...kept) + Math.max(...kept)) / 2] : SPACES.map((space) => space * radius);
    });
    for (const a of choices[0]!) for (const b of choices[1]!) for (const c of choices[2]!) for (const d of choices[3]!) {
      const ramparts = [a, b, c, d].map((face, side) => ({ out: outs[side]!, face }));
      const flaws = flawsOf(ramparts, roads, gates, radius) + Math.abs(turn);
      if (flaws >= least) continue;
      least = flaws;
      best = ramparts;
    }
  }
  return best;
}

export type StoneShape = 'block' | 'tile' | 'tower' | 'earth';

export interface Stone {
  shape: StoneShape;
  foot: THREE.Vector3;
  size: THREE.Vector3;
  turn: number;
  tint: THREE.Color;
  out: THREE.Vector3;
  born: number;
  flight: number;
  luck: number;
}

const COURSES = 3;
const COURSE = 0.22;
const ROOF = 0.32;
const EAVES = 0.8;
const STONE_WIDTH = 0.95;
const TILE_WIDTH = 0.85;
const FRONT = 0.8;
const FRONT_TOWER = 0.72;
const TOWER = new THREE.Vector3(1.9, 1.9, 1.9);
const TOWER_BASE = 0.55;
const ROOTS = 0.06;
const SKID = 1.5;
const HOP = 0.7;
const SLUMP = 2.6;
const SLAM = 0.72;
const FALLEN = 0.65;
const TRAMPLED = 1.35;
const STONES = ['#b6bcc6', '#989ea8', '#d0d3da', '#a2adac'].map((color) => new THREE.Color(color));
const SLATES = ['#a2a2aa', '#8e8e96', '#aeacae'].map((color) => new THREE.Color(color));
const EARTH_TINT = new THREE.Color('#ffffff');
const TOWER_TINT = new THREE.Color('#b4b4b8');
const upward = new THREE.Vector3(0, 1, 0);

const luckOf = (seed: number): number => THREE.MathUtils.euclideanModulo(Math.sin(seed * 12.9898 + 4.1) * 43758.5453, 1);
const slowed = (share: number): number => 1 - (1 - share) ** 3;

/** Every stone of the fortress, standing on the ground, with the moment it takes its place. */
export function stonesOf(center: THREE.Vector3, ramparts: readonly Rampart[], land: (x: number, z: number) => number): Stone[] {
  const stones: Stone[] = [];
  const front = ramparts.reduce((nearest, rampart) => (rampart.out.y > nearest.out.y ? rampart : nearest));
  const add = (stone: Omit<Stone, 'luck'>): void => void stones.push({ ...stone, luck: luckOf(stones.length) });
  ramparts.forEach(({ out, face }, side) => {
    const [before, after] = [ramparts[(side + 3) % 4]!, ramparts[(side + 1) % 4]!];
    const [start, end] = [TOWER_BASE + THICKNESS / 2 - before.face, after.face - THICKNESS / 2 - TOWER_BASE];
    const scale = ramparts[side] === front ? FRONT : 1;
    const turn = Math.atan2(-after.out.y, after.out.x);
    const outward = new THREE.Vector3(out.x, 0, out.y);
    const placeOf = (along: number): THREE.Vector3 => {
      const [x, z] = [center.x + out.x * (face - THICKNESS / 2) + after.out.x * along, center.z + out.y * (face - THICKNESS / 2) + after.out.y * along];
      return new THREE.Vector3(x, land(x, z), z);
    };
    for (let course = 0; course < COURSES; course++) {
      const count = Math.max(2, Math.round((end - start) / STONE_WIDTH));
      const joints = Array.from({ length: count + 1 }, (_, i) => (i === 0 ? start : i === count ? end : start + ((end - start) * (i + (course % 2 ? 0.3 : -0.1) + luckOf(side * 31 + course * 7 + i) * 0.2)) / count));
      for (let i = 0; i < count; i++) {
        const [left, right] = [joints[i]!, joints[i + 1]!];
        const foot = placeOf((left + right) / 2);
        const top = foot.y + (course + 1) * COURSE * scale;
        const bottom = course === 0 ? Math.min(foot.y, placeOf(left).y, placeOf(right).y) - ROOTS : top - COURSE * scale;
        if (course === 0) add({ shape: 'earth', foot: foot.clone().setY(foot.y + 0.03 + (i % 2) * 0.006), size: new THREE.Vector3((right - left) * TRAMPLED, 1, TRAMPLED * 0.9), turn: turn + (i % 3) * Math.PI, tint: EARTH_TINT, out: outward, born: 0, flight: 0.12 });
        const nudge = (luckOf(side + course * 5 + i * 3) - 0.5) * 0.06;
        add({ shape: 'block', foot: foot.addScaledVector(outward, nudge).setY(bottom), size: new THREE.Vector3(right - left, top - bottom, THICKNESS + 0.12 - course * 0.06), turn: turn + (i % 2) * Math.PI, tint: STONES[Math.trunc(luckOf(side * 3 + course * 11 + i) * STONES.length)]!, out: outward, born: 0.1 * course + 0.06 * luckOf(i + side * 9), flight: course === 0 ? 0.12 : 0.24 });
      }
    }
    const count = Math.max(2, Math.round((end - start) / TILE_WIDTH));
    const width = (end - start) / count;
    for (let i = 0; i < count; i++) {
      const foot = placeOf(start + (i + 0.5) * width);
      add({ shape: 'tile', foot: foot.setY(foot.y + COURSES * COURSE * scale), size: new THREE.Vector3(width + 0.03, ROOF * Math.sqrt(scale), EAVES), turn, tint: SLATES[i % SLATES.length]!, out: outward, born: 0.28 + 0.08 * luckOf(i * 5 + side), flight: 0.22 });
    }
    const [x, z] = [placeOf(after.face - THICKNESS / 2).x, placeOf(after.face - THICKNESS / 2).z];
    const lower = ramparts[side] === front || after === front;
    const base = Math.min(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => land(x + i! * TOWER_BASE, z + j! * TOWER_BASE)));
    add({ shape: 'earth', foot: new THREE.Vector3(x, land(x, z) + 0.04, z), size: new THREE.Vector3(2, 1, 2), turn, tint: EARTH_TINT, out: outward, born: 0.36, flight: 0.12 });
    const size = TOWER.clone().setY(TOWER.y * (lower ? FRONT_TOWER : 1) + land(x, z) - base);
    add({ shape: 'tower', foot: new THREE.Vector3(x, base - ROOTS, z), size, turn, tint: TOWER_TINT, out: outward.clone().add(new THREE.Vector3(after.out.x, 0, after.out.y)).normalize(), born: 0.36 + 0.03 * side, flight: 0.2 });
  });
  return stones;
}

/** Puts a stone where it is after some seconds of building; `gone` goes from 0 to 1 while the fortress falls. */
export function pose({ shape, foot, size, turn, out, born, flight, luck }: Stone, seconds: number, gone: number, isStill: boolean): THREE.Matrix4 | null {
  const share = THREE.MathUtils.clamp((seconds - born) / flight, 0, 1);
  if (share <= 0) return null;
  const at = foot.clone();
  const spin = new THREE.Quaternion().setFromAxisAngle(upward, turn);
  const side = new THREE.Vector3(-out.z, 0, out.x);
  if (shape === 'earth') return new THREE.Matrix4().compose(at, spin, size.clone().multiplyScalar(Math.max(0.001, slowed(share) * (1 - THREE.MathUtils.smoothstep(gone, FALLEN, 1)))));
  const isRising = isStill || shape === 'tower' || flight < 0.2;
  if (isRising) at.y -= size.y * (1 - slowed(share));
  else if (share < 1) {
    const hover = foot.clone().addScaledVector(out, 0.3).setY(foot.y + HOP);
    const source = foot.clone().addScaledVector(out, SKID).addScaledVector(side, (luck - 0.5) * SKID).setY(foot.y - 0.9);
    at.copy(source.lerp(hover, slowed(Math.min(1, share / SLAM)))).lerp(foot, Math.max(0, (share - SLAM) / (1 - SLAM)) ** 2);
    spin.premultiply(new THREE.Quaternion().setFromAxisAngle(side, (luck > 0.5 ? 1.5 : -1.5) * (1 - share) ** 1.5));
  }
  if (gone > 0) {
    const fall = THREE.MathUtils.clamp((gone / FALLEN - luck * 0.25) / 0.75, 0, 1);
    at.addScaledVector(out, isStill ? 0 : fall * 0.5 * luck).setY(at.y - SLUMP * fall * fall);
    if (!isStill) spin.premultiply(new THREE.Quaternion().setFromAxisAngle(side, (luck - 0.5) * fall * 1.6));
  }
  return new THREE.Matrix4().compose(at, spin, size);
}
