import { crewTeamSize, FLOORS, LEAST_PLAYERS, MOST_PLAYERS } from '@ryujin/sim';
import type { DragonId, Lineup, Seat } from '@ryujin/sim';
import { Refusal } from './http.ts';
import type { Mate, RoomListing, RoomState } from './protocol.ts';

export const ABSENCE = 2 * 60 * 1000;

export interface Guest {
  id: string;
  name: string;
  rank: number;
  best: number;
}

export interface Seated extends Guest {
  team: DragonId[];
  lineup: Lineup | null;
  isReady: boolean;
  awaySince: number | null;
}

export interface Lobby {
  rules?: string;
  code: string;
  floor: number;
  mates: Seated[];
  crew: string[] | null;
  isFast: boolean;
}

export const isFighting = ({ crew }: Lobby): boolean => crew !== null;

export function limitOf({ mates }: Lobby, { rank }: Guest): number {
  return crewTeamSize(rank, mates.length);
}

function makeRoom(lobby: Lobby): void {
  for (const mate of lobby.mates) if (mate.team.length > limitOf(lobby, mate)) mate.isReady = false;
}

export function enter(lobby: Lobby, guest: Guest): void {
  const known = lobby.mates.find(({ id }) => id === guest.id);
  if (known) {
    Object.assign(known, guest, { awaySince: null });
    return;
  }
  if (lobby.crew && !lobby.crew.includes(guest.id)) throw new Refusal(409, 'busy');
  if (lobby.mates.length >= MOST_PLAYERS) throw new Refusal(409, 'crowded');
  lobby.mates.push({ ...guest, team: [], lineup: null, isReady: false, awaySince: null });
  makeRoom(lobby);
}

export function fitFloor(lobby: Lobby): void {
  const [host] = lobby.mates;
  if (host && !isFighting(lobby)) lobby.floor = Math.min(lobby.floor, host.best + 1);
}

export function climb(lobby: Lobby): void {
  lobby.floor = Math.min(FLOORS, lobby.floor + 1);
}

export function stepOut(lobby: Lobby, player: string, now: number): void {
  const mate = lobby.mates.find(({ id }) => id === player);
  if (!mate || mate.awaySince !== null) return;
  mate.awaySince = now;
  if (!isFighting(lobby)) mate.isReady = false;
}

export function leave(lobby: Lobby, player: string): void {
  lobby.mates = lobby.mates.filter(({ id }) => id !== player);
}

export function forgetAbsent(lobby: Lobby, now: number): void {
  if (isFighting(lobby) && lobby.mates.some(({ awaySince }) => awaySince === null)) return;
  lobby.mates = lobby.mates.filter(({ awaySince }) => awaySince === null || now - awaySince < ABSENCE);
}

export function nextAbsence(lobby: Lobby): number | null {
  const absences = lobby.mates.flatMap(({ awaySince }) => (awaySince === null ? [] : [awaySince + ABSENCE]));
  if (absences.length === 0) return null;
  if (!isFighting(lobby)) return Math.min(...absences);
  return absences.length === lobby.mates.length ? Math.max(...absences) : null;
}

export function canStart(lobby: Lobby, player: string): boolean {
  const [host, ...others] = lobby.mates;
  if (host?.id !== player || isFighting(lobby) || lobby.mates.length < LEAST_PLAYERS) return false;
  return others.every(({ isReady }) => isReady) && lobby.mates.every((mate) => mate.awaySince === null && mate.lineup !== null && mate.team.length > 0 && mate.team.length <= limitOf(lobby, mate));
}

export const speedOf = ({ isFast }: Lobby): number => (isFast ? 2 : 1);

export function seatsHere({ crew, mates }: Lobby): Seat[] {
  return (crew ?? []).flatMap((player, seat) => (mates.some(({ id, awaySince }) => id === player && awaySince === null) ? [seat as Seat] : []));
}

export function describeLobby(lobby: Lobby, player: string): RoomState {
  const { code, floor, mates } = lobby;
  return {
    code,
    floor,
    mates: mates.map(({ name, rank, best, team, isReady, awaySince }): Mate => ({ name, rank, best, team, isReady, isHere: awaySince === null })),
    you: mates.findIndex(({ id }) => id === player),
    isFighting: isFighting(lobby),
  };
}

export function listingOf(lobby: Lobby): RoomListing {
  const { code, floor, mates } = lobby;
  return { code, floor, mates: mates.map(({ name, awaySince }) => ({ name, isHere: awaySince === null })), isFighting: isFighting(lobby) };
}
