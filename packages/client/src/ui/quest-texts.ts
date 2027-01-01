import { biomeRules, dailyIds, dragons, floorsOf, INTACT_LIVES, quests, reached } from '@ryujin/sim';
import type { Biome, BiomeKind, Card, DailyId, DragonId, Feats, LadderKind, Quest } from '@ryujin/sim';
import type { QuestLog, QuestStep } from '@ryujin/server/protocol';
import { counted, listed } from './bestiary.ts';
import { biomeTexts, enemyTexts } from './cards.ts';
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

export function bossOf(biome: Biome): string {
  return enemyTexts[biomeRules[biome].finale[0]!.enemy]!.name.replace(/^L/, 'l');
}

const summitOf = (biome: Biome): string => `l’étage ${floorsOf(biome).at(-1)}`;

export type QuestKind = Quest['kind'];

const kindTexts: Readonly<Record<LadderKind, { task(goal: number): string; feat(goal: number): string }>> = {
  lesson: { task: () => 'Finir le tutoriel', feat: () => 'Tutoriel fini' },
  reach: { task: (goal) => `Gagner une carte de difficulté ${goal}`, feat: (goal) => `Difficulté ${goal} gagnée` },
  won: { task: (goal) => `Gagner ${goal} cartes`, feat: (goal) => `${goal} cartes gagnées` },
  hunts: { task: (goal) => `Battre ${goal} boss`, feat: (goal) => `${goal} boss battus` },
  events: { task: (goal) => `Gagner ${goal} cartes avec un événement`, feat: (goal) => `${goal} événements gagnés` },
  challenges: { task: (goal) => `Réussir ${goal} défis`, feat: (goal) => `${goal} défis réussis` },
  dragons: { task: (goal) => `Avoir ${goal} dragons différents`, feat: (goal) => `${goal} dragons différents` },
  stars: { task: (goal) => `Fusionner ${goal} fois le même dragon`, feat: (goal) => `Un dragon fusionné ${goal} fois` },
  kinds: { task: (goal) => `Ouvrir ${goal} âmes différentes`, feat: (goal) => `${goal} âmes différentes ouvertes` },
  rank: { task: (goal) => `Atteindre le niveau ${goal}`, feat: (goal) => `Niveau ${goal} atteint` },
  rare: { task: (goal) => `Fusionner ${goal} fois des dragons rares`, feat: (goal) => `${goal} fusions de dragons rares` },
  epic: { task: (goal) => (goal > 1 ? `Fusionner ${goal} fois des dragons épiques` : 'Fusionner un dragon épique'), feat: (goal) => (goal > 1 ? `${goal} fusions de dragons épiques` : 'Un dragon épique fusionné') },
  souls: { task: (goal) => `Ouvrir ${goal} âmes`, feat: (goal) => `${goal} âmes ouvertes` },
};

export const isLocal = (kind: QuestKind): kind is BiomeKind => kind in biomeKindTexts;

const biomeKindTexts: Readonly<Record<BiomeKind, { task(goal: number): string; left(biome: Biome, count: number, goal: number): string; feat(biome: Biome, goal: number): string }>> = {
  boss: { task: () => 'Battre le boss de chaque biome', left: bossOf, feat: (biome) => `Boss vaincu : ${bossOf(biome)}` },
  tower: { task: () => 'Battre les boss de Tenkaku', left: summitOf, feat: (biome) => `Boss de ${summitOf(biome)} vaincu` },
  land: { task: (goal) => `Gagner ${goal} cartes dans chaque biome`, left: (biome, count, goal) => `${biomeTexts[biome].within} (${count}/${goal})`, feat: (biome, goal) => `${goal} cartes gagnées ${biomeTexts[biome].within}` },
};

export const journeyKinds: readonly QuestKind[] = ['reach', 'won', 'land', 'boss', 'tower', 'hunts', 'events', 'rank', 'lesson'];
export const successKinds: readonly QuestKind[] = ['challenges', 'dragons', 'stars', 'rare', 'epic', 'souls', 'kinds'];

export interface QuestLine {
  title: string;
  detail: string;
  progress: number;
  goal: number;
  gain: string;
}

export const describeGain = ({ shards, souls }: Pick<QuestStep, 'shards' | 'souls'>): string => `+${[...(shards > 0 ? [describeShards(shards)] : []), ...(souls > 0 ? [counted(souls, 'âme')] : [])].join(', ')}`;

export const describeCount = ({ progress, goal }: Pick<QuestLine, 'progress' | 'goal'>): string => (progress === goal ? 'Terminé' : `${formatCount(progress)} sur ${formatCount(goal)}`);

function describeBiomes(kind: BiomeKind, steps: readonly Quest[], isPaid: (quest: Quest) => boolean, feats: Feats): QuestLine {
  const left = steps.filter((quest) => !isPaid(quest));
  return {
    title: biomeKindTexts[kind].task(steps[0]!.goal),
    detail: left.length > 0 ? `Il reste : ${listed(left.map((quest) => biomeKindTexts[kind].left(quest.biome!, reached(quest, feats), quest.goal)))}.` : '',
    progress: steps.length - left.length,
    goal: steps.length,
    gain: `${describeGain(steps[0]!)} chacun`,
  };
}

export function describeLadder(kind: QuestKind, done: readonly string[], feats: Feats): QuestLine {
  const isPaid = ({ id }: Quest): boolean => done.includes(id);
  const steps = quests.filter((quest) => quest.kind === kind);
  if (isLocal(kind)) return describeBiomes(kind, steps, isPaid, feats);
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
  return quest.biome ? biomeKindTexts[quest.kind].feat(quest.biome, quest.goal) : kindTexts[quest.kind].feat(quest.goal);
}

export const describeMoves = (steps: readonly QuestStep[]): string => steps.map(({ id, progress, goal }) => `${nameStep(id)} ${formatCount(progress)}/${formatCount(goal)}`).join(' · ');

export const finishedToday = ({ daily }: QuestLog): number => daily.filter(({ progress, goal }) => progress === goal).length;

export function describeCondition({ daily }: QuestLog): string {
  const difficulty = Math.max(1, ...daily.map((quest) => quest.difficulty));
  return difficulty > 1 ? `Gagne des cartes de difficulté ${difficulty} ou plus : une lanterne les signale sur la carte du monde.` : 'Gagne des cartes sur la carte du monde.';
}

export function askedDifficulty({ daily }: QuestLog): number | null {
  const left = daily.filter(({ progress, goal }) => progress < goal);
  return left.length > 0 ? Math.min(...left.map(({ difficulty }) => difficulty)) : null;
}

export function advances(log: QuestLog, { difficulty }: Pick<Card, 'difficulty'>): boolean {
  const asked = askedDifficulty(log);
  return asked !== null && difficulty >= asked;
}

export function explainStill(log: QuestLog, card: Pick<Card, 'difficulty'> | null, steps: readonly QuestStep[]): string {
  const asked = askedDifficulty(log);
  if (asked === null || steps.some(({ id }) => isDaily(id))) return '';
  if (!card) return 'Les étages de Tenkaku ne comptent pas pour les quêtes du jour.';
  return advances(log, card) ? '' : `Trop facile pour les quêtes du jour : il faut une carte de difficulté ${asked} ou plus.`;
}

export const describeNews = ({ count, shards }: QuestLog['news']): string => `${count > 1 ? `${formatCount(count)} quêtes finies` : 'Une quête finie'}${shards > 0 ? ` : +${describeShards(shards)}` : ''} !`;

export function labelQuests(log: QuestLog): string {
  const today = `Quêtes du jour, ${finishedToday(log)} sur ${log.daily.length}`;
  return log.news.count > 0 ? `${today}, ${counted(log.news.count, 'finie')} depuis ta dernière visite` : today;
}
