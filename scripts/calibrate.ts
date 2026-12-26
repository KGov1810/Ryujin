import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { biomeRules } from '../packages/sim/src/biomes.ts';
import type { Biome } from '../packages/sim/src/levels.ts';
import type { TerrainDefinition } from '../packages/sim/src/terrains.ts';
import { calibrateAll, saveTerrains } from './calibration.ts';

interface Share {
  biome: Biome;
  first: number;
  every: number;
}

interface Measure {
  index: number;
  terrain: TerrainDefinition;
}

function work({ biome, first, every }: Share): void {
  const { terrains } = biomeRules[biome];
  for (let index = first; index < terrains.length; index += every) parentPort!.postMessage({ index, terrain: calibrateAll(biome, terrains[index]!.rows) } satisfies Measure);
}

function lead(biome: Biome): void {
  const terrains = [...biomeRules[biome].terrains];
  const every = availableParallelism();
  let done = 0;
  for (let first = 0; first < every; first++) {
    const worker = new Worker(new URL(import.meta.url), { workerData: { biome, first, every } satisfies Share });
    worker.on('message', ({ index, terrain }: Measure) => {
      terrains[index] = terrain;
      done += 1;
      console.log(`${done}/${terrains.length}`, index, JSON.stringify(terrain.toughness), JSON.stringify(terrain.twinToughness));
      if (done === terrains.length) saveTerrains(biome, terrains);
    });
  }
}

if (isMainThread) lead((process.argv[2] ?? 'forest') as Biome);
else work(workerData as Share);
