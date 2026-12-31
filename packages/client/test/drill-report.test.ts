import { careful, dragonIds, recordPlan, replay, sameRank, soulIds, souls, suits, trainingLevel } from '@ryujin/sim';
import type { Battle, DragonId, Recording, SoulId, Souls } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { bareText, describeLoss, effortsOf, gainText, giftText, hurtsMore, measureGain, sureGain } from '../src/ui/drill-report.ts';
import type { Effort } from '../src/ui/drill-report.ts';

const SEED = 9;
const team: DragonId[] = ['okibi', 'shizuku', 'hibana'];
const level = trainingLevel('horde', 6, 12);

function drillWith(worn: Souls, crew = team): { battle: Battle; recording: Recording } {
  return recordPlan(level, SEED, careful(level, SEED, crew), { powers: true, ranks: sameRank(crew, 6), souls: worn });
}

function gainWith(dragon: DragonId, soul: SoulId, crew = team): Promise<number> {
  const { battle, recording } = drillWith({ [dragon]: soul }, crew);
  return measureGain(battle, SEED, recording, { dragon, soul });
}

describe('the damage of a training battle', () => {
  it('ranks the dragons, strongest first', () => {
    const efforts = effortsOf(drillWith({}).battle);
    expect(efforts.map(({ dragon }) => dragon).toSorted()).toEqual([...team].toSorted());
    expect(efforts.map(({ damage }) => damage)).toEqual(efforts.map(({ damage }) => damage).toSorted((a, b) => b - a));
    expect(efforts.every(({ damage, energy, soul }) => damage > 0 && energy === 0 && !soul)).toBe(true);
  });

  it('counts the energy that a soul spared', () => {
    const spared = (worn: Souls, dragon: DragonId): number => effortsOf(drillWith(worn).battle).find((effort) => effort.dragon === dragon)!.energy;
    expect(spared({ okibi: 'harvest' }, 'okibi')).toBeGreaterThan(0);
    expect(spared({ hibana: 'economy' }, 'hibana')).toBeGreaterThan(0);
  });
});

describe('what a soul adds', () => {
  it('is measured apart from luck and from the other dragons', async () => {
    for (const dragon of team) {
      expect(Math.abs((await gainWith(dragon, 'force')) - souls.force.damage!)).toBeLessThanOrEqual(1);
      expect(Math.abs((await gainWith(dragon, 'ryujin')) - sureGain('ryujin', 0))).toBeLessThanOrEqual(1);
    }
  });

  it('counts the drawback of a double-edged soul', async () => {
    for (const [dragon, soul] of [['okibi', 'reckless'], ['okibi', 'ponderous'], ['hibana', 'ponderous']] as const) expect(await gainWith(dragon, soul), `${dragon} ${soul}`).toBeLessThan(souls[soul].damage! - 4);
  });

  it('follows the souls that grow during the battle', async () => {
    const { battle, recording } = drillWith({ okibi: 'growth' });
    expect(battle.dragons.find(({ id }) => id === 'okibi')!.felled).toBeGreaterThan(10);
    expect(await measureGain(battle, SEED, recording, { dragon: 'okibi', soul: 'growth' })).toBeGreaterThan(3);
    const [grown, own] = [await gainWith('okibi', 'devourer'), battle.dragons.find(({ id }) => id === 'okibi')!.felled * souls.devourer.thriving!.damage];
    expect(grown).toBeGreaterThan(own / 4);
    expect(grown).toBeLessThanOrEqual(Math.ceil(own));
  });

  it('grows with the rarity', async () => {
    const gains = await Promise.all((['force', 'fury', 'twin', 'ryujin'] as const).map((soul) => gainWith('hibana', soul)));
    expect(gains).toEqual(gains.toSorted((a, b) => a - b));
    expect(new Set(gains).size).toBe(gains.length);
  });

  it('is never less than what the soul promises, even when its dragon pushes enemies away', async () => {
    for (const dragon of ['hayate', 'kurayami', 'ishigaki'] as const) {
      expect(await gainWith(dragon, 'ryujin', [dragon, 'okibi', 'hibana'])).toBeGreaterThanOrEqual(sureGain('ryujin', 0));
    }
  });

  it('weighs less on a dragon that is already fused', () => {
    expect(sureGain('ryujin', 0)).toBe(80);
    expect(sureGain('ryujin', 5)).toBe(60);
    expect(sureGain('force', 5)).toBe(8);
    expect(sureGain('twin', 0)).toBe(0);
  });

  it('is shown in damage for every soul that hurts more', () => {
    expect(soulIds.filter((id) => !hurtsMore(id))).toEqual(['economy', 'mist', 'wisdom', 'kinship', 'cadence', 'harvest', 'banner', 'hourglass', 'beacon']);
    expect(dragonIds.some((id) => suits('fury', id))).toBe(true);
  });
});

describe('the texts of the report', () => {
  const effort = (soul: SoulId | undefined): Effort => ({ dragon: 'okibi', soul, damage: 100, energy: 7 });

  it('tells what the soul brought, in its own unit', () => {
    expect(giftText(effort(undefined))).toBe('');
    expect(giftText(effort('force'))).toBe('…');
    expect(giftText({ ...effort('force'), damage: 0 })).toBe('');
    expect(giftText(effort('economy'))).toBe('+7\u00a0énergie');
    expect(['cadence', 'kinship', 'banner', 'beacon'].map((soul) => giftText(effort(soul as SoulId)))).toEqual(['recharge', 'aide l’équipe', 'aide l’équipe', 'aide l’équipe']);
    expect(giftText(effort('harvest'))).toBe('+7\u00a0énergie');
    expect(giftText(effort('mist'))).toBe('ralentit');
    expect(giftText(effort('wisdom'))).toBe('hors combat');
    expect([80, 0, -7].map(gainText)).toEqual(['+80\u00a0%', '+0\u00a0%', '−7\u00a0%']);
  });

  it('tells a sanctuary that fell from a battle that lasted too long', () => {
    expect(describeLoss({ lives: 0, wave: 7 })).toBe('Les chasseurs ont pris le sanctuaire à la vague 7.');
    expect(describeLoss({ lives: 3, wave: 7 })).toBe('Le combat a atteint sa limite de 15 minutes, à la vague 7.');
  });

  it('tells how the same battle ends without souls', () => {
    const { battle, recording } = drillWith({});
    expect(replay(level, SEED, battle.ranks, recording)).toMatchObject({ status: battle.status, lives: battle.lives, wave: battle.wave });
    expect(bareText({ status: 'won', lives: 12, wave: 10 })).toBe('Le même combat sans tes âmes\u00a0: victoire avec 12 vies.');
    expect(bareText({ status: 'won', lives: 1, wave: 10 })).toBe('Le même combat sans tes âmes\u00a0: victoire avec 1 vie.');
    expect(bareText({ status: 'lost', lives: 0, wave: 7 })).toBe('Le même combat sans tes âmes\u00a0: défaite à la vague 7.');
  });
});
