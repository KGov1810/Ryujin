import { describe, expect, it } from 'vitest';
import { drawPrize, isSoulGifted, ODDS_UNIT, prizeIds, prizes, SPINS_PER_SOUL, spinsBeforeSoul, SUMMON_PRICE } from '../src/index.ts';

describe('the wheel of the day', () => {
  it('shares every chance between its prizes', () => {
    expect(prizeIds.reduce((sum, id) => sum + prizes[id].odds, 0)).toBe(ODDS_UNIT);
  });

  it('gives each prize as often as announced', () => {
    const counts = new Map(prizeIds.map((id) => [id, 0]));
    for (let left = 0; left < ODDS_UNIT; left++) {
      const prize = drawPrize(() => left);
      counts.set(prize, counts.get(prize)! + 1);
    }
    for (const id of prizeIds) expect(counts.get(id)).toBe(prizes[id].odds);
  });

  it('is worth about twenty shards a day', () => {
    const worth = prizeIds.reduce((sum, id) => sum + ((id === 'summon' ? SUMMON_PRICE : prizes[id].shards) * prizes[id].odds) / ODDS_UNIT, 0);
    expect(worth).toBeGreaterThan(17);
    expect(worth).toBeLessThan(21);
  });

  it('offers a soul every seven spins', () => {
    expect(Array.from({ length: 22 }, (_, spins) => spins).filter(isSoulGifted)).toEqual([7, 14, 21]);
    expect([0, 1, 6, 7, 8].map(spinsBeforeSoul)).toEqual([7, 6, 1, 7, 6]);
    expect(SPINS_PER_SOUL).toBe(7);
  });
});
