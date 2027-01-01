import type { QuestLog } from '@ryujin/server/protocol';
import { dailyIds, questIds, quests } from '@ryujin/sim';
import type { Feats } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { advances, askedDifficulty, dailyTexts, describeCondition, describeCount, describeGain, describeLadder, describeMoves, describeNews, explainStill, finishedToday, journeyKinds, labelQuests, nameStep, successKinds } from '../src/ui/quest-texts.ts';
import { noQuests } from './players.ts';

const feats: Feats = { ...noQuests.feats, reach: 13, rank: 17, rare: 6, souls: 14, bosses: ['forest', 'marsh'], climbed: [], lands: { forest: 9, marsh: 4 } };
const done = ['reach-5', 'reach-10', 'boss-forest', 'boss-marsh', 'rank-10', 'rare-5', 'souls-10'];
const step = (id: string, progress: number, goal: number) => ({ id, progress, goal, shards: 0, souls: 0 });

describe('the quests of the day', () => {
  it('tell what to do in one short sentence', () => {
    expect(dailyIds.map((id) => dailyTexts[id].task(40, 'tsukikage'))).toEqual([
      'Gagner 40 cartes',
      'Vaincre 40 ennemis',
      'Utiliser 40 pouvoirs',
      'Réussir le défi d’une carte',
      'Gagner une carte avec un événement',
      'Gagner une carte avec 15 vies ou plus',
      'Lancer 40 vagues en avance',
      'Gagner une carte en posant Tsukikage',
    ]);
  });

  it('are counted on Home, with the ones finished since the last visit', () => {
    const daily: QuestLog['daily'] = [{ id: 'explorer', dragon: null, goal: 3, difficulty: 1, progress: 3 }, { id: 'hasty', dragon: null, goal: 3, difficulty: 1, progress: 1 }, { id: 'intact', dragon: null, goal: 1, difficulty: 1, progress: 0 }];
    expect(finishedToday({ ...noQuests, daily })).toBe(1);
    expect([0, 1, 8].map((count) => labelQuests({ ...noQuests, daily, news: { count, shards: 0 } }))).toEqual(['Quêtes du jour, 1 sur 3', 'Quêtes du jour, 1 sur 3, 1 finie depuis ta dernière visite', 'Quêtes du jour, 1 sur 3, 8 finies depuis ta dernière visite']);
  });
});

describe('the difficulty of the day', () => {
  const daily = (difficulty: number, progress = 0): QuestLog => ({ ...noQuests, daily: [{ id: 'explorer', dragon: null, goal: 3, difficulty, progress }] });

  it('is told, unless every card counts', () => {
    expect(describeCondition(daily(15))).toBe('Gagne des cartes de difficulté 15 ou plus : une lanterne les signale sur la carte du monde.');
    expect([describeCondition(daily(1)), describeCondition(noQuests)]).toEqual(Array(2).fill('Gagne des cartes sur la carte du monde.'));
  });

  it('tells which cards move a quest', () => {
    expect([14, 15, 30].map((difficulty) => advances(daily(15), { difficulty }))).toEqual([false, true, true]);
    expect(advances(daily(15, 3), { difficulty: 30 })).toBe(false);
    expect([daily(15), daily(15, 3), noQuests].map(askedDifficulty)).toEqual([15, null, null]);
  });

  it('explains a victory that moved no quest of the day', () => {
    const explorer = { id: 'explorer', progress: 1, goal: 3, shards: 0, souls: 0 };
    const ladder = { id: 'rank-10', progress: 10, goal: 10, shards: 50, souls: 1 };
    expect(explainStill(daily(15), { difficulty: 14 }, [ladder])).toBe('Trop facile pour les quêtes du jour : il faut une carte de difficulté 15 ou plus.');
    expect(explainStill(daily(15), null, [])).toBe('Les étages de Tenkaku ne comptent pas pour les quêtes du jour.');
    expect([explainStill(daily(15), { difficulty: 15 }, []), explainStill(daily(15), { difficulty: 20 }, [explorer]), explainStill(daily(15, 3), { difficulty: 2 }, []), explainStill(daily(15, 3), null, [])]).toEqual(['', '', '', '']);
  });
});

describe('the quests done once', () => {
  it('show the next step of each ladder', () => {
    expect(describeLadder('reach', done, feats)).toEqual({ title: 'Gagner une carte de difficulté 20', detail: 'Palier 3 sur 6', progress: 13, goal: 20, gain: '+50 éclats' });
    expect(describeLadder('rank', done, feats)).toEqual({ title: 'Atteindre le niveau 20', detail: 'Palier 2 sur 6', progress: 17, goal: 20, gain: '+50 éclats, 1 âme' });
    expect(describeLadder('epic', done, feats)).toEqual({ title: 'Fusionner un dragon épique', detail: 'Palier 1 sur 3', progress: 0, goal: 1, gain: '+75 éclats' });
    expect(describeLadder('epic', ['epic-1'], { ...feats, epic: 1 }).title).toBe('Fusionner 3 fois des dragons épiques');
  });

  it('name the bosses still to beat', () => {
    expect(describeLadder('boss', done, feats)).toEqual({ title: 'Battre le boss de chaque biome', detail: 'Il reste : le Harponneur, le Forgeron et Raiko.', progress: 2, goal: 5, gain: '+50 éclats chacun' });
    expect(describeLadder('boss', questIds, feats)).toMatchObject({ detail: '', progress: 5, goal: 5 });
    expect(describeLadder('tower', ['tower-forest'], feats)).toEqual({ title: 'Battre les boss de Tenkaku', detail: 'Il reste : l’étage 8, l’étage 12, l’étage 16 et l’étage 20.', progress: 1, goal: 5, gain: '+1 âme chacun' });
  });

  it('count the cards left in each biome', () => {
    expect(describeLadder('land', ['land-forest'], feats)).toEqual({ title: 'Gagner 5 cartes dans chaque biome', detail: 'Il reste : au marais (4/5), sur le récif (0/5), au volcan (0/5) et dans l’orage (0/5).', progress: 1, goal: 5, gain: '+30 éclats chacun' });
  });

  it('are still told by a phone newer than the server', () => {
    const { lands, kinds, ...older } = feats;
    expect(describeLadder('land', [], older as Feats)).toMatchObject({ progress: 0, goal: 5 });
    expect(describeLadder('kinds', [], older as Feats)).toMatchObject({ progress: 0, goal: 5 });
  });

  it('stay finished once every step is paid', () => {
    for (const kind of [...journeyKinds, ...successKinds]) {
      const line = describeLadder(kind, questIds, { ...noQuests.feats });
      expect(line.progress, kind).toBe(line.goal);
      expect(describeCount(line)).toBe('Terminé');
    }
  });

  it('all have their place on the screen', () => {
    expect(new Set(quests.map(({ kind }) => kind))).toEqual(new Set([...journeyKinds, ...successKinds]));
  });
});

describe('a victory', () => {
  it('names every quest it can finish', () => {
    const names = [...dailyIds, ...questIds, 'full-day'].map(nameStep);
    expect(new Set(names).size).toBe(names.length);
    expect(['explorer', 'reach-10', 'rank-20', 'boss-reef', 'tower-reef', 'land-reef', 'hunts-15', 'stars-3', 'rare-20', 'epic-1', 'souls-25', 'full-day'].map(nameStep)).toEqual(['Explorateur', 'Difficulté 10 gagnée', 'Niveau 20 atteint', 'Boss vaincu : le Harponneur', 'Boss de l’étage 12 vaincu', '5 cartes gagnées sur le récif', '15 boss battus', 'Un dragon fusionné 3 fois', '15 fusions de dragons rares', 'Un dragon épique fusionné', '25 âmes ouvertes', 'Les 3 quêtes du jour']);
  });

  it('counts the other ones on one line', () => {
    expect(describeMoves([step('explorer', 2, 3), step('bulwark', 389, 600)])).toBe('Explorateur 2/3 · Gardien 389/600');
  });
});

it('gives the gains with their souls, and the news since the last visit', () => {
  expect([describeGain({ shards: 20, souls: 0 }), describeGain({ shards: 50, souls: 1 })]).toEqual(['+20 éclats', '+50 éclats, 1 âme']);
  expect([describeNews({ count: 1, shards: 20 }), describeNews({ count: 8, shards: 335 })]).toEqual(['Une quête finie : +20 éclats !', '8 quêtes finies : +335 éclats !']);
  expect(describeNews({ count: 1, shards: 0 })).toBe('Une quête finie !');
});
