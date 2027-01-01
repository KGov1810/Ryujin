import type { Battle } from './battle.ts';
import { biomeRules } from './biomes.ts';
import { isChallengeWon } from './challenges.ts';
import type { DragonId } from './dragons.ts';
import type { Below } from './gacha.ts';
import type { DailyEvent } from './events.ts';
import type { Biome } from './levels.ts';
import { describeFloor } from './tower.ts';
import { describeCard } from './world.ts';
import type { Card } from './world.ts';

export const dailyIds = ['explorer', 'bulwark', 'caster', 'daring', 'festive', 'intact', 'hasty', 'companion'] as const;

export type DailyId = (typeof dailyIds)[number];

export interface DailyQuest {
  id: DailyId;
  goal: number;
  dragon: DragonId | null;
  difficulty: number;
}

export interface QuestContext {
  rank: number;
  difficulty: number;
  owned: readonly DragonId[];
  events: readonly Pick<DailyEvent, 'hex'>[];
}

export const QUESTS_PER_DAY = 3;
export const DAILY_SHARDS = 20;
export const FULL_DAY_SHARDS = 20;
export const INTACT_LIVES = 15;
const FIRST_LONG_QUESTS = 6;
const RANKS_BELOW = 2;
const ONE_CARD_IN = 3;

interface DailyRule {
  goal: number;
  shorter?: number;
  count(battle: Battle, card: Card, dragon: DragonId | null): number;
}

const rules: Readonly<Record<DailyId, DailyRule>> = {
  explorer: { goal: 3, count: () => 1 },
  bulwark: { goal: 600, shorter: 300, count: ({ kills }) => Object.values(kills).reduce((sum, count) => sum + count, 0) },
  caster: { goal: 40, shorter: 15, count: ({ stats }) => stats.powers },
  daring: { goal: 1, count: (battle, { challenge }) => Number(isChallengeWon(battle, challenge)) },
  festive: { goal: 1, count: (_, { event }) => Number(event !== null) },
  intact: { goal: 1, count: ({ lives }) => Number(lives >= INTACT_LIVES) },
  hasty: { goal: 3, count: ({ stats }) => stats.calls },
  companion: { goal: 1, count: ({ stats }, _, dragon) => Number(dragon !== null && stats.placed.includes(dragon)) },
};

function goalOf(id: DailyId, rank: number): number {
  const { goal, shorter = goal } = rules[id];
  return rank < FIRST_LONG_QUESTS ? shorter : goal;
}

export function lowestDifficulty(rank: number, open: readonly number[]): number {
  const hardest = open.toSorted((one, other) => other - one);
  return Math.max(1, Math.min(rank - RANKS_BELOW, hardest[Math.ceil(open.length / ONE_CARD_IN) - 1] ?? 1));
}

export function drawQuests({ rank, difficulty, owned, events }: QuestContext, below: Below): DailyQuest[] {
  const hasEvent = events.some(({ hex }) => describeCard(hex).difficulty >= difficulty);
  const left = dailyIds.filter((id) => id !== 'festive' || hasEvent);
  return Array.from({ length: QUESTS_PER_DAY }, () => {
    const [id] = left.splice(below(left.length), 1) as [DailyId];
    return { id, goal: goalOf(id, rank), dragon: id === 'companion' ? owned[below(owned.length)]! : null, difficulty };
  });
}

export const counts = ({ difficulty }: Pick<DailyQuest, 'difficulty'>, card: Pick<Card, 'difficulty'>): boolean => card.difficulty >= difficulty;

export function progressIn({ id, dragon, difficulty }: DailyQuest, battle: Battle, card: Card): number {
  return battle.status === 'won' && counts({ difficulty }, card) ? rules[id].count(battle, card, dragon) : 0;
}

export const questShards = (done: number): number => done * DAILY_SHARDS + (done === QUESTS_PER_DAY ? FULL_DAY_SHARDS : 0);

export interface Feats {
  lesson: number;
  reach: number;
  rank: number;
  won: number;
  hunts: number;
  events: number;
  challenges: number;
  dragons: number;
  stars: number;
  rare: number;
  epic: number;
  souls: number;
  kinds: number;
  bosses: Biome[];
  climbed: number[];
  lands: Partial<Record<Biome, number>>;
}

export type LadderKind = Exclude<keyof Feats, 'bosses' | 'climbed' | 'lands'>;
export type BiomeKind = 'boss' | 'tower' | 'land';

interface Prize {
  id: string;
  goal: number;
  shards: number;
  souls: number;
}

export type Quest = Prize & ({ kind: LadderKind; biome: null } | { kind: BiomeKind; biome: Biome });

const ladder = (kind: LadderKind, souls: number, ...steps: [goal: number, shards: number, id?: string][]): Quest[] => steps.map(([goal, shards, id = `${kind}-${goal}`]) => ({ id, kind, biome: null, goal, shards, souls }));

const everywhere = (kind: BiomeKind, goal: number, shards: number, souls = 0): Quest[] => (Object.keys(biomeRules) as Biome[]).map((biome) => ({ id: `${kind}-${biome}`, kind, biome, goal, shards, souls }));

export const quests: readonly Quest[] = [
  ...ladder('lesson', 0, [1, 100]),
  ...ladder('reach', 0, [5, 25], [10, 40], [20, 50], [30, 60], [45, 75], [60, 100]),
  ...ladder('won', 0, [10, 20], [25, 30], [50, 40], [100, 50], [200, 75]),
  ...everywhere('land', 5, 30),
  ...everywhere('boss', 1, 50),
  ...everywhere('tower', 1, 0, 1),
  ...ladder('hunts', 0, [5, 50], [15, 75], [30, 100]),
  ...ladder('events', 0, [5, 30], [20, 50], [50, 75]),
  ...ladder('rank', 1, [10, 50], [20, 50], [30, 50], [40, 50], [50, 50], [60, 50]),
  ...ladder('challenges', 0, [10, 30], [30, 60], [75, 100]),
  ...ladder('dragons', 0, [8, 40], [12, 60], [16, 100], [20, 200], [24, 250], [28, 300], [32, 350], [36, 400], [40, 500]),
  ...ladder('stars', 0, [3, 50], [4, 100], [5, 200]),
  ...ladder('rare', 0, [5, 50], [10, 100], [15, 200, 'rare-20']),
  ...ladder('epic', 0, [1, 75], [3, 150], [6, 300, 'epic-10']),
  ...ladder('souls', 0, [10, 50], [25, 100], [50, 200]),
  ...ladder('kinds', 0, [5, 40], [10, 80], [15, 150], [20, 200], [25, 250], [30, 300]),
];

export const questIds: readonly string[] = quests.map(({ id }) => id);

function countOf(quest: Quest, feats: Feats): number {
  if (quest.kind === 'boss') return Number(feats.bosses.includes(quest.biome));
  if (quest.kind === 'tower') return Number(feats.climbed.map(describeFloor).some(({ boss, biome }) => boss && biome === quest.biome));
  return (quest.kind === 'land' ? feats.lands?.[quest.biome] : feats[quest.kind]) ?? 0;
}

export const reached = (quest: Quest, feats: Feats): number => Math.min(quest.goal, countOf(quest, feats));

export const isDone = (quest: Quest, feats: Feats): boolean => reached(quest, feats) === quest.goal;
