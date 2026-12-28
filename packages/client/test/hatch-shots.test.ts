import { rarities } from '@ryujin/sim';
import type { Rarity } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { flights, gatherings, hatchAt, knocksOf, waits } from '../src/ui/hatch-shots.ts';
import { lightsOf } from '../src/ui/summon-texts.ts';

const STEP = 10;
const moments = (rarity: Rarity): number[] => Array.from({ length: (waits[rarity] + flights[rarity] + 1000) / STEP + 1 }, (_, step) => step * STEP);

function looks(time: number, rarity: Rarity) {
  const { burst, seal, ...seen } = hatchAt(time, rarity);
  expect(burst).toBe(time - waits[rarity]);
  expect(seal).toBe(burst + gatherings[rarity]);
  return seen;
}

describe('the shots of the hatching', () => {
  it('never shows a colour before its knock', () => {
    for (const rarity of rarities) for (const time of moments(rarity)) {
      const lit = lightsOf(rarity).filter((_, step) => knocksOf(rarity)[step]! <= time);
      expect(hatchAt(time, rarity).colour).toBe(lit.at(-1) ?? null);
      if (time < 2000) expect(hatchAt(time, rarity)).toMatchObject({ colour: null, glow: 0, cracks: [0, 0, 0, 0, 0] });
    }
  });

  it('looks the same for every rarity until the next colour could come', () => {
    rarities.slice(0, -1).forEach((rarity, step) => {
      const next = rarities[step + 1]!;
      for (let time = 0; time <= knocksOf(next).at(-1)!; time += STEP) {
        if (time < knocksOf(next).at(-1)!) expect(looks(time, rarity)).toEqual(looks(time, 'legendary'));
      }
    });
  });

  it('opens the cracks and never closes them', () => {
    for (const rarity of rarities) {
      let before = hatchAt(0, rarity).cracks;
      for (const time of moments(rarity)) {
        const { cracks } = hatchAt(time, rarity);
        cracks.forEach((crack, index) => expect(crack).toBeGreaterThanOrEqual(before[index]!));
        before = cracks;
      }
      expect(hatchAt(waits[rarity], rarity).cracks).toEqual([1, 1, 1, 1, 1]);
    }
  });

  it('breaks the seal just before the burst', () => {
    expect(gatherings).toEqual({ common: 950, uncommon: 950, rare: 500, epic: 500, legendary: 1050 });
    for (const rarity of rarities) for (const time of moments(rarity)) expect(hatchAt(time, rarity).isSealed).toBe(time < waits[rarity] - gatherings[rarity]);
  });

  it('moves closer once, after the seal breaks', () => {
    for (const rarity of rarities) {
      let before = 1;
      for (const time of moments(rarity)) {
        const { near, isSealed, burst } = hatchAt(time, rarity);
        if (isSealed) expect(near).toBe(1);
        if (burst >= 0) expect(near).toBeCloseTo(1.08, 10);
        expect(near).toBeGreaterThanOrEqual(before);
        before = near;
      }
    }
  });

  it('lets the dragon out only after the burst, and home at the end of its flight', () => {
    for (const rarity of rarities) {
      for (const time of moments(rarity)) if (time <= waits[rarity]) expect(hatchAt(time, rarity).head).toBe(0);
      expect(hatchAt(waits[rarity] + flights[rarity] / 2, rarity).head).toBeGreaterThan(0);
      expect(hatchAt(waits[rarity] + flights[rarity], rarity).head).toBe(1);
    }
  });

  it('keeps the lengths of today', () => {
    expect(waits).toEqual({ common: 4000, uncommon: 5000, rare: 6000, epic: 7500, legendary: 9000 });
    expect(flights).toEqual({ common: 1350, uncommon: 1350, rare: 1600, epic: 1900, legendary: 2250 });
    expect(knocksOf('legendary')).toEqual([2000, 3000, 4000, 5500, 7000]);
  });
});
