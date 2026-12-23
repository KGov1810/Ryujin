import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { describeCard, dragonIds, dragons, levelOf, playPlan, sameRank, skilled, spiral, starterIds } from '../packages/sim/src/index.ts';
import type { DragonId } from '../packages/sim/src/index.ts';

const FIRST_PLACE = 36;
const LAST_PLACE = 468;
const EVERY = 1;

interface Result {
  dragon: string;
  threat: string;
  won: number;
}

const teamsWith = (dragon: DragonId): DragonId[][] => starterIds.map((replaced) => starterIds.map((id) => (id === replaced ? dragon : id)));

function play(place: number, team: readonly DragonId[]): Omit<Result, 'dragon'> {
  const card = describeCard(spiral(place));
  const level = levelOf(card);
  const { status } = playPlan(level, place, skilled(level, place, team), true, sameRank(team, card.difficulty));
  return { threat: card.threat, won: status === 'won' ? 1 : 0 };
}

function work({ first, every, only }: { first: number; every: number; only: DragonId[] }): void {
  const results: Result[] = [];
  for (let place = FIRST_PLACE + first * EVERY; place < LAST_PLACE; place += every * EVERY) {
    for (let i = 0; i < 3; i++) results.push({ dragon: 'starters', ...play(place, starterIds) });
    for (const dragon of only) for (const team of teamsWith(dragon)) results.push({ dragon, ...play(place, team) });
  }
  parentPort!.postMessage(results);
}

function report(results: readonly Result[], only: readonly DragonId[]): void {
  const threats = ['horde', 'stampede', 'raid', 'siege'];
  const rate = (dragon: string, threat?: string): number => {
    const games = results.filter((result) => result.dragon === dragon && (!threat || result.threat === threat));
    return (100 * games.reduce((sum, { won }) => sum + won, 0)) / games.length;
  };
  const line = (dragon: string): string => `${[undefined, ...threats].map((threat) => `${threat ?? 'all'} ${(dragon === 'starters' ? rate(dragon, threat) : rate(dragon, threat) - rate('starters', threat)).toFixed(1).padStart(6)}`).join('  ')}`;
  console.log('starters'.padEnd(20), line('starters'));
  for (const dragon of only) console.log(`${dragons[dragon].name} (${dragons[dragon].rarity})`.padEnd(20), line(dragon));
}

function lead(): void {
  const asked = process.argv.slice(2);
  const only = dragonIds.filter((id) => (asked.length > 0 ? asked.includes(id) : !starterIds.includes(id)));
  const every = availableParallelism();
  const results: Result[] = [];
  let left = every;
  for (let first = 0; first < every; first++) {
    new Worker(new URL(import.meta.url), { workerData: { first, every, only } }).on('message', (share: Result[]) => {
      results.push(...share);
      left -= 1;
      if (left === 0) report(results, only);
    });
  }
}

if (isMainThread) lead();
else work(workerData as Parameters<typeof work>[0]);
