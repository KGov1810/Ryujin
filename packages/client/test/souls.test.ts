import { dragonIds, FUSION_DAMAGE, rarities, soulIds, souls, suits } from '@ryujin/sim';
import type { SoulId } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { effectOf, soulShelves, unfitText } from '../src/ui/soul-texts.ts';
import { parseChoice, withSoul } from '../src/ui/training.ts';

const seconds = (ticks: number): number => ticks / 20;

const numbers: Readonly<Record<SoulId, (number | undefined)[]>> = {
  force: [souls.force.damage],
  vivacity: [souls.vivacity.pace],
  economy: [souls.economy.discount],
  mist: [souls.mist.slow!.percent, seconds(souls.mist.slow!.ticks)],
  wisdom: [souls.wisdom.learning],
  piercing: [souls.piercing.damage, souls.piercing.piercing],
  huntress: [souls.huntress.prey!.damage],
  harvest: [souls.harvest.gleaning, 1],
  embers: [seconds(souls.embers.embers!.ticks), souls.embers.embers!.share],
  spyglass: [souls.spyglass.range, souls.spyglass.damage],
  fury: [souls.fury.doubling, 2],
  slayer: [souls.slayer.damage, souls.slayer.prey!.damage],
  twin: [souls.twin.repeating, 2],
  pack: [souls.pack.pack!.damage, souls.pack.pack!.range],
  glutton: [souls.glutton.damage, souls.glutton.toll],
  kinship: [souls.kinship.kinship!.range, souls.kinship.kinship!.gift],
  cadence: [souls.cadence.refresh],
  growth: [souls.growth.thriving!.damage, souls.growth.thriving!.limit],
  reckless: [souls.reckless.damage, -souls.reckless.range!],
  ponderous: [souls.ponderous.damage, -souls.ponderous.pace!],
  banner: [souls.banner.banner!.range, souls.banner.banner!.gift],
  resonance: [souls.resonance.resonance],
  hermit: [souls.hermit.solitude!.damage, souls.hermit.solitude!.range],
  grudge: [souls.grudge.grudge!.damage, souls.grudge.grudge!.limit],
  hourglass: [souls.hourglass.discount, seconds(souls.hourglass.rewinding!)],
  demon: [souls.demon.damage],
  beacon: [souls.beacon.beacon!.range, souls.beacon.beacon!.gift, souls.beacon.kinship!.gift],
  devourer: [souls.devourer.thriving!.damage],
  encore: [souls.encore.damage, seconds(souls.encore.encore!), 2],
  ryujin: [souls.ryujin.fusions, souls.ryujin.fusions! * FUSION_DAMAGE, souls.ryujin.damage],
};

describe('the text of a soul', () => {
  it.each(soulIds)('gives the numbers of %s, in one sentence', (id) => {
    const text = effectOf(id);
    expect(text.match(/\d+(,\d+)?/g)!.map((number) => Number(number.replace(',', '.')))).toEqual(numbers[id]);
    expect(text).toMatch(/^[A-ZÀ-Ý][^.]+\.$/);
    expect(text).not.toMatch(/\d | %|undefined/);
  });

  it('tells which attacks and which enemies are concerned', () => {
    expect(effectOf('force')).toBe(`Ses attaques et son pouvoir font ${souls.force.damage}\u00a0% de dégâts en plus.`);
    for (const id of ['force', 'piercing', 'huntress', 'slayer', 'pack'] as const) expect(effectOf(id)).toContain('Ses attaques et son pouvoir');
    for (const id of ['mist', 'embers', 'fury', 'twin'] as const) expect(effectOf(id)).not.toContain('pouvoir');
    expect(souls.huntress.prey!.kinds).toEqual(['runner', 'glider']);
    expect(effectOf('huntress')).toContain('coureurs et aux planeurs');
    expect(souls.slayer.prey!.kinds).toEqual(['colossus', 'huntsman', 'apothecary', 'harpooner', 'smith', 'commodore']);
    expect(effectOf('slayer')).toContain('colosses et au boss');
  });

  it('explains every soul that does nothing on a dragon', () => {
    const unfit = soulIds.flatMap((soul) => dragonIds.filter((dragon) => !suits(soul, dragon)).map((dragon) => unfitText(soul, dragon)));
    expect(unfit).toEqual([
      'Kurogane traverse déjà les boucliers.',
      'Iai traverse déjà les boucliers.',
      'Ishigaki n’a qu’une case de portée.',
      'Kurogane n’a qu’une case de portée.',
      'Kurayami voit déjà toute la carte.',
      'Kurayami voit déjà toute la carte.',
    ]);
  });
});

it('puts every soul once on its shelf, from common to legendary', () => {
  expect(soulShelves.map(({ rarity }) => rarity)).toEqual(rarities);
  expect(soulShelves.flatMap(({ ids }) => ids).toSorted()).toEqual(soulIds.toSorted());
  for (const { rarity, ids } of soulShelves) expect(ids.every((id) => souls[id].rarity === rarity)).toBe(true);
});

describe('giving a soul', () => {
  it('replaces the soul of the chosen dragons only', () => {
    const worn = { okibi: 'force', sango: 'mist' } as const;
    expect(withSoul(worn, ['okibi'], 'fury')).toEqual({ okibi: 'fury', sango: 'mist' });
    expect(worn).toEqual({ okibi: 'force', sango: 'mist' });
  });

  it('leaves the dragons it does not suit as they are', () => {
    expect(withSoul({ kurayami: 'force' }, ['okibi', 'kurayami'], 'spyglass')).toEqual({ okibi: 'spyglass', kurayami: 'force' });
    expect(withSoul({}, ['okibi', 'kurogane'], 'piercing')).toEqual({ okibi: 'piercing' });
  });

  it('removes the souls of the team', () => {
    expect(Object.keys(withSoul({ okibi: 'force', sango: 'mist' }, ['okibi', 'sango'], null))).toEqual([]);
  });
});

describe('the stored training', () => {
  const read = (part: object) => parseChoice(JSON.stringify({ threat: 'siege', difficulty: 7, team: ['okibi', 'kurogane', 'kurayami'], ...part }));

  it('keeps the souls of the team, even the same one twice', () => {
    expect(read({ souls: { okibi: 'twin', kurayami: 'twin' } })).toEqual({ threat: 'siege', difficulty: 7, team: ['okibi', 'kurogane', 'kurayami'], souls: { okibi: 'twin', kurayami: 'twin' } });
  });

  it('forgets unknown souls, unknown dragons and dragons that left', () => {
    expect(read({ souls: { okibi: 'luck', kurogane: 'toString', smaug: 'force', sango: 'force', kurayami: 'fury' } }).souls).toEqual({ kurayami: 'fury' });
  });

  it('forgets the souls that do not suit their dragon', () => {
    expect(read({ souls: { kurogane: 'piercing', kurayami: 'spyglass', okibi: 'spyglass' } }).souls).toEqual({ okibi: 'spyglass' });
  });

  it.each([{}, { souls: null }, { souls: 'force' }, { souls: ['force'] }, { souls: { okibi: null } }])('starts without souls from %j', (part) => {
    expect(read(part)).toEqual({ threat: 'siege', difficulty: 7, team: ['okibi', 'kurogane', 'kurayami'], souls: {} });
  });

  it('keeps nine dragons at most', () => {
    expect(read({ team: dragonIds }).team).toEqual(dragonIds.slice(0, 9));
  });

  it('keeps the terrain, and does without one that is missing or unknown', () => {
    for (const biome of ['forest', 'marsh']) expect(read({ biome }).biome).toBe(biome);
    for (const part of [{}, { biome: null }, { biome: 'desert' }, { biome: 'toString' }, { biome: ['marsh'] }, { biome: 1 }]) expect(read(part)).not.toHaveProperty('biome');
  });

  it('ignores a team it does not know and a text it cannot read', () => {
    expect(parseChoice('{"team":["smaug"],"souls":{"okibi":"force"}}')).toEqual({});
    for (const stored of ['', 'null', '{']) expect(parseChoice(stored)).toEqual({});
  });
});
