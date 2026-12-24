import { rarities } from '@ryujin/sim';
import type { Rarity } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { shotAt } from '../src/ui/summon-shots.ts';
import { climbs } from '../src/ui/summon-texts.ts';

const climb = (rarity: Rarity, time: number, isFirst = true) => shotAt({ phase: 'climb', time, rarity, isFirst }, false);

describe('the shots of the sanctuary', () => {
  it('never lights the stone with a colour before the portal shows it', () => {
    for (const rarity of rarities) for (let time = 0; time <= climbs[rarity].burst; time += 10) {
      const { from, to } = climb(rarity, time);
      for (const colour of [from, to]) if (colour) expect(climbs[colour].light).toBeLessThanOrEqual(time);
    }
  });

  it('turns the stone from one colour to the next', () => {
    const { light } = climbs.uncommon;
    expect(climb('rare', light)).toMatchObject({ from: 'common', to: 'uncommon', blend: 0 });
    expect(climb('rare', light + 325).blend).toBe(0.5);
    expect(climb('rare', light + 650).blend).toBe(1);
  });

  it('climbs the same way for every rarity until the next colour could come', () => {
    for (let time = 0; time < climbs.common.burst; time += 50) if (time < climbs.uncommon.light) expect(climb('legendary', time)).toEqual(climb('common', time));
  });

  it('walks to the gate once, then cuts back in front of it', () => {
    expect(climb('common', 0).advance).toBe(0);
    expect(climb('common', 800).advance).toBe(1);
    expect(climb('common', 0, false)).toMatchObject({ advance: 1, cross: 0, from: null, to: null, veil: 1 });
    expect(climb('common', 400, false).veil).toBe(0);
  });

  it('opens from the dark onto the wide view', () => {
    expect(shotAt({ phase: 'rest', time: 0 }, false)).toMatchObject({ advance: 0, veil: 1 });
    expect(shotAt({ phase: 'rest', time: 400 }, false)).toMatchObject({ advance: 0, veil: 0 });
    expect(shotAt({ phase: 'calling', time: 0 }, false)).toMatchObject({ advance: 0, veil: 0 });
  });

  it('goes through the gate when the dragon appears, even after a skip', () => {
    const at = (time: number) => shotAt({ phase: 'reveal', time, rarity: 'epic' }, false);
    expect(at(0)).toMatchObject({ advance: 1, cross: 0 });
    expect(at(620)).toMatchObject({ cross: 1, tint: 1 });
    expect(at(60_000)).toEqual(at(620));
  });

  it('blows the lanterns out just before a legendary, and only then', () => {
    const { burst } = climbs.legendary;
    expect(climb('legendary', burst - 620).lanterns).toBe(1);
    expect(climb('legendary', burst - 200).lanterns).toBe(0);
    expect(climb('epic', climbs.epic.burst).lanterns).toBe(1);
  });

  it('keeps no colour on the summary', () => {
    expect(shotAt({ phase: 'haul', time: 0 }, false)).toMatchObject({ cross: 1, to: null, tint: 0 });
  });

  it('stands still with reduced motion', () => {
    expect(shotAt({ phase: 'reveal', time: 0, rarity: 'epic' }, true)).toEqual(shotAt({ phase: 'reveal', time: 9000, rarity: 'epic' }, true));
    expect(shotAt({ phase: 'rest', time: 0 }, true)).toEqual(shotAt({ phase: 'rest', time: 9000 }, true));
  });
});
