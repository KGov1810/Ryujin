import { writeFileSync } from 'node:fs';
import { biomeRules } from '../packages/sim/src/biomes.ts';
import { playPlan, skilled } from '../packages/sim/src/bots.ts';
import { forestEdge } from '../packages/sim/src/levels.ts';
import type { Biome, Level } from '../packages/sim/src/levels.ts';
import { createRandom } from '../packages/sim/src/random.ts';
import { parseTerrain } from '../packages/sim/src/terrains.ts';
import type { TerrainDefinition } from '../packages/sim/src/terrains.ts';
import type { ThreatId } from '../packages/sim/src/threats.ts';
import { groundOf, wavesOf } from '../packages/sim/src/world.ts';

const TARGET = 0.75;
const DIFFICULTY = 8;
const GAMES = 240;
const WARM_UP = 60;
const FIRST_STEP = 0.16;
const LAST_STEP = 0.04;
const threats: ThreatId[] = ['horde', 'stampede', 'raid', 'siege'];

export const resemblance = (a: readonly string[], b: readonly string[]): number => a.join('').split('').filter((mark, i) => 'S#~@G'.includes(mark) && 'S#~@G'.includes(b.join('')[i]!)).length / a.join('').replace(/[^S#~@G]/g, '').length;

function wins(biome: Biome, rows: readonly string[], threat: ThreatId, twin: boolean, toughness: number, seed: number): boolean {
  const level: Level = { ...forestEdge, ...groundOf(biome, parseTerrain(rows), twin), waves: wavesOf(threat, DIFFICULTY, Math.round(toughness), 1, createRandom(seed), biomeRules[biome].locals) };
  return playPlan(level, seed, skilled(level, seed), true).status === 'won';
}

export function calibrate(biome: Biome, rows: readonly string[], threat: ThreatId, twin: boolean): number {
  let toughness = Math.log(100);
  let sum = 0;
  for (let game = 0; game < GAMES; game++) {
    const step = Math.max(LAST_STEP, FIRST_STEP * (1 - game / WARM_UP));
    toughness += step * ((wins(biome, rows, threat, twin, Math.exp(toughness), game + 1) ? 1 : 0) - TARGET);
    if (game >= WARM_UP) sum += toughness;
  }
  return Math.round(Math.exp(sum / (GAMES - WARM_UP)));
}

export function calibrateAll(biome: Biome, rows: readonly string[]): TerrainDefinition {
  const measure = (twin: boolean) => Object.fromEntries(threats.map((threat) => [threat, calibrate(biome, rows, threat, twin)])) as Record<ThreatId, number>;
  return { toughness: measure(false), twinToughness: measure(true), rows };
}

const describe = (values: Readonly<Record<ThreatId, number>>): string => `{ ${threats.map((threat) => `${threat}: ${values[threat]}`).join(', ')} }`;

export function saveTerrains(biome: Biome, terrains: readonly TerrainDefinition[]): void {
  const blocks = terrains.map(({ toughness, twinToughness, rows }) => `  {\n    toughness: ${describe(toughness)},\n    twinToughness: ${describe(twinToughness)},\n    rows: [\n${rows.map((row) => `      '${row}',`).join('\n')}\n    ],\n  },`);
  writeFileSync(new URL(`../packages/sim/src/${biome}.ts`, import.meta.url), `import type { TerrainDefinition } from './terrains.ts';\n\nexport const ${biome}: readonly TerrainDefinition[] = [\n${blocks.join('\n')}\n];\n`);
}
