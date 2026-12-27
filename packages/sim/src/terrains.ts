import { fromOffset, hexDistance, hexKey, neighbors, sameHex } from './hex.ts';
import type { Hex } from './hex.ts';
import type { ThreatId } from './threats.ts';

export const TERRAIN_COLUMNS = 7;
export const TERRAIN_ROWS = 11;

export interface TerrainDefinition {
  toughness: Readonly<Record<ThreatId, number>>;
  twinToughness: Readonly<Record<ThreatId, number>>;
  rows: readonly string[];
}

export interface Terrain {
  path: Hex[];
  detour: Hex[];
  branch: Hex[];
  mud: Hex[];
  water: Hex[];
  spring: Hex | null;
  shoals: Hex[];
  rods: Hex[];
  obstacles: Hex[];
  highlands: Hex[];
  circles: Hex[];
}

function cellsMarked(rows: readonly string[], marks: string): Hex[] {
  return rows.flatMap((line, row) => [...line].flatMap((mark, column) => (marks.includes(mark) ? [fromOffset(column, row)] : [])));
}

function follow(start: Hex, trail: readonly Hex[]): Hex[] {
  const waiting = new Map(trail.map((hex) => [hexKey(hex), hex]));
  const route = [start];
  for (;;) {
    const next = neighbors(route[route.length - 1]!).find((hex) => waiting.has(hexKey(hex)));
    if (!next) return route;
    waiting.delete(hexKey(next));
    route.push(next);
  }
}

export function parseTerrain(rows: readonly string[]): Terrain {
  const [start] = cellsMarked(rows, 'S');
  const [secondStart] = cellsMarked(rows, 's');
  if (!start || !secondStart) throw new Error('A terrain needs two entrances, S and s');
  const path = follow(start, cellsMarked(rows, '#~@G'));
  const branch = follow(secondStart, cellsMarked(rows, '+='));
  const junction = path.findIndex((hex) => hexDistance(hex, branch[branch.length - 1]!) === 1);
  return {
    path,
    detour: [...branch, ...path.slice(junction)],
    branch,
    mud: cellsMarked(rows, '~=@'),
    water: cellsMarked(rows, 'w'),
    spring: cellsMarked(rows, '@')[0] ?? null,
    shoals: cellsMarked(rows, '_'),
    rods: cellsMarked(rows, '!'),
    obstacles: cellsMarked(rows, 'o'),
    highlands: cellsMarked(rows, '^'),
    circles: cellsMarked(rows, '*'),
  };
}

export function findTerrainProblems(rows: readonly string[]): string[] {
  const problems: string[] = [];
  if (rows.length !== TERRAIN_ROWS || rows.some((line) => line.length !== TERRAIN_COLUMNS)) return [`needs ${TERRAIN_ROWS} rows of ${TERRAIN_COLUMNS} cells`];
  if (rows.some((line) => /[^.#~@SGs+=o^*w_!]/.test(line))) problems.push('has an unknown mark');
  for (const mark of 'SGs') if (cellsMarked(rows, mark).length !== 1) problems.push(`needs exactly one ${mark}`);
  if (problems.length > 0) return problems;
  const { path, detour } = parseTerrain(rows);
  const [goal] = cellsMarked(rows, 'G');
  const branch = [...cellsMarked(rows, 's'), ...cellsMarked(rows, '+=')];
  if (!sameHex(path[path.length - 1]!, goal!) || path.length !== cellsMarked(rows, 'S#~@G').length) problems.push('has a broken main path');
  if (path[0]!.r !== 0 || branch[0]!.r !== 0) problems.push('has an entrance away from the top row');
  if (goal!.r !== TERRAIN_ROWS - 1) problems.push('has a sanctuary away from the bottom row');
  for (const [name, route] of [['main path', path], ['second path', detour]] as const) {
    route.forEach((hex, i) => {
      if (i > 0 && hexDistance(hex, route[i - 1]!) !== 1) problems.push(`has a gap in its ${name}`);
      if (route.some((other, j) => j > i + 1 && hexDistance(hex, other) === 1)) problems.push(`has a ${name} that touches itself`);
    });
  }
  if (branch.length + path.length - path.findIndex((hex) => hexDistance(hex, branch[branch.length - 1]!) === 1) !== detour.length) problems.push('has a broken second path');
  return [...new Set(problems)];
}
