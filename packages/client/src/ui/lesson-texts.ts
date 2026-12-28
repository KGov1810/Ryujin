import { canUnleash, dragons, quests } from '@ryujin/sim';
import type { Battle, DragonId, LessonStep } from '@ryujin/sim';
import type { Player } from '@ryujin/server/protocol';
import { groundOf, listed } from './bestiary.ts';
import { describeShards } from './summon-texts.ts';

export type LessonPage = LessonStep | 'gift';

export interface PageTexts {
  title: string;
  text: string;
  next: string;
  other: string;
}

const GIFT = quests.find(({ kind }) => kind === 'lesson')!.shards;

const namesOf = ({ team }: Player): string[] => team.map((id) => dragons[id].name);

export function describePage(page: LessonPage, player: Player, isWon: boolean): PageTexts {
  const names = namesOf(player);
  if (page === 0) return { title: 'Bienvenue', text: `${player.name}, je suis Ryujin, le dieu dragon. Des chasseurs approchent de mon sanctuaire : appelle un dragon pour le défendre !`, next: 'Invoquer mon dragon', other: '' };
  if (page === 1) return { title: names[0]!, text: 'Voici ton premier dragon ! Des soldats arrivent : apprends à te battre avec lui. Tu ne peux pas perdre.', next: 'Combattre', other: 'Passer le combat' };
  if (page === 2) return { title: isWon ? 'Bien joué' : 'Ton équipe', text: `${isWon ? 'Le sanctuaire est sauvé, mais d’autres chasseurs arrivent. ' : ''}Deux autres dragons veulent te rejoindre : à trois, vous serez bien plus forts.`, next: 'Invoquer 2 dragons', other: '' };
  return { title: 'Ton équipe', text: `${listed(names)} défendent le sanctuaire. Je t’offre ${describeShards(GIFT)} : de quoi invoquer encore un dragon.`, next: 'Invoquer un dragon', other: 'Plus tard' };
}

export type HintId = 'place' | 'gather' | 'power' | 'defend';

export interface Hint {
  id: HintId;
  text: string;
}

export function hintOf(battle: Battle, dragon: DragonId): Hint {
  const { name, power, holds } = dragons[dragon];
  if (battle.stats.powers > 0) return { id: 'defend', text: 'Bravo ! Son pouvoir se recharge : relance-le dès qu’il brille. Tiens jusqu’à la dernière vague.' };
  if (!battle.dragons.some(({ id }) => id === dragon)) return { id: 'place', text: `Glisse la carte ${name} sur ${groundOf(dragon, battle.level.biome)}${holds ? '' : ', près du chemin'}.` };
  if (canUnleash(battle, dragon) === 'ok') return { id: 'power', text: `Tu as assez d’énergie ! Touche la carte ${power.name} pour lancer son pouvoir.` };
  return { id: 'gather', text: `${name} attaque tout seul. Chaque ennemi vaincu te donne de l’énergie : il en faut ${power.cost} pour son pouvoir.` };
}
