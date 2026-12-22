import type { TerrainDefinition } from '../packages/sim/src/terrains.ts';
import { calibrate, saveForest } from './calibration.ts';
import { growTerrain } from './grow.ts';

const FAIR = { least: 40, most: 110 };
const UNMEASURED = { horde: 100, stampede: 100, raid: 100, siege: 100 };
const families = [
  { count: 12, shortest: 15, longest: 18 },
  { count: 18, shortest: 19, longest: 23 },
  { count: 10, shortest: 24, longest: 30 },
];

const resemblance = (a: readonly string[], b: readonly string[]): number => a.join('').split('').filter((mark, i) => 'S#G'.includes(mark) && 'S#G'.includes(b.join('')[i]!)).length / a.join('').replace(/[^S#G]/g, '').length;

function isFair(rows: readonly string[]): boolean {
  return [false, true].map((twin) => calibrate(rows, 'siege', twin)).every((toughness) => toughness >= FAIR.least && toughness <= FAIR.most);
}

const chosen: TerrainDefinition[] = [];
for (const { count, shortest, longest } of families) {
  let found = 0;
  for (let seed = 1; found < count; seed++) {
    const rows = growTerrain(seed, shortest, longest);
    if (!rows || chosen.some((other) => resemblance(rows, other.rows) > 0.6) || !isFair(rows)) continue;
    chosen.push({ toughness: UNMEASURED, twinToughness: UNMEASURED, rows });
    found += 1;
    console.log(`${chosen.length} terrains, seed ${seed}`);
  }
}
saveForest(chosen);
