import { dragonIds, dragons } from './dragons.ts';
import type { DragonDefinition, DragonId } from './dragons.ts';

export type Seat = 0 | 1 | 2 | 3;
export type Fighter = DragonId | `${DragonId}-${Exclude<Seat, 0>}`;
export type Roster<T> = Partial<Record<Fighter, T>>;

export const seats: readonly Seat[] = [0, 1, 2, 3];
export const LEAST_PLAYERS = 2;
export const MOST_PLAYERS = seats.length;

export function fighterOf(breed: DragonId, seat: Seat): Fighter {
  return seat === 0 ? breed : `${breed}-${seat}`;
}

const identities = Object.fromEntries(seats.flatMap((seat) => dragonIds.map((breed) => [fighterOf(breed, seat), { breed, seat }]))) as Record<Fighter, { breed: DragonId; seat: Seat }>;

export const fighterIds = Object.keys(identities) as Fighter[];

export function breedOf(fighter: Fighter): DragonId {
  return identities[fighter].breed;
}

export function seatOf(fighter: Fighter): Seat {
  return identities[fighter].seat;
}

export function dragonOf(fighter: Fighter): DragonDefinition {
  return dragons[breedOf(fighter)];
}

export function fightersOf(roster: Roster<unknown>): Fighter[] {
  return fighterIds.filter((id) => roster[id] !== undefined);
}

export function headcount(fighters: readonly Fighter[]): number {
  return fighters.reduce((most, id) => Math.max(most, seatOf(id) + 1), 1);
}
