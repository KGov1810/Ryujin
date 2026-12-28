import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { biomeRules, buildableCells, describeFloor, enlist, fightersOf, floorLevel, floors, FLOORS, hexDistance, LEAST_PLAYERS, MOST_PLAYERS, parseTerrain, recordPlan, skilled, spread, usualCrew } from '../packages/sim/src/index.ts';
import type { Biome, Hex } from '../packages/sim/src/index.ts';
import { groundOf } from '../packages/sim/src/world.ts';
import { resemblance } from './calibration.ts';
import { growTerrain, TOWER_ROOM } from './grow.ts';

const TARGET = 0.5;
const GAMES = 400;
const WARM_UP = 80;
const FIRST_STEP = 0.16;
const LAST_STEP = 0.03;
const FIRST_SEED = 500_001;
const LENGTHS = { ordinary: { shortest: 21, longest: 26 }, boss: { shortest: 24, longest: 30 } };
const LEAST_CELLS = 26;
const LEAST_SHORE = 18;
const MOST_ALIKE = 0.6;
const counts = Array.from({ length: MOST_PLAYERS - LEAST_PLAYERS + 1 }, (_, i) => LEAST_PLAYERS + i);

interface Measure {
  floor: number;
  toughness: number[];
}

function isWon(floor: number, players: number, toughness: number, seed: number): boolean {
  const { biome, boss, difficulty } = describeFloor(floor);
  const level = floorLevel(floor, players, toughness);
  const crew = enlist(usualCrew(difficulty, players));
  const strategy = boss && biome === 'marsh' ? spread : skilled;
  return recordPlan(level, seed, strategy(level, seed, fightersOf(crew.ranks)), { powers: true, ...crew }).battle.status === 'won';
}

function calibrate(floor: number, players: number): number {
  let toughness = Math.log(60);
  let sum = 0;
  for (let game = 0; game < GAMES; game++) {
    const step = Math.max(LAST_STEP, FIRST_STEP * (1 - game / WARM_UP));
    toughness += step * ((isWon(floor, players, Math.exp(toughness), game + 1) ? 1 : 0) - TARGET);
    if (game >= WARM_UP) sum += toughness;
  }
  return Math.round(Math.exp(sum / (GAMES - WARM_UP)));
}

function save(grounds: readonly { toughness: readonly number[]; rows: readonly string[] }[]): void {
  const blocks = grounds.map(({ toughness, rows }) => `  {\n    toughness: [${toughness.join(', ')}],\n    rows: [\n${rows.map((row) => `      '${row}',`).join('\n')}\n    ],\n  },`);
  writeFileSync(new URL('../packages/sim/src/floors.ts', import.meta.url), `export interface FloorGround {\n  toughness: readonly number[];\n  rows: readonly string[];\n}\n\nexport const floors: readonly FloorGround[] = [\n${blocks.join('\n')}\n];\n`);
}

function isRoomy(biome: Biome, rows: readonly string[]): boolean {
  const terrain = parseTerrain(rows);
  const cells = buildableCells({ ...floorLevel(1, LEAST_PLAYERS, 100), detour: [], ...groundOf(biome, terrain, false) });
  const isShore = (cell: Hex): boolean => terrain.path.some((step) => hexDistance(step, cell) === 1);
  return cells.length >= LEAST_CELLS && cells.filter(isShore).length >= LEAST_SHORE;
}

function grow(): void {
  const known = Object.values(biomeRules).flatMap(({ terrains }) => terrains.map(({ rows }) => rows));
  const chosen: string[][] = [];
  for (let floor = 1, seed = FIRST_SEED; floor <= FLOORS; seed++) {
    const { biome, boss } = describeFloor(floor);
    const { shortest, longest } = boss ? LENGTHS.boss : LENGTHS.ordinary;
    const rows = growTerrain(biome, seed, shortest, longest, TOWER_ROOM);
    if (!rows || !isRoomy(biome, rows) || [...known, ...chosen].some((other) => resemblance(rows, other) > MOST_ALIKE)) continue;
    chosen.push(rows);
    console.log(`floor ${floor}, seed ${seed}\n${rows.join('\n')}`);
    floor += 1;
  }
  save(chosen.map((rows) => ({ toughness: counts.map(() => 60), rows })));
  execFileSync(process.execPath, [fileURLToPath(import.meta.url)], { stdio: 'inherit' });
}

function work(first: number, every: number): void {
  for (let floor = first; floor <= FLOORS; floor += every) parentPort!.postMessage({ floor, toughness: counts.map((players) => calibrate(floor, players)) } satisfies Measure);
}

function lead(): void {
  const grounds = [...floors];
  const every = availableParallelism();
  let done = 0;
  for (let first = 1; first <= every; first++) {
    const worker = new Worker(new URL(import.meta.url), { workerData: { first, every } });
    worker.on('message', ({ floor, toughness }: Measure) => {
      grounds[floor - 1] = { ...grounds[floor - 1]!, toughness };
      done += 1;
      console.log(`${done}/${FLOORS} floor ${floor} ${toughness.join(' ')}`);
      if (done === FLOORS) save(grounds);
    });
  }
}

if (!isMainThread) work(workerData.first, workerData.every);
else if (process.argv[2] === 'grow') grow();
else lead();
