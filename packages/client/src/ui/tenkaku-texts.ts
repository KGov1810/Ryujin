import { crewTeamSize, describeFloor, LEAST_PLAYERS, MOST_PLAYERS } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import type { Mate, RoomListing, RoomState } from '@ryujin/server/protocol';
import { counted, listed } from './bestiary.ts';
import { biomeTexts } from './cards.ts';

export function floorText(floor: number): string {
  const { biome, difficulty } = describeFloor(floor);
  return `Étage ${floor}, ${biomeTexts[biome].name.toLocaleLowerCase('fr')}, difficulté ${difficulty}`;
}

export function listingText({ mates, isFighting }: RoomListing): string {
  if (isFighting) return 'Combat en cours';
  return `${mates.length} joueur${mates.length > 1 ? 's' : ''} sur ${MOST_PLAYERS}`;
}

export function mateText({ team, isReady, isHere }: Mate, isHost: boolean): string {
  if (!isHere) return 'Absent';
  if (isReady) return `Prêt, ${counted(team.length, 'dragon')}`;
  return isHost ? 'A ouvert le salon' : 'Choisit ses dragons';
}

export function limitOf({ mates, you }: RoomState): number {
  return crewTeamSize(mates[you]!.rank, mates.length);
}

export function teamNote(team: readonly DragonId[], room: RoomState): string {
  const limit = limitOf(room);
  if (team.length > limit) return `À ${room.mates.length} joueurs, chacun prend ${limit} dragons au plus : retires-en ${team.length - limit}.`;
  if (team.length === 0) return 'Choisis au moins un dragon.';
  return '';
}

export function hostNote({ mates }: RoomState): string {
  if (mates.length < LEAST_PLAYERS) return 'Il faut au moins 2 joueurs. Donne ton code à un ami.';
  const [, ...others] = mates;
  const awaited = others.filter(({ isReady, isHere }) => !isReady || !isHere).map(({ name }) => name);
  if (awaited.length === 0) return 'Tout le monde est prêt !';
  return awaited.length === 1 ? `On attend ${awaited[0]}.` : `On attend ${listed(awaited)}.`;
}

export function guestNote({ mates, you }: RoomState): string {
  return mates[you]!.isReady ? `${mates[0]!.name} lance le combat quand tout le monde est prêt.` : '';
}
