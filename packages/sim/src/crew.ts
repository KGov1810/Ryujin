import type { Battle, Ranks } from './battle.ts';
import { recordPlan, scattered, usualCompany } from './bots.ts';
import { dragonIds } from './dragons.ts';
import type { DragonId } from './dragons.ts';
import { breedOf, fighterOf, fightersOf, LEAST_PLAYERS, MOST_PLAYERS, seatOf } from './fighters.ts';
import type { Roster, Seat } from './fighters.ts';
import { EMPTY_FINGERPRINT, mix } from './fingerprint.ts';
import { MAX_FUSIONS } from './gacha.ts';
import type { Fusions } from './gacha.ts';
import { MAX_RANK, teamSize } from './progression.ts';
import type { Recording } from './replay.ts';
import { soulIds } from './souls.ts';
import type { SoulId, Souls } from './souls.ts';
import { FLOORS, floorLevel } from './tower.ts';

const SHARES = [9, 9, 6, 5] as const;
const STRIDE = 7;
const SOULS_EVERY = 3;

export interface Lineup {
  ranks: Ranks;
  fusions: Fusions;
  souls: Souls;
}

export interface Crew {
  ranks: Roster<number>;
  fusions: Roster<number>;
  souls: Roster<SoulId>;
}

export function shareOf(players: number): number {
  return SHARES[Math.max(1, Math.min(players, MOST_PLAYERS)) - 1]!;
}

export function crewTeamSize(rank: number, players: number): number {
  return Math.min(teamSize(rank), shareOf(players));
}

function seated<T>(kept: Partial<Record<DragonId, T>>, seat: Seat): [string, T][] {
  return (Object.entries(kept) as [DragonId, T][]).map(([breed, value]) => [fighterOf(breed, seat), value]);
}

export function enlist(lineups: readonly Lineup[]): Crew {
  const gather = <T>(keptBy: (lineup: Lineup) => Partial<Record<DragonId, T>>): Roster<T> => Object.fromEntries(lineups.flatMap((lineup, seat) => seated(keptBy(lineup), seat as Seat))) as Roster<T>;
  return { ranks: gather(({ ranks }) => ranks), fusions: gather(({ fusions }) => fusions), souls: gather(({ souls }) => souls) };
}

export function lineupOf(crew: Crew, seat: Seat): Lineup {
  const own = <T>(roster: Roster<T>): Partial<Record<DragonId, T>> => Object.fromEntries(fightersOf(roster).filter((id) => seatOf(id) === seat).map((id) => [breedOf(id), roster[id]!]));
  return { ranks: own(crew.ranks), fusions: own(crew.fusions), souls: own(crew.souls) };
}

export function usualCrew(rank: number, players: number): Lineup[] {
  const { team, ranks, fusions } = usualCompany(rank);
  const size = crewTeamSize(rank, players);
  return Array.from({ length: players }, (_, seat) => {
    const mine = Array.from({ length: size }, (_dragon, i) => team[(seat * size + i) % team.length]!);
    return { ranks: Object.fromEntries(mine.map((id) => [id, ranks[id]!])), fusions: Object.fromEntries(mine.map((id) => [id, fusions[id]!])), souls: {} };
  });
}

function referenceLineup(game: number, seat: number, players: number): Lineup {
  const rank = 1 + ((game * 11 + seat * 17) % MAX_RANK);
  const team = Array.from({ length: crewTeamSize(rank, players) }, (_, i) => dragonIds[(game + seat * 2 + i * STRIDE) % dragonIds.length]!);
  return {
    ranks: Object.fromEntries(team.map((id) => [id, rank])),
    fusions: Object.fromEntries(team.map((id, i) => [id, (game + i) % (MAX_FUSIONS + 1)])),
    souls: game % SOULS_EVERY === 0 ? Object.fromEntries(team.map((id, i) => [id, soulIds[(game + seat + i) % soulIds.length]!])) : {},
  };
}

export function playCrewReference(game: number): { battle: Battle; recording: Recording; crew: Crew; seed: number } {
  const players = LEAST_PLAYERS + (game % (MOST_PLAYERS - LEAST_PLAYERS + 1));
  const crew = enlist(Array.from({ length: players }, (_, seat) => referenceLineup(game, seat, players)));
  const level = floorLevel(1 + (game % FLOORS), players);
  const plan = scattered(level, game, fightersOf(crew.ranks)).filter(({ hex }) => hex);
  return { ...recordPlan(level, game, plan, { powers: true, calls: game % 4 < 2, ...crew }), crew, seed: game };
}

export function combineCrewFingerprints(firstGame: number, count: number, start = EMPTY_FINGERPRINT): number {
  let combined = start;
  for (let game = firstGame; game < firstGame + count; game++) combined = mix(combined, playCrewReference(game).battle.fingerprint);
  return combined;
}
