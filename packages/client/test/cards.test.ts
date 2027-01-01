import { biomeRules, describeCard, FORGE, HARPOON, LAVA, levelOf, LIGHTNING, SHELL, spiral, TICKS_PER_SECOND, TIDE, VIAL } from '@ryujin/sim';
import type { Biome, Card } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { biomeTexts, challengeTexts, enemyTexts, eventTexts, noticeOf, ruleTexts } from '../src/ui/cards.ts';

const cards = Array.from({ length: 1600 }, (_, place) => describeCard(spiral(place)));
const biomes = Object.keys(biomeRules) as Biome[];
const find = (biome: Biome, den: boolean): Card => cards.find((card) => card.biome === biome && card.den === den)!;

describe('the texts of a card', () => {
  it('say where it is', () => {
    expect(noticeOf({ ...find('forest', false), threat: 'horde' }).name).toBe('Horde en forêt');
    expect(noticeOf({ ...find('marsh', false), threat: 'horde' }).name).toBe('Horde au marais');
  });

  it('name the boss that waits in its den', () => {
    expect(noticeOf(find('forest', true)).name).toBe('Tanière du Grand Veneur');
    const { name, advice } = noticeOf(find('marsh', true));
    expect(name).toBe('Tanière de l’Apothicaire');
    expect(advice).toContain(`Toutes les ${VIAL.every / 20} secondes, sa fiole`);
    expect((['reef', 'volcano', 'storm'] as const).map((biome) => noticeOf(find(biome, true)).name)).toEqual(['Tanière du Harponneur', 'Tanière du Forgeron', 'Tanière de Raiko']);
  });

  it('give the real rhythm of every danger', () => {
    const seconds = (ticks: number): string => `${ticks / TICKS_PER_SECOND} secondes`;
    expect(biomeTexts.reef.ground!.effect).toContain(`toutes les ${seconds(TIDE.every)}, l’eau monte ${seconds(TIDE.ticks)}`);
    expect(biomeTexts.volcano.ground!.effect).toContain(`toutes les ${seconds(LAVA.every)}`);
    expect(biomeTexts.storm.ground!.effect).toContain(`2 fois plus vite pendant ${seconds(LIGHTNING.ticks)}`);
    expect(biomeTexts.reef.den.advice).toContain(`Toutes les ${seconds(HARPOON.every)}, son harpon`);
    expect(biomeTexts.volcano.den.advice).toContain(`Toutes les ${seconds(FORGE.every)}, il met une armure`);
    expect(enemyTexts.plated!.trait).toContain(`après ${SHELL.hits} coups`);
  });

  it.each(biomes)('name the boss that really wanders in the %s', (biome) => {
    const { groups } = levelOf(describeCard(find(biome, false).hex, 'wanderer')).waves.at(-1)!;
    const boss = enemyTexts[groups[0]!.enemy]!.name;
    expect(eventTexts.wanderer.effect(biome)).toContain(`${boss} arrive en dernière vague.`);
  });

  it('give the same effect to the other events everywhere', () => {
    for (const event of ['rain', 'spirits', 'training'] as const) expect(new Set(biomes.map((biome) => eventTexts[event].effect(biome))).size).toBe(1);
  });

  it('explain the ground exactly where it changes the battle', () => {
    for (const card of cards) {
      const { mud, shoals, lava, rods } = levelOf(card);
      expect(biomeTexts[card.biome].ground?.name, `${card.hex.q},${card.hex.r}`).toBe(mud ? 'Eau' : shoals ? 'Marée' : lava ? 'Lave' : rods ? 'Foudre' : undefined);
    }
  });

  it('promise nothing that the rules do not do', () => {
    const gainOf = ({ rule, ...card }: Card): number => levelOf({ ...card, rule }).waves.at(-1)!.health! / levelOf({ ...card, rule: null }).waves.at(-1)!.health!;
    for (const card of cards.filter(({ rule }) => rule === 'fury')) {
      expect(gainOf(card)).toBeGreaterThan(1);
      expect(gainOf(card)).toBeLessThan(1.2);
    }
    expect(ruleTexts.fury.effect).toBe('Les pouvoirs coûtent 30 % de moins, mais les ennemis ont un peu plus de vie.');
    expect(enemyTexts.bearer!.trait).toBe('moitié moins de dégâts, sauf les brûlures et le poison.');
    expect(enemyTexts.berserker!.trait).toBe('aucun dragon ne les ralentit, ne les gèle ni ne les bloque.');
  });

  it('introduce every enemy that only lives in one biome', () => {
    const locals = biomes.flatMap((biome) => [...Object.values(biomeRules[biome].locals).flat().filter(({ ambush }) => !ambush), biomeRules[biome].finale[0]!]);
    for (const { enemy } of locals) expect(enemyTexts[enemy], enemy).toBeDefined();
    for (const biome of biomes) expect(challengeTexts[biomeRules[biome].dare]).toMatch(/^[a-z].*[^.]$/);
  });
});
