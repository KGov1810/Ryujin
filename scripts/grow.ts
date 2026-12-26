import { fromOffset, hexDistance, hexKey, neighbors, sameHex } from '../packages/sim/src/hex.ts';
import type { Hex } from '../packages/sim/src/hex.ts';
import { createRandom } from '../packages/sim/src/random.ts';
import type { Random } from '../packages/sim/src/random.ts';
import { findTerrainProblems, TERRAIN_COLUMNS, TERRAIN_ROWS } from '../packages/sim/src/terrains.ts';

const LEAST_MUD = 4;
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

export function growTerrain(seed: number, shortest: number, longest: number, isWet = false): string[] | null {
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
  const take = (count: number, mark: string, suitable: (hex: Hex) => boolean): boolean => {
    for (let i = 0; i < count; i++) {
      const hex = pick(random, free.filter((cell) => !marks.has(hexKey(cell)) && suitable(cell)));
      if (!hex) return false;
      marks.set(hexKey(hex), mark);
    }
    return true;
  };
  const apart = (mark: string) => (hex: Hex): boolean => !neighbors(hex).some((n) => marks.get(hexKey(n)) === mark);
  const nearPath = (least: number, most: number) => (hex: Hex): boolean => touches(hex, path) >= least && touches(hex, path) <= most;
  const placed =
    take(2, '^', (hex) => nearPath(1, 2)(hex) && apart('^')(hex)) &&
    take(2, '*', (hex) => nearPath(1, 2)(hex) && apart('*')(hex)) &&
    take(6 + random.below(4), 'o', (hex) => apart('o')(hex) || random.below(3) === 0);
  if (!placed) return null;
  if (isWet) {
    soak(random, path, 2, marks, '~');
    soak(random, branch, 1, marks, '=');
    if ([...marks.values()].filter((mark) => mark === '~').length < LEAST_MUD) return null;
  }
  const rows = Array.from({ length: TERRAIN_ROWS }, (_, row) => Array.from({ length: TERRAIN_COLUMNS }, (_, column) => marks.get(hexKey(fromOffset(column, row))) ?? '.').join(''));
  return findTerrainProblems(rows).length === 0 ? rows : null;
}
