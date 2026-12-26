import { biomeRules, describeCard, levelOf, spiral, VIAL } from '@ryujin/sim';
import type { Biome, Card } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { biomeTexts, challengeTexts, enemyTexts, eventTexts, noticeOf } from '../src/ui/cards.ts';

const cards = Array.from({ length: 700 }, (_, place) => describeCard(spiral(place)));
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
  });

  it.each(biomes)('name the boss that really wanders in the %s', (biome) => {
    const { groups } = levelOf(describeCard(find(biome, false).hex, 'wanderer')).waves.at(-1)!;
    const boss = enemyTexts[groups[0]!.enemy]!.name;
    expect(eventTexts.wanderer.effect(biome)).toContain(`${boss} arrive en dernière vague.`);
  });

  it('give the same effect to the other events everywhere', () => {
    for (const event of ['rain', 'spirits', 'training'] as const) expect(new Set(biomes.map((biome) => eventTexts[event].effect(biome))).size).toBe(1);
  });

  it('explain the mud exactly where there is some', () => {
    for (const card of cards) expect(biomeTexts[card.biome].ground?.name, `${card.hex.q},${card.hex.r}`).toBe(levelOf(card).mud ? 'Vase' : undefined);
  });

  it('introduce every enemy that only lives in one biome', () => {
    const locals = biomes.flatMap((biome) => [...Object.values(biomeRules[biome].locals).flat(), biomeRules[biome].finale[0]!]);
    for (const { enemy } of locals) expect(enemyTexts[enemy], enemy).toBeDefined();
    for (const biome of biomes) expect(challengeTexts[biomeRules[biome].dare]).toMatch(/^[a-z].*[^.]$/);
  });
});
