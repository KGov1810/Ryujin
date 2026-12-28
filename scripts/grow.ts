import { fromOffset, hexDistance, hexKey, neighbors, sameHex } from '../packages/sim/src/hex.ts';
import type { Hex } from '../packages/sim/src/hex.ts';
import type { Biome } from '../packages/sim/src/levels.ts';
import { createRandom } from '../packages/sim/src/random.ts';
import type { Random } from '../packages/sim/src/random.ts';
import { findTerrainProblems, TERRAIN_COLUMNS, TERRAIN_ROWS } from '../packages/sim/src/terrains.ts';

const LEAST_MUD = 4;
const TREES = 5;
const SHOALS = { least: 12, most: 20 };
const RODS = 4;

export interface Room {
  dry: { least: number; most: number; shore: number; side: number };
  specials: number;
}

export const CARD_ROOM: Room = { dry: { least: 12, most: 15, shore: 8, side: 4 }, specials: 2 };
export const TOWER_ROOM: Room = { dry: { least: 27, most: 31, shore: 18, side: 8 }, specials: 4 };

const grid: Hex[] = Array.from({ length: TERRAIN_ROWS * TERRAIN_COLUMNS }, (_, i) => fromOffset(i % TERRAIN_COLUMNS, Math.trunc(i / TERRAIN_COLUMNS)));
const inside = new Set(grid.map(hexKey));
const touches = (hex: Hex, cells: readonly Hex[]): number => cells.filter((cell) => hexDistance(cell, hex) === 1).length;

function pick<T>(random: Random, items: readonly T[]): T | undefined {
  return items.length === 0 ? undefined : items[random.below(items.length)];
}

function walk(random: Random, start: Hex, isGoal: (hex: Hex) => boolean, limit: number, sideways: number, blocked: readonly Hex[], allowed: (hex: Hex) => boolean): Hex[] | null {
  const route = [start];
  while (route.length < limit) {
    const head = route[route.length - 1]!;
    if (isGoal(head)) return route;
    const options = neighbors(head).filter((hex) => inside.has(hexKey(hex)) && allowed(hex) && !blocked.some((b) => sameHex(b, hex)) && !route.some((c) => sameHex(c, hex)) && touches(hex, route) === 1);
    const weighted = options.flatMap((hex) => Array.from({ length: hex.r > head.r ? 3 : hex.r === head.r ? sideways : 1 }, () => hex));
    const previous = route[route.length - 2];
    const straight = previous && options.find((hex) => hex.q - head.q === head.q - previous.q && hex.r - head.r === head.r - previous.r);
    const next = straight && random.below(100) < 45 ? straight : pick(random, weighted);
    if (!next) return null;
    route.push(next);
  }
  return null;
}

function soak(random: Random, trail: readonly Hex[], patches: number, marks: Map<string, string>, mark: string): void {
  let from = 2 + random.below(3);
  for (let patch = 0; patch < patches; patch++) {
    const size = 2 + random.below(3);
    if (from + size > trail.length - 2) return;
    for (const hex of trail.slice(from, from + size)) marks.set(hexKey(hex), mark);
    from += size + 3 + random.below(Math.max(1, Math.trunc(trail.length / patches) - 5));
  }
}

interface Sketch {
  random: Random;
  path: readonly Hex[];
  branch: readonly Hex[];
  free: readonly Hex[];
  marks: Map<string, string>;
  room: Room;
}

type Dress = (sketch: Sketch) => boolean;

function take({ random, free, marks }: Sketch, count: number, mark: string, suitable: (hex: Hex) => boolean, among: readonly Hex[] = free): boolean {
  for (let i = 0; i < count; i++) {
    const hex = pick(random, among.filter((cell) => !marks.has(hexKey(cell)) && suitable(cell)));
    if (!hex) return false;
    marks.set(hexKey(hex), mark);
  }
  return true;
}

const apart = ({ marks }: Sketch, mark: string) => (hex: Hex): boolean => !neighbors(hex).some((n) => marks.get(hexKey(n)) === mark);
const nearPath = ({ path }: Sketch, least: number, most: number) => (hex: Hex): boolean => touches(hex, path) >= least && touches(hex, path) <= most;
const countOf = ({ marks }: Sketch, mark: string): number => [...marks.values()].filter((other) => other === mark).length;

function special(sketch: Sketch, among: readonly Hex[] = sketch.free): boolean {
  const near = nearPath(sketch, 1, 2);
  return ['^', '*'].every((mark) => take(sketch, sketch.room.specials, mark, (hex) => near(hex) && apart(sketch, mark)(hex), among));
}

const meadow: Dress = (sketch) => special(sketch) && take(sketch, 6 + sketch.random.below(4), 'o', (hex) => apart(sketch, 'o')(hex) || sketch.random.below(3) === 0);

const islands: Dress = (sketch) => {
  const { random, path, branch, free, marks, room: { dry: wish } } = sketch;
  soak(random, path, 2, marks, '~');
  soak(random, branch, 1, marks, '=');
  if (countOf(sketch, '~') < LEAST_MUD) return false;
  const spring = Math.trunc((path.length * (42 + random.below(17))) / 100);
  marks.set(hexKey(path[spring]!), '@');
  const wanted = wish.least + random.below(wish.most - wish.least + 1);
  const dry: Hex[] = [];
  while (dry.length < wanted) {
    const seed = pick(random, free.filter((hex) => touches(hex, path) > 0 && !dry.some((other) => hexDistance(other, hex) <= 1)));
    if (!seed) return false;
    const island = [seed, ...neighbors(seed).filter((hex) => free.some((cell) => sameHex(cell, hex)) && !dry.some((other) => sameHex(other, hex)))];
    dry.push(...island.slice(0, 1 + random.below(3)).slice(0, wanted - dry.length));
  }
  const shore = dry.filter((hex) => touches(hex, path) > 0);
  const [before, after] = [path.slice(0, spring), path.slice(spring)];
  if (shore.length < wish.shore || [before, after].some((part) => shore.filter((hex) => touches(hex, part) > 0).length < wish.side)) return false;
  if (!special(sketch, dry)) return false;
  for (const hex of dry) if (!marks.has(hexKey(hex))) marks.set(hexKey(hex), '.');
  if (!take(sketch, TREES, 'o', apart(sketch, 'o'))) return false;
  for (const hex of free) if (!marks.has(hexKey(hex))) marks.set(hexKey(hex), 'w');
  return true;
};

const shallows: Dress = (sketch) => {
  if (!meadow(sketch)) return false;
  const { random, path, free, marks } = sketch;
  for (const hex of free) if (!marks.has(hexKey(hex)) && (touches(hex, path) > 1 || (touches(hex, path) === 1 && random.below(5) < 3))) marks.set(hexKey(hex), '_');
  const shoals = countOf(sketch, '_');
  return shoals >= SHOALS.least && shoals <= SHOALS.most;
};

const summits: Dress = (sketch) => {
  const { path, free, marks } = sketch;
  const isRemote = (hex: Hex): boolean => touches(hex, path) === 0 && path.some((cell) => hexDistance(cell, hex) === 2);
  const isAlone = (hex: Hex): boolean => free.every((other) => marks.get(hexKey(other)) !== '!' || hexDistance(other, hex) > 2);
  return take(sketch, RODS, '!', (hex) => isRemote(hex) && isAlone(hex)) && meadow(sketch);
};

const dresses: Readonly<Record<Biome, Dress>> = { forest: meadow, marsh: islands, reef: shallows, volcano: meadow, storm: summits };

export function growTerrain(biome: Biome, seed: number, shortest: number, longest: number, room = CARD_ROOM): string[] | null {
  const random = createRandom(seed);
  const start = fromOffset(random.below(TERRAIN_COLUMNS), 0);
  const path = walk(random, start, (hex) => hex.r === TERRAIN_ROWS - 1, longest + 1, 2 + random.below(9), [], (hex) => hex.r > 0);
  if (!path || path.length < shortest) return null;
  const entrances = grid.filter((hex) => hex.r === 0 && hexDistance(hex, start) >= 3 && touches(hex, path) === 0);
  const secondStart = pick(random, entrances);
  if (!secondStart) return null;
  const joins = (hex: Hex): boolean => touches(hex, path) === 1 && hexDistance(hex, path[0]!) > 1;
  const branch = walk(random, secondStart, joins, 14, 2 + random.below(6), path, (hex) => hex.r > 0 && touches(hex, path) <= 1);
  if (!branch) return null;
  const junction = path.findIndex((hex) => hexDistance(hex, branch[branch.length - 1]!) === 1);
  const total = branch.length + path.length - junction;
  if (total < shortest - 3 || total > longest + 4 || branch.length < 3) return null;
  const used = new Set([...path, ...branch].map(hexKey));
  const free = grid.filter((hex) => !used.has(hexKey(hex)));
  if (free.length < 34) return null;
  const marks = new Map<string, string>([...path.map((hex) => [hexKey(hex), '#'] as const), ...branch.map((hex) => [hexKey(hex), '+'] as const)]);
  marks.set(hexKey(start), 'S').set(hexKey(path[path.length - 1]!), 'G').set(hexKey(secondStart), 's');
  if (!dresses[biome]({ random, path, branch, free, marks, room })) return null;
  const rows = Array.from({ length: TERRAIN_ROWS }, (_, row) => Array.from({ length: TERRAIN_COLUMNS }, (_, column) => marks.get(hexKey(fromOffset(column, row))) ?? '.').join(''));
  return findTerrainProblems(rows).length === 0 ? rows : null;
}
