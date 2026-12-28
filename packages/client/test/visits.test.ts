import type { Player } from '@ryujin/server/protocol';
import { dragonIds, soulIds, starterIds, suits, tipIds } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { mapTexts, soulTexts } from '../src/ui/visit-texts.ts';
import { cardSpot } from '../src/ui/visit.ts';
import type { Box } from '../src/ui/visit.ts';
import { giftOf } from '../src/ui/visits.ts';
import { noQuests } from './players.ts';

const own = (ids: readonly DragonId[]) => ids.map((id) => ({ id, rank: 1, experience: 0, fusions: 0, spares: 0 }));
const newcomer: Player = { name: 'Léa', rank: 1, experience: 0, shards: 0, dragons: own(starterIds), team: [...starterIds], sealed: 0, events: [], quests: noQuests, lesson: null, tips: [...tipIds], eventsEndIn: 3_600_000, souls: [], won: [] };

describe('the card of a visit', () => {
  const [phone, card, margins] = [{ width: 393, height: 852 }, { width: 369, height: 160 }, { top: 59, bottom: 34 }];
  const boxAt = (left: number, top: number, width: number, height: number): Box => ({ left, top, width, height, isRound: false });

  it('stands under what it speaks of, or above when there is no room', () => {
    expect(cardSpot(boxAt(100, 200, 100, 100), card, phone, margins)).toEqual({ left: 12, top: 314 });
    expect(cardSpot(boxAt(20, 600, 350, 200), card, phone, margins)).toEqual({ left: 12, top: 426 });
  });

  it('stands beside it on a phone on its side', () => {
    const side = { width: 852, height: 393 };
    expect(cardSpot(boxAt(500, 20, 340, 360), { width: 340, height: 150 }, side, { top: 0, bottom: 0 })).toEqual({ left: 146, top: 125 });
    expect(cardSpot(boxAt(10, 20, 340, 360), { width: 340, height: 150 }, side, { top: 0, bottom: 0 })).toEqual({ left: 364, top: 125 });
  });

  it('stays on the screen whatever it speaks of', () => {
    for (const light of [null, boxAt(-80, 300, 160, 160), boxAt(360, 300, 160, 160), boxAt(0, 0, 393, 852), boxAt(0, 700, 393, 152)]) {
      const { left, top } = cardSpot(light, card, phone, margins);
      expect([left >= 12, left + card.width <= 381, top >= 71, top + card.height <= 806]).toEqual([true, true, true, true]);
    }
  });

  it('stays in the middle when it speaks of nothing', () => {
    expect(cardSpot(null, card, phone, margins)).toEqual({ left: 12, top: 346 });
  });
});

describe('the dragon that receives the first soul', () => {
  const holding = (...souls: Player['souls']): Player => ({ ...newcomer, souls });

  it('is the first of the team that the last soul suits', () => {
    expect(giftOf(holding({ id: 1, soul: 'mist', dragon: null }, { id: 2, soul: 'force', dragon: null }))).toEqual({ soul: 'force', dragon: 'okibi' });
    for (const soul of soulIds) {
      const gift = giftOf(holding({ id: 1, soul, dragon: null }));
      expect(gift === null || suits(gift.soul, gift.dragon), soul).toBe(true);
      expect(gift === null, soul).toBe(!starterIds.some((id) => suits(soul, id)));
    }
  });

  it('is nobody without a soul, or once a dragon wears one', () => {
    expect(giftOf(newcomer)).toBeNull();
    expect(giftOf(holding({ id: 1, soul: 'force', dragon: 'okibi' }, { id: 2, soul: 'force', dragon: null }))).toBeNull();
  });
});

describe('the texts of the visits', () => {
  it('stay short enough for a small phone', () => {
    const texts = [...Object.values(mapTexts), ...dragonIds.flatMap((dragon) => soulIds.flatMap((soul) => [soulTexts.found(soul, dragon), soulTexts.slot(dragon), soulTexts.worn(soul, dragon)]))];
    for (const text of texts) expect(text.length, text).toBeLessThanOrEqual(170);
  });

  it('name the soul and the dragon', () => {
    expect(soulTexts.found('force', 'okibi')).toBe('Voici ton âme Force. Elle ne sert que si un dragon la porte : donne-la à Okibi.');
    expect(soulTexts.slot('okibi')).toContain('la fiche d’Okibi');
    expect(mapTexts.mist).toContain('5 fois plus d’éclats');
  });
});
