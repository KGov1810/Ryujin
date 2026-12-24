import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { casual, describeCard, dragonIds, levelOf, playPlan, sameRank, skilled, soulIds, souls, spiral, starterIds, suits, usualCompany } from '../packages/sim/src/index.ts';
import type { Card, Company, DragonId, SoulId, Souls, Strategy } from '../packages/sim/src/index.ts';

const FIRST_PLACE = 36;
const LAST_PLACE = 468;
const EVERY = 6;
const DENS = 80;
const CARDS = 60;
const CROWDED = [25, 45, 60];
const players: Readonly<Record<string, Strategy>> = { skilled, casual };
const NOBODY = 'none';

interface Result {
  soul: string;
  scene: string;
  player: string;
  won: number;
}

interface Scene {
  name: string;
  place: number;
  company: Company;
  wearer: DragonId;
}

const isPlain = ({ den }: Card): boolean => !den;

function findPlaces(count: number, isWanted: (card: Card) => boolean): number[] {
  const places: number[] = [];
  for (let place = 0; places.length < count; place++) if (isWanted(describeCard(spiral(place)))) places.push(place);
  return places;
}

function smallScenes(): Scene[] {
  const places = Array.from({ length: (LAST_PLACE - FIRST_PLACE) / EVERY }, (_, i) => FIRST_PLACE + i * EVERY);
  return places.flatMap((place) => {
    const { threat, difficulty } = describeCard(spiral(place));
    return dragonIds.map((wearer, i) => {
      const team = starterIds.includes(wearer) ? [...starterIds] : starterIds.map((id, slot) => (slot === (place / EVERY + i) % starterIds.length ? wearer : id));
      return { name: threat, place, wearer, company: { team, ranks: sameRank(team, difficulty), fusions: {} } };
    });
  });
}

const crewScenes = (name: string, places: readonly number[]): Scene[] =>
  places.flatMap((place) => {
    const company = usualCompany(describeCard(spiral(place)).difficulty);
    return company.team.map((wearer) => ({ name, place, wearer, company }));
  });

function allScenes(): Scene[] {
  const crowds = CROWDED.flatMap((rank) => crewScenes(`${usualCompany(rank).team.length} dragons`, findPlaces(CARDS, (card) => isPlain(card) && card.difficulty === rank)));
  return [...smallScenes(), ...crewScenes('boss', findPlaces(DENS, ({ den }) => den)), ...crowds];
}

function play({ name, place, wearer, company: { team, ranks, fusions } }: Scene, soul: SoulId | null): Result[] {
  const level = levelOf(describeCard(spiral(place)));
  const worn: Souls = soul && suits(soul, wearer) ? { [wearer]: soul } : {};
  return Object.entries(players).map(([player, strategy]) => {
    const { status } = playPlan(level, place, strategy(level, place, team), true, ranks, fusions, worn);
    return { soul: soul ?? NOBODY, scene: name, player, won: status === 'won' ? 1 : 0 };
  });
}

function work({ first, every, only }: { first: number; every: number; only: SoulId[] }): void {
  const scenes = allScenes().filter((_, i) => i % every === first);
  parentPort!.postMessage(scenes.flatMap((scene) => [null, ...only].flatMap((soul) => play(scene, soul))));
}

function report(results: readonly Result[], only: readonly SoulId[]): void {
  const small = ['horde', 'stampede', 'raid', 'siege'];
  const crowds = CROWDED.map((rank) => `${usualCompany(rank).team.length} dragons`);
  const views: [string, (result: Result) => boolean][] = [
    ['3 dragons', ({ scene }) => small.includes(scene)],
    ...Object.keys(players).map((name): [string, (result: Result) => boolean] => [name, ({ scene, player }) => small.includes(scene) && player === name]),
    ...[...small, 'boss', ...crowds].map((name): [string, (result: Result) => boolean] => [name, ({ scene }) => scene === name]),
  ];
  const rate = (soul: string, isShown: (result: Result) => boolean): number => {
    const games = results.filter((result) => result.soul === soul && isShown(result));
    return (100 * games.reduce((sum, { won }) => sum + won, 0)) / games.length;
  };
  const line = (soul: string): string => views.map(([name, isShown]) => `${name} ${(rate(soul, isShown) - (soul === NOBODY ? 0 : rate(NOBODY, isShown))).toFixed(1).padStart(5)}`).join('  ');
  console.log(NOBODY.padEnd(28), line(NOBODY));
  for (const soul of only) console.log(`${souls[soul].name} (${souls[soul].rarity})`.padEnd(28), line(soul));
}

function lead(): void {
  const asked = process.argv.slice(2);
  const only = soulIds.filter((id) => asked.length === 0 || asked.includes(id));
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
