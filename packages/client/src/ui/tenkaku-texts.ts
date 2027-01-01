import { crewTeamSize, describeFloor, floorReward, LEAST_PLAYERS, MOST_PLAYERS } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import type { FloorOutcome, Mate, Player, RoomListing, RoomState } from '@ryujin/server/protocol';
import { counted, listed } from './bestiary.ts';
import { biomeTexts } from './cards.ts';
import { bossOf } from './quest-texts.ts';
import { describeShards } from './summon-texts.ts';

export const climbedBy = (player: Player): readonly number[] => player.quests.feats.climbed;

export const closedFloor = 'Cet étage est encore fermé : gagne d’abord celui du dessous.';

export function floorText(floor: number): string {
  const { biome, difficulty } = describeFloor(floor);
  return `Étage ${floor}, ${biomeTexts[biome].name.toLocaleLowerCase('fr')}, difficulté ${difficulty}`;
}

export function floorLabel(floor: number, climbed: readonly number[], isOpen: boolean): string {
  const { boss } = describeFloor(floor);
  return [`Étage ${floor}`, ...(boss ? ['boss'] : []), ...(climbed.includes(floor) ? ['gagné'] : isOpen ? [] : ['fermé'])].join(', ');
}

export function prizeText(floor: number, player: Player): string {
  const { biome, boss } = describeFloor(floor);
  const isFirst = !climbedBy(player).includes(floor);
  const { experience, shards } = floorReward(floor, player.rank, isFirst);
  const foe = boss ? `Boss : ${bossOf(biome)}. ` : '';
  if (!isFirst) return `${foe}Déjà gagné : +${experience}\u00a0d’expérience.`;
  const gains = [`+${experience}\u00a0d’expérience`, describeShards(shards), ...(boss ? ['1 âme scellée'] : [])];
  return `${foe}Première victoire : ${listed(gains)}.`;
}

export function describeClimb({ floor, isFirst, experience, shards }: FloorOutcome): string {
  const gains = isFirst ? `+${experience} d’expérience et ${describeShards(shards)}` : `+${experience} d’expérience`;
  return `Étage ${floor} gagné avec tes amis : ${gains}.`;
}

export const ofName = (name: string): string => (/^[aeiouyàâäæéèêëîïôöœùûü]/i.test(name) ? `d’${name}` : `de ${name}`);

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
