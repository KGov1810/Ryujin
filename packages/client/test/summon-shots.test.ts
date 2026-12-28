import { rarities } from '@ryujin/sim';
import type { Rarity } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { flights, gatherings, knocksOf, waits } from '../src/ui/hatch-shots.ts';
import { paceOf, shotAt } from '../src/ui/summon-shots.ts';
import { climbs } from '../src/ui/summon-texts.ts';

const shot = (phase: 'climb' | 'flight', rarity: Rarity, time: number, isFirst = true) => shotAt({ phase, time, rarity, isFirst }, false);
const climb = (rarity: Rarity, time: number, isFirst = true) => shot('climb', rarity, time, isFirst);
const reveal = (rarity: Rarity, time: number) => shotAt({ phase: 'reveal', time, rarity }, false);

describe('the shots of the sanctuary', () => {
  it('keeps the pace of the egg', () => {
    for (const rarity of rarities) expect(climbs[rarity]).toEqual({ light: waits[rarity] - 2000, burst: waits[rarity], end: waits[rarity] + flights[rarity] });
  });

  it('never lights the stone with a colour before the portal shows it', () => {
    for (const rarity of rarities) for (let time = 0; time <= climbs[rarity].burst; time += 10) {
      const { from, to } = climb(rarity, time);
      for (const colour of [from, to]) if (colour) expect(climbs[colour].light).toBeLessThanOrEqual(time);
    }
  });

  it('turns the stone from one colour to the next', () => {
    const { light } = climbs.uncommon;
    expect(climb('rare', light)).toMatchObject({ from: 'common', to: 'uncommon', blend: 0 });
    expect(climb('rare', light + 130).blend).toBe(0.5);
    expect(climb('rare', light + 260).blend).toBe(1);
  });

  it('climbs the same way for every rarity until the next colour could come', () => {
    rarities.slice(0, -1).forEach((rarity, step) => {
      for (let time = 0; time < climbs[rarities[step + 1]!].light; time += 50) expect(climb('legendary', time)).toEqual(climb(rarity, time));
    });
  });

  it('opens the doors a little more at each knock, and never fully before the burst', () => {
    const rests = knocksOf('legendary').map((knock) => climb('legendary', knock + 900).doors.ajar);
    expect(rests).toEqual([...rests].sort((a, b) => a - b));
    expect(new Set(rests).size).toBe(5);
    for (let time = 0; time <= 9000; time += 50) expect(climb('legendary', time).doors.swing).toBe(0);
  });

  it('strikes the doors once per colour', () => {
    expect(climb('epic', 1999).doors.hits).toEqual([0, 0, 0, 0, 0]);
    expect(climb('epic', 2000).doors.hits).toEqual([1, 0, 0, 0, 0]);
    expect(climb('epic', 5500).doors.hits).toEqual([0, 0, expect.closeTo(0, 1), 1, 0]);
  });

  it('slams the doors in the dark just before they open', () => {
    for (const rarity of rarities) expect(climb(rarity, waits[rarity] - 60).doors).toMatchObject({ ajar: 0, hush: 1 });
  });

  it('opens the doors wide in the flight and keeps them open', () => {
    for (const rarity of rarities) {
      expect(shot('flight', rarity, 0).doors.swing).toBe(0);
      expect(shot('flight', rarity, flights[rarity]).doors.swing).toBeCloseTo(1, 1);
      expect(reveal(rarity, 60_000).doors).toMatchObject({ ajar: 0, swing: 1, hush: 0 });
    }
  });

  it('stands still until the seal breaks, then moves closer once', () => {
    expect(climb('epic', 7500 - gatherings.epic).near).toBe(1);
    expect(climb('epic', 7500 - gatherings.epic).doors.seal).toBe(0);
    expect(climb('epic', 7500 - gatherings.epic - 1).doors.seal).toBeLessThan(0);
    expect(shot('flight', 'epic', 0).near).toBeCloseTo(1.08);
    expect(shot('flight', 'epic', 1900).near).toBeCloseTo(1.08);
  });

  it('goes from the wait to the flight, then to the portrait, without a jump', () => {
    for (const rarity of rarities) {
      expect(shot('flight', rarity, 0)).toEqual(climb(rarity, waits[rarity]));
      expect(reveal(rarity, 0)).toEqual(shot('flight', rarity, flights[rarity]));
    }
  });

  it('plays the next dragons two and a half times faster', () => {
    expect([paceOf(true), paceOf(false)]).toEqual([1, 0.4]);
    expect(climb('rare', 1600, false).doors).toEqual(climb('rare', 4000).doors);
    expect(shot('flight', 'rare', 320, false).opening).toEqual(shot('flight', 'rare', 800).opening);
  });

  it('walks to the gate once, then cuts back in front of it', () => {
    expect(climb('common', 0).advance).toBe(0);
    expect(climb('common', 800).advance).toBe(1);
    expect(climb('common', 0, false)).toMatchObject({ advance: 1, cross: 0, from: null, to: null, veil: 1, doors: { ajar: 0, swing: 0 } });
    expect(climb('common', 400, false).veil).toBe(0);
  });

  it('opens from the dark onto the wide view', () => {
    expect(shotAt({ phase: 'rest', time: 0 }, false)).toMatchObject({ advance: 0, veil: 1 });
    expect(shotAt({ phase: 'rest', time: 400 }, false)).toMatchObject({ advance: 0, veil: 0 });
  });

  it('stays in front of the gate until the summary', () => {
    expect(reveal('epic', 60_000)).toMatchObject({ advance: 1, cross: 0, to: 'epic', veil: 0 });
    expect(shotAt({ phase: 'rest', time: 9000 }, false)).toMatchObject({ near: 1, opening: null, doors: { ajar: 0, swing: 0 } });
  });

  it('lowers the lanterns before an epic, more before a legendary, and only then', () => {
    const lanternsOf = (rarity: Rarity, before: number) => climb(rarity, waits[rarity] - before).lanterns;
    expect(lanternsOf('legendary', 1500)).toBe(1);
    expect(lanternsOf('epic', gatherings.epic)).toBe(1);
    expect(lanternsOf('legendary', 1)).toBeCloseTo(0.15);
    expect(lanternsOf('epic', 1)).toBeCloseTo(0.4);
    for (const rarity of ['common', 'uncommon', 'rare'] as const) expect(lanternsOf(rarity, gatherings[rarity] / 2)).toBe(1);
  });

  it('comes to the summary from the dark, with no colour and no dragon', () => {
    expect(shotAt({ phase: 'haul', time: 0 }, false)).toMatchObject({ cross: 1, to: null, tint: 0, opening: null, veil: 1 });
    expect(shotAt({ phase: 'haul', time: 400 }, false).veil).toBeCloseTo(0.4);
  });

  it('stands still with reduced motion', () => {
    const still = (time: number) => shotAt({ phase: 'reveal', time, rarity: 'epic' }, true);
    expect(still(0)).toEqual(still(9000));
    expect(still(0)).toMatchObject({ doors: { swing: 1 }, to: 'epic', blend: 1 });
    expect(Number.isFinite(still(0).opening!.time)).toBe(true);
    expect(shotAt({ phase: 'rest', time: 0 }, true)).toEqual(shotAt({ phase: 'rest', time: 9000 }, true));
  });
});
