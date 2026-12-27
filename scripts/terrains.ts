import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { biomeRules } from '../packages/sim/src/biomes.ts';
import type { Biome } from '../packages/sim/src/levels.ts';
import type { TerrainDefinition } from '../packages/sim/src/terrains.ts';
import { calibrate, saveTerrains } from './calibration.ts';
import { growTerrain } from './grow.ts';

const FAIR = { least: 40, most: 110 };
const UNMEASURED = { horde: 100, stampede: 100, raid: 100, siege: 100 };
const FIRST_SEED = { forest: 1, marsh: 100_001, reef: 200_001, volcano: 300_001, storm: 400_001 } satisfies Record<Biome, number>;
const families: Record<'forest' | 'other', { count: number; shortest: number; longest: number }[]> = {
  forest: [
    { count: 12, shortest: 15, longest: 18 },
    { count: 18, shortest: 19, longest: 23 },
    { count: 10, shortest: 24, longest: 30 },
  ],
  other: [
    { count: 9, shortest: 15, longest: 18 },
    { count: 12, shortest: 19, longest: 22 },
    { count: 6, shortest: 23, longest: 27 },
  ],
};
const biome = (process.argv[2] ?? 'forest') as Biome;
const others = Object.entries(biomeRules).flatMap(([id, { terrains }]) => (id === biome ? [] : terrains));

const resemblance = (a: readonly string[], b: readonly string[]): number => a.join('').split('').filter((mark, i) => 'S#~@G'.includes(mark) && 'S#~@G'.includes(b.join('')[i]!)).length / a.join('').replace(/[^S#~@G]/g, '').length;

function isFair(rows: readonly string[]): boolean {
  return [false, true].map((twin) => calibrate(biome, rows, 'siege', twin)).every((toughness) => toughness >= FAIR.least && toughness <= FAIR.most);
}

const chosen: TerrainDefinition[] = [];
for (const { count, shortest, longest } of families[biome === 'forest' ? biome : 'other']) {
  let found = 0;
  for (let seed = FIRST_SEED[biome]; found < count; seed++) {
    const rows = growTerrain(biome, seed, shortest, longest);
    if (!rows || [...others, ...chosen].some((other) => resemblance(rows, other.rows) > 0.6) || !isFair(rows)) continue;
    chosen.push({ toughness: UNMEASURED, twinToughness: UNMEASURED, rows });
    found += 1;
    console.log(`${chosen.length} terrains, seed ${seed}`);
  }
}
saveTerrains(biome, chosen);
execFileSync(process.execPath, [fileURLToPath(new URL('calibrate.ts', import.meta.url)), biome], { stdio: 'inherit' });
