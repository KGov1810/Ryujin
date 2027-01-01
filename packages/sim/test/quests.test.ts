import { describe, expect, it } from 'vitest';
import { createBattle, dailyIds, describeCard, dragonIds, dragons, drawQuests, forestEdge, isDone, levelOf, lowestDifficulty, MAX_FUSIONS, playPlan, progressIn, questIds, quests, QUESTS_PER_DAY, questShards, reached, skilled, soulIds, reachablePlaces, spiral, starterIds } from '../src/index.ts';
import type { Battle, Card, DailyId, DailyQuest, Feats, Hex, Quest } from '../src/index.ts';
import { createRandom } from '../src/random.ts';

const DAYS = 20_000;
const farAway = Array.from({ length: 3000 }, (_, place) => spiral(place)).find((hex) => describeCard(hex).difficulty === 28)!;
const veteran = { rank: 30, difficulty: 28, owned: dragonIds, events: [{ hex: farAway }] };
const nobody: Feats = { lesson: 0, reach: 0, rank: 1, won: 0, hunts: 0, events: 0, challenges: 0, dragons: 3, stars: 0, rare: 0, epic: 0, souls: 0, kinds: 0, bosses: [], climbed: [], lands: {} };
const ladders = ['reach', 'won', 'hunts', 'events', 'rank', 'challenges', 'dragons', 'stars', 'rare', 'epic', 'souls', 'kinds'] as const;
const goalsOf = (kind: Quest['kind']): number[] => quests.filter((quest) => quest.kind === kind).map(({ goal }) => goal);
const card = describeCard(spiral(0));

function drawMany(context: Parameters<typeof drawQuests>[0], days = DAYS): DailyQuest[][] {
  const { below } = createRandom(11);
  return Array.from({ length: days }, () => drawQuests(context, below));
}

function fought(changes: Partial<Battle> = {}, stats: Partial<Battle['stats']> = {}): Battle {
  const battle = createBattle(forestEdge, 1);
  return { ...battle, status: 'won', ...changes, stats: { ...battle.stats, ...stats } };
}

const progressOf = (id: DailyId, battle: Battle, on: Card = card, quest: Partial<DailyQuest> = {}): number => progressIn({ id, goal: 1, dragon: null, difficulty: 1, ...quest }, battle, on);

describe('the quests of a day', () => {
  it('come by three, all different', () => {
    for (const drawn of drawMany(veteran, 2000)) {
      expect(drawn).toHaveLength(QUESTS_PER_DAY);
      expect(new Set(drawn.map(({ id }) => id)).size).toBe(QUESTS_PER_DAY);
    }
  });

  it('give every quest the same chance', () => {
    const counts = new Map<DailyId, number>();
    for (const { id } of drawMany(veteran).flat()) counts.set(id, (counts.get(id) ?? 0) + 1);
    expect([...counts.keys()].sort()).toEqual([...dailyIds].sort());
    for (const count of counts.values()) expect(Math.abs(count / DAYS - QUESTS_PER_DAY / dailyIds.length)).toBeLessThan(0.015);
  });

  it('never ask for an event on a day without one, or with events too easy to count', () => {
    for (const events of [[], [{ hex: spiral(1) }]]) expect(new Set(drawMany({ ...veteran, events }, 2000).flat().map(({ id }) => id))).toEqual(new Set(dailyIds.filter((id) => id !== 'festive')));
  });

  it('ask for cards near the level of the player', () => {
    const far = Array<number>(9).fill(40);
    expect([30, 12, 3, 2, 1].map((rank) => lowestDifficulty(rank, far))).toEqual([28, 10, 1, 1, 1]);
    expect(new Set(drawMany(veteran, 20).flat().map(({ difficulty }) => difficulty))).toEqual(new Set([28]));
  });

  it('count at least a third of the open cards, however low the explored lands are for the level', () => {
    expect([lowestDifficulty(30, [13, 13, 9, 8, 7, 7, 6, 5, 5]), lowestDifficulty(30, [4, 2]), lowestDifficulty(30, [1, 1, 1, 1, 1, 1]), lowestDifficulty(30, [])]).toEqual([9, 4, 1, 1]);
    const random = createRandom(5);
    const won: Hex[] = [];
    for (let wins = 0; wins < 120; wins++) {
      const open = reachablePlaces(won);
      const difficulties = open.map((hex) => describeCard(hex).difficulty);
      const asked = lowestDifficulty(60, difficulties);
      expect(difficulties.filter((difficulty) => difficulty >= asked).length).toBeGreaterThanOrEqual(open.length / 3);
      expect(difficulties.filter((difficulty) => difficulty > asked).length).toBeLessThan(open.length / 3);
      won.push(open[random.below(open.length)]!);
    }
  });

  it('ask for a dragon the player owns, and only in the quest of the companion', () => {
    const drawn = drawMany({ ...veteran, owned: starterIds }, 2000).flat();
    expect(new Set(drawn.filter(({ id }) => id === 'companion').map(({ dragon }) => dragon))).toEqual(new Set(starterIds));
    expect(new Set(drawn.filter(({ id }) => id !== 'companion').map(({ dragon }) => dragon))).toEqual(new Set([null]));
  });

  it('are shorter for a beginner', () => {
    const goals = (rank: number): Record<string, number> => Object.fromEntries(drawMany({ ...veteran, rank }, 500).flat().map(({ id, goal }) => [id, goal]));
    expect(goals(5)).toEqual({ explorer: 3, bulwark: 300, caster: 15, daring: 1, festive: 1, intact: 1, hasty: 3, companion: 1 });
    expect(goals(6)).toEqual({ explorer: 3, bulwark: 600, caster: 40, daring: 1, festive: 1, intact: 1, hasty: 3, companion: 1 });
  });
});

describe('a won battle', () => {
  it('counts its victory, its enemies, its powers and its early waves', () => {
    const { kills } = createBattle(forestEdge, 1);
    const battle = fought({ kills: { ...kills, soldier: 40, swarm: 60 } }, { powers: 7, calls: 2 });
    expect([progressOf('explorer', battle), progressOf('bulwark', battle), progressOf('caster', battle), progressOf('hasty', battle)]).toEqual([1, 100, 7, 2]);
  });

  it('counts its challenge only when it is met', () => {
    const untouched = { ...card, challenge: 'untouched' as const };
    expect([20, 19].map((lives) => progressOf('daring', fought({ lives }), untouched))).toEqual([1, 0]);
  });

  it('counts for the day of an event only with one', () => {
    expect([null, 'rain' as const].map((event) => progressOf('festive', fought(), { ...card, event }))).toEqual([0, 1]);
  });

  it('counts as intact from 15 lives', () => {
    expect([14, 15, 20].map((lives) => progressOf('intact', fought({ lives })))).toEqual([0, 1, 1]);
  });

  it('counts for the companion only when that dragon was placed', () => {
    const battle = fought({}, { placed: ['okibi', 'hibana'] });
    expect([progressOf('companion', battle, card, { dragon: 'okibi' }), progressOf('companion', battle, card, { dragon: 'shizuku' })]).toEqual([1, 0]);
  });

  it('counts nothing on a card too easy for the day', () => {
    const battle = fought({ lives: 20 }, { powers: 9, calls: 3, placed: ['okibi'] });
    const on = (difficulty: number): number => progressOf('caster', battle, { ...card, difficulty }, { difficulty: 12 });
    expect([on(1), on(11), on(12), on(40)]).toEqual([0, 0, 9, 9]);
  });

  it('counts nothing when it is lost', () => {
    const lost = { ...fought({ lives: 20 }, { powers: 9, calls: 3, placed: ['okibi'] }), status: 'lost' as const };
    for (const id of dailyIds) expect(progressOf(id, lost, { ...card, event: 'rain' }, { dragon: 'okibi' }), id).toBe(0);
  });

  it('agrees with a battle really played', () => {
    const level = levelOf(card);
    const battle = Array.from({ length: 30 }, (_, seed) => playPlan(level, seed, skilled(level, seed), true)).find(({ status }) => status === 'won')!;
    const leaked = Object.values(battle.stats.leaks).reduce((sum, count) => sum + count, 0);
    expect(progressOf('bulwark', battle)).toBe(battle.spawned - leaked);
    expect(progressOf('caster', battle)).toBe(battle.stats.powers);
  });
});

describe('the quests done once', () => {
  it('have their own names, a goal and a reward', () => {
    expect(new Set(questIds).size).toBe(quests.length);
    for (const { id, goal, shards, souls } of quests) expect(goal > 0 && shards + souls > 0, id).toBe(true);
  });

  it('pay 6 730 shards and 11 sealed souls in all', () => {
    expect(quests.reduce((sum, { shards }) => sum + shards, 0)).toBe(6730);
    expect(quests.reduce((sum, { souls }) => sum + souls, 0)).toBe(11);
  });

  it('ask for more each time, and pay more or the same', () => {
    for (const kind of ladders) {
      const steps = quests.filter((quest) => quest.kind === kind);
      expect(steps.length).toBeGreaterThan(2);
      for (const [i, step] of steps.slice(1).entries()) expect(step.goal > steps[i]!.goal && step.shards >= steps[i]!.shards, step.id).toBe(true);
    }
  });

  it('never ask for more than the game holds', () => {
    const most = (rarity: 'rare' | 'epic'): number => dragonIds.filter((id) => dragons[id].rarity === rarity).length * MAX_FUSIONS;
    for (const rarity of ['rare', 'epic'] as const) expect(Math.max(...goalsOf(rarity))).toBeLessThanOrEqual(most(rarity));
    expect([goalsOf('dragons').at(-1), goalsOf('stars').at(-1), goalsOf('kinds').at(-1)]).toEqual([dragonIds.length, MAX_FUSIONS, soulIds.length]);
  });

  it('keep the name they were paid under when their goal goes down', () => {
    const last = (kind: 'rare' | 'epic') => quests.filter((quest) => quest.kind === kind).map(({ id, goal }) => [id, goal]).at(-1);
    expect([last('rare'), last('epic')]).toEqual([['rare-20', 15], ['epic-10', 6]]);
  });

  it('are done at their goal, not before', () => {
    const [first] = quests.filter(({ kind }) => kind === 'reach');
    expect([4, 5, 9].map((reach) => isDone(first!, { ...nobody, reach }))).toEqual([false, true, true]);
    expect([4, 5, 9].map((reach) => reached(first!, { ...nobody, reach }))).toEqual([4, 5, 5]);
  });

  it('ask for the boss of every biome', () => {
    const bosses = quests.filter(({ kind }) => kind === 'boss');
    expect(bosses.map(({ biome }) => biome)).toEqual(['forest', 'marsh', 'reef', 'volcano', 'storm']);
    expect(bosses.filter((quest) => isDone(quest, { ...nobody, bosses: ['marsh'] })).map(({ id }) => id)).toEqual(['boss-marsh']);
  });

  it('give a sealed soul for each boss at the top of a land of Tenkaku', () => {
    const towers = quests.filter(({ kind }) => kind === 'tower');
    expect(towers.map(({ biome, souls }) => [biome, souls])).toEqual([['forest', 1], ['marsh', 1], ['reef', 1], ['volcano', 1], ['storm', 1]]);
    expect(towers.filter((quest) => isDone(quest, { ...nobody, climbed: [1, 2, 3, 8, 11] })).map(({ id }) => id)).toEqual(['tower-marsh']);
  });

  it('ask for five cards in every biome', () => {
    const lands = quests.filter(({ kind }) => kind === 'land');
    expect(lands.map(({ biome, goal }) => [biome, goal])).toEqual([['forest', 5], ['marsh', 5], ['reef', 5], ['volcano', 5], ['storm', 5]]);
    const feats = { ...nobody, lands: { marsh: 5, reef: 4 } };
    expect(lands.map((quest) => reached(quest, feats))).toEqual([0, 5, 4, 0, 0]);
    expect(lands.filter((quest) => isDone(quest, feats)).map(({ id }) => id)).toEqual(['land-marsh']);
  });

  it('leave a new player with everything to do', () => {
    expect(quests.filter((quest) => isDone(quest, nobody))).toEqual([]);
  });
});

it('pays 80 shards for a full day', () => {
  expect([0, 1, 2, 3].map(questShards)).toEqual([0, 20, 40, 80]);
});
