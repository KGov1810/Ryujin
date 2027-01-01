import type { Spin, Wheel } from '@ryujin/server/protocol';
import { ODDS_UNIT, prizeIds, prizes } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { middleOf, restOf, slices, sliceUnder, wrap } from '../src/ui/wheel-disc.ts';
import { chances, describeGift, describeSpin, giftsShown, labelWheel, nextAfter } from '../src/ui/wheel-texts.ts';

const spinOf = (part: Partial<Spin> = {}): Spin => ({ prize: 'shards-25', shards: 25, experience: 0, draws: [], isSoulGifted: false, ...part });
const wheelOf = (spins: number, spin: Spin | null = null): Wheel => ({ day: 1, spins, spin });

describe('the disc of the wheel', () => {
  it('gives each prize the size of its chance', () => {
    for (const id of prizeIds) {
      const size = slices.filter(({ prize }) => prize === id).reduce((sum, { from, to }) => sum + to - from, 0);
      expect(size / 360).toBeCloseTo(prizes[id].odds / ODDS_UNIT, 9);
    }
    expect(slices.at(-1)!.to).toBeCloseTo(360, 9);
  });

  it('stops on the prize of the server, well inside its slice', () => {
    for (const id of prizeIds) for (const luck of [0, 0.25, 0.5, 0.75, 0.999]) {
      const rest = restOf(id, () => luck);
      const { prize, from, to } = sliceUnder(rest);
      expect(prize).toBe(id);
      const inside = (wrap(-rest) - from) / (to - from);
      expect(inside).toBeGreaterThanOrEqual(0.19);
      expect(inside).toBeLessThanOrEqual(0.81);
    }
  });

  it('never puts the same prize side by side', () => {
    slices.forEach(({ prize }, index) => expect(prize).not.toBe(slices[(index + 1) % slices.length]!.prize));
  });

  it('reads the slice under the claw', () => {
    for (const slice of slices) expect(sliceUnder(-middleOf(slice))).toBe(slice);
  });
});

describe('the words of the wheel', () => {
  it('show every chance', () => {
    expect(chances.map(({ share }) => share.replace(/\s/g, ' '))).toEqual(['34 %', '23 %', '16 %', '12 %', '6 %', '5 %', '3 %', '1 %']);
  });

  it('tell the prize, then what is left of the day', () => {
    expect(describeSpin(spinOf(), 4, true)).toEqual({ title: '25 éclats !', detail: 'Ils sont déjà dans ta réserve.' });
    expect(describeSpin(spinOf(), 4, false)).toEqual({ title: 'Aujourd’hui : 25 éclats', detail: 'Ils sont déjà dans ta réserve. Prochain tour à minuit.' });
    expect(describeSpin(spinOf({ prize: 'experience', shards: 0, experience: 99 }), 4, true)).toEqual({ title: '99 d’expérience !', detail: 'Elle va à toi et à chaque dragon de ton équipe.' });
    expect(describeSpin(spinOf({ prize: 'experience' }), 4, true).detail).toContain('niveau maximum');
    expect(describeSpin(spinOf({ prize: 'soul', shards: 0, isSoulGifted: true }), 14, true).detail).toBe('Elle t’attend dans « Mes âmes ». Cadeau du 14e tour : une âme scellée en plus.');
  });

  it('keep the summoned dragon secret until it is seen', () => {
    const spin = spinOf({ prize: 'summon', shards: 0, draws: [{ dragon: 'okibi', fate: 'new', shards: 0, at: 1 }] });
    expect(describeSpin(spin, 4, true).detail).not.toContain('Okibi');
    expect(describeSpin(spin, 4, false).detail).toContain('Okibi. Nouveau dragon');
    const extra = spinOf({ prize: 'summon', shards: 0, draws: [{ dragon: 'okibi', fate: 'shards', shards: 15, at: 1 }] });
    expect(describeSpin(extra, 4, false).detail).toBe('Okibi. Doublon en trop\u00a0: +15 éclats. Prochain tour à minuit.');
  });

  it('count the spins before the offered soul', () => {
    expect([0, 1, 5, 6].map((spins) => describeGift(wheelOf(spins)))).toEqual(['Âme offerte dans 7 tours.', 'Âme offerte dans 6 tours.', 'Âme offerte dans 2 tours.', 'Âme offerte au prochain tour.']);
    expect(describeGift(wheelOf(7, spinOf({ isSoulGifted: true })))).toBe('Âme offerte aujourd’hui !');
    expect([wheelOf(3), wheelOf(7), wheelOf(7, spinOf({ isSoulGifted: true }))].map(giftsShown)).toEqual([3, 0, 7]);
  });

  it('lead to the prize', () => {
    expect(nextAfter(spinOf())).toBe('home');
    expect(nextAfter(spinOf({ prize: 'soul', shards: 0 }))).toBe('soul');
    expect(nextAfter(spinOf({ isSoulGifted: true }))).toBe('soul');
    expect(nextAfter(spinOf({ prize: 'summon', draws: [{ dragon: 'okibi', fate: 'new', shards: 0, at: 1 }], isSoulGifted: true }))).toBe('dragon');
    expect([wheelOf(1), wheelOf(1, spinOf())].map(labelWheel)).toEqual(['Roue du jour, un tour t’attend', 'Roue du jour, déjà tournée']);
  });
});
