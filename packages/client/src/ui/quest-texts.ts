import { biomeRules, counts, dailyIds, dragons, INTACT_LIVES, quests, reached } from '@ryujin/sim';
import type { Biome, Card, DailyId, DragonId, Feats, Quest } from '@ryujin/sim';
import type { QuestLog, QuestStep } from '@ryujin/server/protocol';
import { counted, listed } from './bestiary.ts';
import { enemyTexts } from './cards.ts';
import { describeShards, formatCount } from './summon-texts.ts';

export const dailyTexts: Readonly<Record<DailyId, { name: string; task(goal: number, dragon: DragonId | null): string }>> = {
  explorer: { name: 'Explorateur', task: (goal) => `Gagner ${goal} cartes` },
  bulwark: { name: 'Gardien', task: (goal) => `Vaincre ${goal} ennemis` },
  caster: { name: 'Maître des pouvoirs', task: (goal) => `Utiliser ${goal} pouvoirs` },
  daring: { name: 'Défi relevé', task: () => 'Réussir le défi d’une carte' },
  festive: { name: 'Jour de fête', task: () => 'Gagner une carte avec un événement' },
  intact: { name: 'Sanctuaire solide', task: () => `Gagner une carte avec ${INTACT_LIVES} vies ou plus` },
  hasty: { name: 'Pressé', task: (goal) => `Lancer ${goal} vagues en avance` },
  companion: { name: 'Compagnon du jour', task: (_, dragon) => `Gagner une carte en posant ${dragons[dragon!].name}` },
};

function bossOf(biome: Biome): string {
  const { name } = enemyTexts[biomeRules[biome].finale[0]!.enemy]!;
  return name.charAt(0).toLowerCase() + name.slice(1);
}

export type QuestKind = Quest['kind'];

const kindTexts: Readonly<Record<Exclude<QuestKind, 'boss'>, { task(goal: number): string; feat(goal: number): string }>> = {
  lesson: { task: () => 'Finir le tutoriel', feat: () => 'Tutoriel fini' },
  reach: { task: (goal) => `Gagner une carte de difficulté ${goal}`, feat: (goal) => `Difficulté ${goal} gagnée` },
  rank: { task: (goal) => `Atteindre le niveau ${goal}`, feat: (goal) => `Niveau ${goal} atteint` },
  rare: { task: (goal) => `Fusionner ${goal} fois des dragons rares`, feat: (goal) => `${goal} fusions de dragons rares` },
  epic: { task: (goal) => (goal > 1 ? `Fusionner ${goal} fois des dragons épiques` : 'Fusionner un dragon épique'), feat: (goal) => (goal > 1 ? `${goal} fusions de dragons épiques` : 'Un dragon épique fusionné') },
  souls: { task: (goal) => `Ouvrir ${goal} âmes`, feat: (goal) => `${goal} âmes ouvertes` },
};

export const journeyKinds: readonly QuestKind[] = ['reach', 'boss', 'rank', 'lesson'];
export const successKinds: readonly QuestKind[] = ['rare', 'epic', 'souls'];

export interface QuestLine {
  title: string;
  detail: string;
  progress: number;
  goal: number;
  gain: string;
}

export const describeGain = ({ shards, souls }: Pick<QuestStep, 'shards' | 'souls'>): string => `+${describeShards(shards)}${souls > 0 ? `, ${counted(souls, 'âme')}` : ''}`;

export const describeCount = ({ progress, goal }: Pick<QuestLine, 'progress' | 'goal'>): string => (progress === goal ? 'Terminé' : `${formatCount(progress)} sur ${formatCount(goal)}`);

function describeBosses(steps: readonly Quest[], isPaid: (quest: Quest) => boolean): QuestLine {
  const left = steps.filter((quest) => !isPaid(quest));
  return {
    title: 'Battre le boss de chaque biome',
    detail: left.length > 0 ? `Il reste : ${listed(left.map(({ biome }) => bossOf(biome!)))}.` : '',
    progress: steps.length - left.length,
    goal: steps.length,
    gain: `${describeGain(steps[0]!)} chacun`,
  };
}

export function describeLadder(kind: QuestKind, done: readonly string[], feats: Feats): QuestLine {
  const isPaid = ({ id }: Quest): boolean => done.includes(id);
  const steps = quests.filter((quest) => quest.kind === kind);
  if (kind === 'boss') return describeBosses(steps, isPaid);
  const next = steps.find((quest) => !isPaid(quest)) ?? steps.at(-1)!;
  const paid = steps.filter(isPaid).length;
  return {
    title: kindTexts[kind].task(next.goal),
    detail: steps.length > 1 ? `Palier ${Math.min(paid + 1, steps.length)} sur ${steps.length}` : '',
    progress: isPaid(next) ? next.goal : reached(next, feats),
    goal: next.goal,
    gain: describeGain(next),
  };
}

const isDaily = (id: string): id is DailyId => dailyIds.some((daily) => daily === id);

export function nameStep(id: string): string {
  if (isDaily(id)) return dailyTexts[id].name;
  const quest = quests.find((known) => known.id === id);
  if (!quest) return 'Les 3 quêtes du jour';
  return quest.kind === 'boss' ? `Boss vaincu : ${bossOf(quest.biome)}` : kindTexts[quest.kind].feat(quest.goal);
}

export const describeMoves = (steps: readonly QuestStep[]): string => steps.map(({ id, progress, goal }) => `${nameStep(id)} ${formatCount(progress)}/${formatCount(goal)}`).join(' · ');

export const finishedToday = ({ daily }: QuestLog): number => daily.filter(({ progress, goal }) => progress === goal).length;

export function describeCondition({ daily }: QuestLog): string {
  const difficulty = Math.max(1, ...daily.map((quest) => quest.difficulty));
  return difficulty > 1 ? `Seules comptent les cartes gagnées de difficulté ${difficulty} ou plus.` : 'Seuls les combats gagnés comptent.';
}

export const advances = ({ daily }: QuestLog, card: Pick<Card, 'difficulty'>): boolean => daily.some((quest) => quest.progress < quest.goal && counts(quest, card));

export const describeNews = ({ count, shards }: QuestLog['news']): string => `${count > 1 ? `${formatCount(count)} quêtes finies` : 'Une quête finie'} : +${describeShards(shards)} !`;

export function labelQuests(log: QuestLog): string {
  const today = `Quêtes du jour, ${finishedToday(log)} sur ${log.daily.length}`;
  return log.news.count > 0 ? `${today}, ${counted(log.news.count, 'finie')} depuis ta dernière visite` : today;
}
