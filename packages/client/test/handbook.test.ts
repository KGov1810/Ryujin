import { biomeRules, eventIds, soulIds, souls, STARTING_TEAM, teamSize } from '@ryujin/sim';
import type { Biome } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { biomeTexts, eventTexts, ruleTexts } from '../src/ui/cards.ts';
import { chapters } from '../src/ui/handbook-texts.ts';

const topicOf = (title: string) => chapters.flatMap(({ topics }) => topics).find((topic) => topic.title === title)!;
const namesOf = (title: string): string[] => topicOf(title).list!.map(([name]) => name);

describe('the handbook', () => {
  it('speaks of every land, event, rule and soul', () => {
    expect(namesOf('Les terres')).toEqual((Object.keys(biomeRules) as Biome[]).map((biome) => biomeTexts[biome].name));
    expect(namesOf('Les boss')).toEqual(['Le Grand Veneur', 'L’Apothicaire', 'Le Harponneur', 'Le Forgeron', 'Raiko']);
    expect(namesOf('Les événements')).toEqual(eventIds.map((id) => eventTexts[id].name));
    expect(namesOf('Les règles')).toEqual(Object.values(ruleTexts).map(({ name }) => name));
    const written = chapters.find(({ id }) => id === 'souls')!.topics.flatMap(({ list = [] }) => list.map(([name]) => name));
    expect(written.sort()).toEqual(soulIds.map((id) => souls[id].name).sort());
  });

  it('gives the figures of the game', () => {
    expect(topicOf('Les boss').text).toContain('60 éclats au lieu de 12');
    expect(topicOf('Fusionner').text).toContain('Il en faut 1, 2, 4, 8, puis 16.');
    expect(topicOf('Les pouvoirs').text).toContain('15 à 30 secondes');
    expect(topicOf('L’équipe').text).toContain('3 dragons au départ, puis 1 de plus tous les 10 niveaux, jusqu’à 9');
    expect([9, 10, 19, 20].map((rank) => teamSize(rank) - STARTING_TEAM)).toEqual([0, 1, 1, 2]);
    expect(topicOf('En trouver').text).toMatch(/12\s%/);
  });

  it('tells the rules of the tower with its own figures', () => {
    expect(topicOf('La tour à plusieurs').text).toContain('de 2 à 4 joueurs');
    expect(topicOf('Vos dragons').list).toEqual([['2 joueurs', '9 dragons chacun au plus.'], ['3 joueurs', '6 dragons chacun au plus.'], ['4 joueurs', '5 dragons chacun au plus.']]);
    expect(topicOf('Combattre ensemble').text).toContain('Seuls les bonus de Kodama et de l’âme Moisson restent à leur joueur.');
    expect(topicOf('Les étages').text).toContain('Il y en a 20');
    expect(topicOf('Les étages').list![0]).toEqual(['Forêt', 'Étages 1 à 4, difficulté 3 à 12. Boss : le Grand Veneur.']);
    expect(topicOf('Les étages').list!.at(-1)).toEqual(['Ciel d’orage', 'Étages 17 à 20, difficulté 51 à 60. Boss : Raiko.']);
    expect(topicOf('Gagner un étage').text).toContain('60 éclats');
  });

  it('stays short, in whole sentences', () => {
    for (const { title, text, list = [] } of chapters.flatMap(({ topics }) => topics)) {
      expect(text.length, title).toBeLessThanOrEqual(230);
      for (const words of [text, ...list.map(([, effect]) => effect)].filter(Boolean)) expect(words, title).toMatch(/^[A-ZÀÉ0-9«].*[.!]$/);
    }
  });

  it('names each topic once', () => {
    const titles = chapters.flatMap(({ topics }) => topics.map(({ title }) => title));
    expect(new Set(titles).size).toBe(titles.length);
  });
});
