import { describe, expect, it } from 'vitest';
import { attackOf, attackRangeOf, canUnleash, createBattle, dragonIds, dragons, enemies, HEALTH_UNIT, MAX_FUSIONS, modelOf, POISON_LIMIT, sameRank, stageOf } from '../src/index.ts';
import type { Battle, BattleEvent, DragonId, Fighter, PlacedDragon } from '../src/index.ts';
import { advanceTo, beside, field, fusedField, lostBy, put, road, row, unleash, wait } from './field.ts';

const { kagami } = dragons;
const others = dragonIds.filter((id) => id !== 'kagami');
const mirrorIn = (battle: Battle): PlacedDragon => battle.dragons.find(({ id }) => id === 'kagami')!;
const seatFor = (id: DragonId, column = 6) => (dragons[id].holds ? row[column]! : beside(column));

function crowded(fusions = 0): Battle {
  const battle = fusedField(fusions, ['soldier', 8, 1], ['glider', 2, 1], ['colossus', 2, 1]);
  advanceTo(battle, 3500);
  wait(battle, 12);
  battle.enemies.forEach((enemy, i) => Object.assign(enemy, { progress: 5000 + (i % 5) * 300, health: 10_000_000, maxHealth: 10_000_000, stunTicks: 1_000_000 }));
  return battle;
}

function reflecting(id: DragonId, fusions = 0): Battle {
  const battle = crowded(fusions);
  wait(battle, 1, put(id, seatFor(id)), put('kagami', beside(5)));
  for (const placed of battle.dragons) placed.cooldown = 1_000_000;
  return battle;
}

describe('the attack of Kagami', () => {
  it('is his own when he stands alone', () => {
    const battle = field(['colossus', 1]);
    const enemy = advanceTo(battle, 5000);
    wait(battle, 1, put('kagami', beside(5)));
    expect(modelOf(battle, mirrorIn(battle))).toBeUndefined();
    mirrorIn(battle).cooldown = 0;
    wait(battle, 1);
    expect(lostBy(enemy)).toBe(kagami.damage * HEALTH_UNIT);
  });

  it('comes from the rarest dragon beside him, never from another mirror or from farther', () => {
    const battle = field(['soldier', 1]);
    wait(battle, 1, put('kagami', beside(5)), put('okibi', beside(4)), put('nichirin', beside(8)));
    expect(modelOf(battle, mirrorIn(battle))?.id).toBe('okibi');
    wait(battle, 1, put('suigin', beside(6)));
    expect(modelOf(battle, mirrorIn(battle))?.id).toBe('suigin');
    battle.dragons.push({ ...mirrorIn(battle), id: 'kagami-1' as Fighter, hex: beside(4) });
    battle.dragons = battle.dragons.filter(({ id }) => id === 'kagami' || id === 'kagami-1');
    expect(battle.dragons.map((placed) => modelOf(battle, placed))).toEqual([undefined, undefined]);
  });

  it.each(others)('copies %s at seventy percent, at his own pace and reach', (id) => {
    const battle = reflecting(id);
    const [mirror, model] = [attackOf(battle, mirrorIn(battle)), dragons[id]];
    expect([mirror.range, mirror.cooldown]).toEqual([kagami.range, kagami.cooldown]);
    if (model.damage > 0) expect(mirror.damage / (mirror.cooldown + 1) / (model.damage / (model.cooldown + 1))).toBeCloseTo(0.7, 2);
    expect([mirror.aura, mirror.harvest, mirror.haunting, mirror.holds, mirror.wisps, mirror.molts, mirror.mends, mirror.mirrors]).toEqual(Array(8).fill(undefined));
    mirrorIn(battle).cooldown = 0;
    const events = wait(battle, 30);
    const attacks = events.filter((event) => event.type === 'attack' && event.dragon === 'kagami');
    expect(attacks.length).toBeGreaterThan(0);
    expect(battle.enemies.some((enemy) => lostBy(enemy) > 0 || enemy.markTicks > 0)).toBe(true);
    expect(battle.enemies.every(({ health, progress }) => Number.isInteger(health) && Number.isInteger(progress))).toBe(true);
  });

  it('copies it at ninety percent once fused', () => {
    const { damage, cooldown } = attackOf(reflecting('hayate', MAX_FUSIONS), mirrorIn(reflecting('hayate', MAX_FUSIONS)));
    expect(damage / (cooldown + 1) / (dragons.hayate.damage / (dragons.hayate.cooldown + 1))).toBeCloseTo(0.9, 2);
  });

  it.each(others)('never strikes his target softer beside %s than alone', (id) => {
    const battle = reflecting(id);
    for (const enemy of battle.enemies) enemy.shell = 0;
    mirrorIn(battle).cooldown = 0;
    const attack = wait(battle, 1).find((event) => event.type === 'attack' && event.dragon === 'kagami');
    expect(attack).toMatchObject({ model: id });
    const [first] = attack?.type === 'attack' ? attack.targets : [];
    expect(lostBy(battle.enemies.find((enemy) => enemy.id === first)!)).toBeGreaterThanOrEqual(kagami.damage * HEALTH_UNIT);
  });

  it('takes his own attack back when nobody stands within the reach he copies', () => {
    const battle = reflecting('kurogane');
    for (const enemy of battle.enemies) Object.assign(enemy, { progress: 8000, health: enemy.maxHealth });
    mirrorIn(battle).cooldown = 0;
    const attack = wait(battle, 1).find((event) => event.type === 'attack' && event.dragon === 'kagami');
    expect(attack).toBeDefined();
    expect(attack).not.toHaveProperty('model');
    expect(battle.enemies.filter((enemy) => lostBy(enemy) > 0).map(lostBy)).toEqual([kagami.damage * HEALTH_UNIT]);
  });

  it('poisons no more often than Dokunuma', () => {
    const { rhythm, poison, cooldown } = attackOf(reflecting('dokunuma'), mirrorIn(reflecting('dokunuma')));
    expect(poison).toBeUndefined();
    expect(rhythm?.poison).toMatchObject({ stacks: 1, damage: 0.42 });
    expect(rhythm!.every * (cooldown + 1)).toBeGreaterThanOrEqual(dragons.dokunuma.cooldown + 1);
  });

  it.each([undefined, 'ponderous'] as const)('piles the poison of Dokunuma up, even with the soul %s', (soul) => {
    const battle = createBattle(road([['colossus', 1]]), 3, sameRank(dragonIds, 1), {}, soul && { kagami: soul });
    const enemy = advanceTo(battle, 5000);
    wait(battle, 1, put('dokunuma', beside(6)), put('kagami', beside(5)));
    battle.dragons.find(({ id }) => id === 'dokunuma')!.cooldown = 1_000_000;
    for (let tick = 0; tick < 700; tick++) {
      Object.assign(enemy, { progress: 5000, health: enemy.maxHealth });
      wait(battle, 1);
    }
    expect(enemy.poisonStacks).toBe(POISON_LIMIT);
  });

  it('keeps the reach of the model for a blow all around', () => {
    const battle = reflecting('kurogane');
    const mirror = mirrorIn(battle);
    expect(attackRangeOf(battle, mirror, attackOf(battle, mirror))).toBe(dragons.kurogane.range);
    expect(attackRangeOf(battle, mirror, dragons.okibi)).toBe(kagami.range);
  });

  it('follows the form of Tatsuko', () => {
    const battle = reflecting('tatsuko');
    const small = attackOf(battle, mirrorIn(battle)).damage;
    battle.dragons.find(({ id }) => id === 'tatsuko')!.felled = 30;
    const { damage, molts } = dragons.tatsuko;
    expect(attackOf(battle, mirrorIn(battle)).damage / small).toBeCloseTo(molts!.last.damage / damage, 2);
  });
});

describe('the echo of Kagami', () => {
  const powerIn = (events: BattleEvent[]) => events.filter((event) => event.type === 'power');

  function echoing(id: DragonId): Battle {
    const battle = reflecting(id);
    battle.lives = 10;
    battle.fallen = [{ kind: 'soldier', route: 'path', progress: 6000 }];
    battle.energy = [400];
    if (id === 'shikkoku') battle.enemies[0]!.health = 1000;
    if (id === 'renge') battle.recharge.okibi = 300;
    const [event] = powerIn(wait(battle, 1, unleash(id)));
    expect(event).toMatchObject({ dragon: id, source: id });
    battle.energy = [400];
    battle.fallen = [{ kind: 'soldier', route: 'path', progress: 6000 }];
    return battle;
  }

  it('waits for a power launched after his arrival', () => {
    const battle = crowded();
    wait(battle, 1, put('okibi', beside(6)));
    wait(battle, 2, unleash('okibi'));
    wait(battle, 1, put('kagami', beside(5)));
    expect(canUnleash(battle, 'kagami')).toBe('useless');
    battle.recharge = {};
    battle.energy = [400];
    wait(battle, 1, unleash('okibi'));
    expect(canUnleash(battle, 'kagami')).toBe('ok');
  });

  it.each(others)('plays the power of %s again', (id) => {
    const battle = echoing(id);
    if (id === 'tatsuko') battle.dragons.find((placed) => placed.id === id)!.molting = 0;
    if (id === 'suigin') battle.dragons.find((placed) => placed.id === id)!.fury = 0;
    if (id === 'taiko') battle.dragons.find((placed) => placed.id === id)!.rolling = 0;
    if (id === 'renge') battle.recharge.okibi = 300;
    Object.assign(battle, { haste: { percent: 0, ticks: 0 }, bloom: [0], ward: 0, shelter: 0, webs: [], zones: [], wisps: [], ghosts: [], volleys: [] });
    for (const enemy of battle.enemies) Object.assign(enemy, { health: enemy.maxHealth, slowTicks: 0, markTicks: 0, bareTicks: 0, burnTicks: 0, poisonTicks: 0, stunTicks: 0, spores: null });
    if (id === 'shikkoku') battle.enemies[0]!.health = battle.enemies[0]!.maxHealth * 0.1;
    expect(canUnleash(battle, 'kagami')).toBe('ok');
    const before = JSON.stringify([battle.enemies.map(({ health, slowTicks, markTicks, burnTicks, poisonTicks, stunTicks }) => [health, slowTicks, markTicks, burnTicks, poisonTicks, stunTicks])]);
    const events = powerIn(wait(battle, 1, unleash('kagami')));
    expect(events).toEqual([expect.objectContaining({ dragon: 'kagami', source: id })]);
    const { fury = 0, molting = 0, rolling = 0 } = battle.dragons.find((placed) => placed.id === id) ?? {};
    const isFelt = JSON.stringify([battle.enemies.map(({ health, slowTicks, markTicks, burnTicks, poisonTicks, stunTicks }) => [health, slowTicks, markTicks, burnTicks, poisonTicks, stunTicks])]) !== before;
    const isLasting = battle.haste.ticks + battle.bloom[0]! + battle.ward + battle.webs.length + battle.zones.length + battle.wisps.length + battle.ghosts.length + battle.volleys.length + battle.shelter + fury + molting + rolling > 0;
    expect(isFelt || isLasting || (id === 'renge' && battle.recharge.okibi! < 299)).toBe(true);
    wait(battle, 260);
    expect(battle.enemies.every(({ health }) => Number.isInteger(health))).toBe(true);
    expect(battle.lastPower?.dragon).toBe(id);
  });

  it('hurts at sixty percent, and lasts sixty percent of the time', () => {
    const lossBy = (caster: Fighter): number => {
      const battle = echoing('okibi');
      const target = battle.enemies.find(({ kind }) => kind === 'colossus')!;
      Object.assign(target, { health: target.maxHealth, burnTicks: 0 });
      battle.recharge = {};
      wait(battle, 1, unleash(caster));
      return lostBy(target);
    };
    expect(lossBy('kagami')).toBe(Math.trunc(0.6 * lossBy('okibi')));
    const eclipse = echoing('tsukikage');
    eclipse.haste = { percent: 0, ticks: 0 };
    wait(eclipse, 1, unleash('kagami'));
    expect(eclipse.haste).toEqual({ percent: 100, ticks: 0.6 * dragons.tsukikage.power.haste!.ticks - 1 });
    const wall = echoing('ishigaki');
    wall.zones = [];
    wait(wall, 1, unleash('kagami'));
    expect(wall.zones[0]!.left).toBe(0.6 * dragons.ishigaki.power.wall! - 1);
  });

  it('adds its time to what is left of the power it repeats', () => {
    const { tsukikage, hotaru, kodama, tatsuko, ibuki, suigin, enishi, ishigaki, taiko, mamori } = dragons;
    const timeOf = (id: DragonId, left: (battle: Battle) => number): number[] => {
      const battle = echoing(id);
      const before = left(battle);
      wait(battle, 1, unleash('kagami'));
      return [before, left(battle)];
    };
    const sourceOf = (battle: Battle, id: DragonId): PlacedDragon => battle.dragons.find((placed) => placed.id === id)!;
    const longest = (lasting: readonly { left: number }[]): number => Math.max(...lasting.map(({ left }) => left));
    const cases: [DragonId, number, (battle: Battle) => number][] = [
      ['tsukikage', tsukikage.power.haste!.ticks, ({ haste }) => haste.ticks],
      ['hotaru', hotaru.power.mark!.ticks, ({ enemies: crowd }) => crowd[0]!.markTicks],
      ['kodama', kodama.power.bloom!, ({ bloom }) => bloom[0]!],
      ['tatsuko', tatsuko.power.molt!, (battle) => sourceOf(battle, 'tatsuko').molting],
      ['ibuki', ibuki.power.ward!, ({ ward }) => ward],
      ['taiko', taiko.power.rolls!, (battle) => sourceOf(battle, 'taiko').rolling],
      ['mamori', mamori.power.shelter!, ({ shelter }) => shelter],
      ['suigin', suigin.power.fury!.ticks, (battle) => sourceOf(battle, 'suigin').fury],
      ['enishi', enishi.power.binds!.ticks, ({ webs }) => longest(webs.filter(({ isWide }) => isWide))],
      ['ishigaki', ishigaki.power.wall!, ({ zones }) => longest(zones.filter(({ kind }) => kind === 'wall'))],
    ];
    for (const [id, ticks, left] of cases) {
      const [before, after] = timeOf(id, left);
      expect(after! - before!, id).toBeGreaterThanOrEqual(0.6 * ticks - 1);
      expect(after! - before!, id).toBeLessThanOrEqual(0.6 * ticks);
    }
  });

  it('never shortens a slow that lasts longer', () => {
    const battle = echoing('shizuku');
    const before = battle.enemies.map(({ slowTicks }) => slowTicks);
    wait(battle, 1, unleash('kagami'));
    expect(battle.enemies.every(({ slowTicks }, i) => slowTicks >= before[i]!)).toBe(true);
  });

  it('keeps the bonus of Tsubame against flyers', () => {
    const lossBy = (caster: Fighter): number => {
      const battle = echoing('tsubame');
      const glider = battle.enemies.find(({ kind }) => kind === 'glider')!;
      Object.assign(glider, { health: glider.maxHealth, stunTicks: 1_000_000 });
      battle.recharge = {};
      wait(battle, 1, unleash(caster));
      return lostBy(glider);
    };
    expect(lossBy('kagami') / lossBy('tsubame')).toBeCloseTo(0.6, 2);
  });

  it('gives its strength back to the dragon that had it', () => {
    const battle = echoing('tatsuko');
    const tatsuko = battle.dragons.find(({ id }) => id === 'tatsuko')!;
    tatsuko.molting = 0;
    expect(stageOf(battle, tatsuko)).toBe(0);
    wait(battle, 1, unleash('kagami'));
    expect(stageOf(battle, tatsuko)).toBe(2);
    battle.dragons = [mirrorIn(battle)];
    battle.recharge = {};
    expect(canUnleash(battle, 'kagami')).toBe('useless');
  });

  it('leaves the bosses as steady as the first time', () => {
    const battle = echoing('tsurara');
    const boss = battle.enemies[0]!;
    Object.assign(boss, { kind: 'huntsman', stunTicks: 0, swayed: 0 });
    wait(battle, 1, unleash('kagami'));
    expect(boss.stunTicks).toBe(0);
    expect(enemies.huntsman.steady).toBe(true);
  });
});
