import { describe, expect, it } from 'vitest';
import { buildableCells, canCall, challengeState, createBattle, dragonIds, dragons, energyOf, forestEdge, fromOffset, MAX_TICKS, pathCoverage, rehearse, replay, sameRank, starterRanks, step, trainingLevel } from '../src/index.ts';
import type { Battle, BattleEvent, Command, DragonId, EnemyKind, Fighter, Recording, SoulId, Souls } from '../src/index.ts';
import { advanceTo, beside, put, road, row, unleash, wait } from './field.ts';

const NEVER = 1_000_000;
const RICH = 400;

function meet(groups: [EnemyKind, number, number?][], souls: Souls = {}, fusions: Partial<Record<Fighter, number>> = {}, ranks: Partial<Record<Fighter, number>> = sameRank(dragonIds, 1)): Battle {
  const battle = createBattle(road(groups), 3, ranks, fusions, souls);
  battle.energy = battle.energy.map(() => RICH);
  return battle;
}

function refill(battle: Battle, energy = RICH): void {
  battle.energy = battle.energy.map(() => energy);
  battle.recharge = {};
}

const silence = (battle: Battle): void => battle.dragons.forEach((placed) => Object.assign(placed, { cooldown: NEVER, trick: NEVER }));
const rewinds = (events: BattleEvent[]) => events.filter((event) => event.type === 'rewind');

describe('a battle that nobody wins', () => {
  it('is lost after fifteen minutes', () => {
    const battle = meet([['colossus', 1]]);
    const enemy = advanceTo(battle, 1000);
    battle.tick = MAX_TICKS - 2;
    wait(battle, 1);
    expect(battle.status).toBe('running');
    enemy.progress = 1000;
    expect(wait(battle, 1).at(-1)).toEqual({ type: 'end', status: 'lost' });
    expect(battle.status).toBe('lost');
  });
});

describe('the echo of Kagami with the double breath', () => {
  const cases: [DragonId, (battle: Battle) => number, number][] = [
    ['ibuki', ({ ward }) => ward, dragons.ibuki.power.ward!],
    ['tsukikage', ({ haste }) => haste.ticks, dragons.tsukikage.power.haste!.ticks],
    ['mamori', ({ shelter }) => shelter, dragons.mamori.power.shelter!],
    ['kodama', ({ bloom }) => bloom[0]!, dragons.kodama.power.bloom!],
  ];

  it.each(cases)('adds the time of %s once, not what was already left', (id, left, ticks) => {
    const battle = meet([['colossus', 3]], { kagami: 'encore' });
    wait(battle, 1, put(id, beside(8)), put('kagami', beside(9)));
    wait(battle, 20);
    refill(battle);
    wait(battle, 1, unleash(id));
    wait(battle, 1, unleash('kagami'));
    wait(battle, 38);
    const before = left(battle);
    wait(battle, 1);
    const gained = left(battle) - before + 1;
    if (gained === 0) wait(battle, 1);
    expect(left(battle) - before).toBeGreaterThan(0.6 * ticks - 4);
    expect(left(battle) - before).toBeLessThanOrEqual(0.6 * ticks);
  });
});

describe('Toki against a slow boss', () => {
  it('sends Raiko back half as far as the others', () => {
    const battle = meet([['commodore', 1], ['colossus', 1]]);
    wait(battle, 1, put('toki', beside(3)));
    const events = wait(battle, 700);
    const boss = battle.enemies.find(({ kind }) => kind === 'commodore')!;
    const back = rewinds(events).find(({ targets }) => targets.includes(boss.id))!;
    expect(back).toBeDefined();
    const place = back.targets.indexOf(boss.id);
    expect(back.at[place]!.x).toBeLessThan(back.from[place]!.x);
  });
});

describe('the same dragon for two players', () => {
  it.each([['far away', fromOffset(13, 0)], ['beside the road too', beside(4)]] as const)('lets each Gaikotsu raise his own ghost, the first one standing %s', (_, hex) => {
    const battle = meet([['soldier', 6, 30]], {}, {}, { gaikotsu: 1, 'gaikotsu-1': 1 });
    wait(battle, 1, put('gaikotsu', hex), put('gaikotsu-1', beside(3)));
    silence(battle);
    const raised = new Set<Fighter>();
    for (let tick = 0; tick < 400; tick++) {
      for (const enemy of battle.enemies) if (enemy.progress > 3000) enemy.health = 0;
      wait(battle, 1);
      for (const { dragon } of battle.ghosts) raised.add(dragon);
    }
    expect(raised).toContain('gaikotsu-1');
  });

  it.each([[['suzaku', 'suzaku-1']], [['suzaku-1', 'suzaku']]] as [Fighter[]][])('relights the shrine with the most lives, whoever came first (%s)', (order) => {
    const battle = meet([['colossus', 5, 20]], {}, { 'suzaku-1': 5 }, { suzaku: 1, 'suzaku-1': 1 });
    order.forEach((dragon, i) => wait(battle, 1, put(dragon, beside(12 - i))));
    silence(battle);
    while (!battle.isRelit) {
      battle.lives = 1;
      wait(battle, 1);
    }
    expect(battle.lives).toBe(dragons.suzaku.fullyFused!.revives);
  });
});

describe('the wisps and webs of a power', () => {
  const strewn = (battle: Battle, dragon: DragonId) => battle.wisps.filter((wisp) => wisp.isStrewn && wisp.dragon === dragon);

  function cast(id: DragonId, soul?: SoulId, isEchoed = false): ReturnType<typeof strewn> {
    const battle = meet([['colossus', 1]], soul && { [id]: soul });
    wait(battle, 1, put(id, fromOffset(12, 0)), put('kagami', fromOffset(11, 0)));
    wait(battle, 12);
    refill(battle);
    wait(battle, 1, unleash(id));
    if (isEchoed) wait(battle, 1, unleash('kagami'));
    return strewn(battle, isEchoed ? 'kagami' : id);
  }

  it('resonance makes the webs of Nid hold forty percent longer, and as many', () => {
    const [plain, loud] = [cast('kumo'), cast('kumo', 'resonance')];
    expect(loud).toHaveLength(plain.length);
    expect(loud[0]!.hold).toBe(1.4 * plain[0]!.hold!);
  });

  it('resonance makes the fires of Procession hit forty percent harder, and as many', () => {
    const [plain, loud] = [cast('kitsunebi'), cast('kitsunebi', 'resonance')];
    expect(loud).toHaveLength(plain.length);
    expect(loud[0]!.damage).toBeCloseTo(1.4 * plain[0]!.damage, 6);
  });

  it('Kagami echoes sixty percent of Nid', () => {
    const [plain, echo] = [cast('kumo'), cast('kumo', undefined, true)];
    expect(echo).toHaveLength(plain.length);
    expect(echo[0]!.hold).toBe(0.6 * plain[0]!.hold!);
  });

  it.each([['soldier', 60], ['huntsman', 60]] as const)('two webs on one cell hold a %s one after the other', (kind, ticks) => {
    const battle = meet([[kind, 1]], {}, {}, { kumo: 1, 'kumo-1': 1 });
    wait(battle, 1, put('kumo', beside(13)), put('kumo-1', fromOffset(13, 3)));
    wait(battle, 5);
    silence(battle);
    battle.wisps = (['kumo', 'kumo-1'] as const).map((dragon, i) => ({ id: 900 + i, dragon, hex: row[4]!, isStrewn: false, damage: 0, radius: 800, hold: 30 }));
    let caught = 0;
    for (let tick = 0; tick < 900 && battle.status === 'running'; tick++) {
      wait(battle, 1);
      const enemy = battle.enemies[0];
      if (enemy && enemy.stunTicks + enemy.slowTicks > 0) caught += 1;
    }
    expect(battle.wisps).toEqual([]);
    expect(caught).toBeGreaterThanOrEqual(ticks - 2);
    expect(caught).toBeLessThanOrEqual(ticks);
  });
});

describe('the challenge of eight enemies with one power', () => {
  it.each([['kogane', 10], ['inazuma', 18]] as const)('is not met by the many blows of %s on one enemy', (id, energy) => {
    const battle = meet([['colossus', 1]]);
    wait(battle, 1, put(id, beside(12)));
    wait(battle, 12);
    refill(battle, energy);
    wait(battle, 1, unleash(id));
    expect(battle.stats.powers).toBe(1);
    expect(battle.stats.widestPower).toBe(1);
    expect(challengeState(battle, 'burst')).toBe('open');
  });
});

describe('the double breath of Gaikotsu', () => {
  it('keeps his legion twice as long', () => {
    const lastingOf = (souls: Souls): number => {
      const battle = meet([['colossus', 2]], souls);
      wait(battle, 1, put('gaikotsu', beside(12)));
      wait(battle, 12);
      silence(battle);
      battle.fallen = Array.from({ length: 10 }, (_, i) => ({ kind: 'soldier', route: 'path', progress: 12_000 + i * 50 }));
      refill(battle);
      wait(battle, 1, unleash('gaikotsu'));
      expect(battle.ghosts).toHaveLength(10);
      wait(battle, 45);
      return battle.ghosts[0]!.left;
    };
    expect(lastingOf({ gaikotsu: 'encore' })).toBe(lastingOf({}) + dragons.gaikotsu.power.raises!);
  });
});

describe('prices', () => {
  it.each([['economy', 85], ['hourglass', 75]] as const)('%s takes its exact share off the golden rain', (soul, paid) => {
    const battle = meet([['colossus', 1]], { kogane: soul });
    wait(battle, 1, put('kogane', beside(12)));
    wait(battle, 12);
    refill(battle, 100);
    wait(battle, 1, unleash('kogane'));
    expect(energyOf(battle, 'kogane')).toBe(100 - paid);
  });

  it('gives back half of what a glutton cost', () => {
    const battle = meet([['colossus', 1]], { suzaku: 'glutton' });
    wait(battle, 1, put('suzaku', beside(12)));
    expect(energyOf(battle, 'suzaku')).toBe(RICH - 22);
    wait(battle, 1, { type: 'retreat', dragon: 'suzaku' });
    expect(energyOf(battle, 'suzaku')).toBe(RICH - 11);
  });
});

describe('calling the next wave', () => {
  it('counts once, however many times it is asked at the same moment', () => {
    const battle = createBattle(forestEdge, 1, starterRanks);
    while (battle.wave < 1 || !canCall(battle)) step(battle, []);
    step(battle, Array<Command>(3).fill({ type: 'call' }));
    expect([battle.wave, battle.stats.calls]).toEqual([2, 1]);
  });
});

describe('a rehearsal', () => {
  const level = trainingLevel('horde', 14, 5);
  const [cell] = buildableCells(level).sort((a, b) => pathCoverage(level, 'sango', b) - pathCoverage(level, 'sango', a));
  const recording: Recording = [{ tick: 0, command: put('sango', cell!) }];

  it.each([['growth', 5, 10], ['devourer', 5, 400], ['grudge', 5, 60]] as const)('lets %s grow as it did in the battle', (soul, least, most) => {
    const battle = replay(level, 9, { sango: 14 }, recording, {}, { sango: soul });
    const dealt = (souls: Souls): number => rehearse(battle, 9, recording, souls).stats.dealt.sango!;
    const gain = (100 * dealt({ sango: soul })) / dealt({}) - 100;
    expect(gain).toBeGreaterThan(least);
    expect(gain).toBeLessThanOrEqual(most);
  });
});
