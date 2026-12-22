import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { forest } from '../packages/sim/src/forest.ts';
import type { TerrainDefinition } from '../packages/sim/src/terrains.ts';
import { calibrateAll, saveForest } from './calibration.ts';

interface Share {
  first: number;
  every: number;
}

interface Measure {
  index: number;
  terrain: TerrainDefinition;
}

function work({ first, every }: Share): void {
  for (let index = first; index < forest.length; index += every) parentPort!.postMessage({ index, terrain: calibrateAll(forest[index]!.rows) } satisfies Measure);
}

function lead(): void {
  const terrains = [...forest];
  const every = availableParallelism();
  let done = 0;
  for (let first = 0; first < every; first++) {
    const worker = new Worker(new URL(import.meta.url), { workerData: { first, every } satisfies Share });
    worker.on('message', ({ index, terrain }: Measure) => {
      terrains[index] = terrain;
      done += 1;
      console.log(`${done}/${terrains.length}`, index, JSON.stringify(terrain.toughness), JSON.stringify(terrain.twinToughness));
      if (done === terrains.length) saveForest(terrains);
    });
  }
}

if (isMainThread) lead();
else work(workerData as Share);
