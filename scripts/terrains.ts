import { writeFileSync } from 'node:fs';
import { casual, playPlan } from '../packages/sim/src/bots.ts';
import { forestEdge } from '../packages/sim/src/levels.ts';
import type { Level } from '../packages/sim/src/levels.ts';
import { parseTerrain } from '../packages/sim/src/terrains.ts';
import { growTerrain } from './grow.ts';

const TARGET = 0.83;
const GAMES = 80;
const QUICK_GAMES = 20;
const PRECISION = 2;
const LIMITS = { least: 60, most: 170 };
const families = [
  { count: 12, shortest: 15, longest: 18 },
  { count: 18, shortest: 19, longest: 23 },
  { count: 10, shortest: 24, longest: 30 },
];

function trial(rows: readonly string[], toughness: number, twin: boolean, games = GAMES): number {
  const { path, detour, obstacles, highlands, circles } = parseTerrain(rows);
  const level: Level = {
    ...forestEdge,
    path,
    ...(twin ? { detour } : {}),
    obstacles,
    highlands,
    circles,
    waves: forestEdge.waves.map((wave) => ({ ...wave, health: Math.trunc(((wave.health ?? 100) * toughness) / 100) })),
  };
  let wins = 0;
  for (let seed = 1; seed <= games; seed++) if (playPlan(level, seed, casual(level, seed), true).status === 'won') wins += 1;
  return wins / games;
}

function calibrate(rows: readonly string[], twin: boolean): number | null {
  let { least, most } = LIMITS;
  if (trial(rows, least, twin, QUICK_GAMES) < TARGET || trial(rows, most, twin, QUICK_GAMES) > TARGET) return null;
  while (most - least > PRECISION) {
    const middle = Math.trunc((least + most) / 2);
    if (trial(rows, middle, twin) >= TARGET) least = middle;
    else most = middle;
  }
  return least;
}

const resemblance = (a: readonly string[], b: readonly string[]): number => a.join('').split('').filter((mark, i) => 'S#G'.includes(mark) && 'S#G'.includes(b.join('')[i]!)).length / a.join('').replace(/[^S#G]/g, '').length;

const chosen: { toughness: number; twinToughness: number; rows: string[] }[] = [];
for (const { count, shortest, longest } of families) {
  let found = 0;
  for (let seed = 1; found < count; seed++) {
    const rows = growTerrain(seed, shortest, longest);
    if (!rows || chosen.some((other) => resemblance(rows, other.rows) > 0.6)) continue;
    const toughness = calibrate(rows, false);
    const twinToughness = toughness && calibrate(rows, true);
    if (!toughness || !twinToughness) continue;
    chosen.push({ toughness, twinToughness, rows });
    found += 1;
    console.log(`${chosen.length}/40 cells ${rows.join('').replace(/[^S#G]/g, '').length} toughness ${toughness} twin ${twinToughness} seed ${seed}`);
  }
}
const lines = chosen.map(({ toughness, twinToughness, rows }) => `  {\n    toughness: ${toughness},\n    twinToughness: ${twinToughness},\n    rows: [\n${rows.map((row) => `      '${row}',`).join('\n')}\n    ],\n  },`);
writeFileSync(new URL('../packages/sim/src/forest.ts', import.meta.url), `import type { TerrainDefinition } from './terrains.ts';\n\nexport const forest: readonly TerrainDefinition[] = [\n${lines.join('\n')}\n];\n`);
