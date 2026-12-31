import { dragonIds, dragons, TICKS_PER_SECOND } from '@ryujin/sim';
import * as THREE from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { castAt, crowdOf, openStage, shotAt } from './casts.ts';
import type { Trace } from './casts.ts';

let calm = false;

beforeEach(() => {
  vi.resetModules();
  calm = false;
  vi.stubGlobal('window', { matchMedia: () => ({ get matches() { return calm; } }) });
});

const attackBudget = { sparks: 40, ribbons: 24, crystals: 24, rings: 5, streams: 6, pieces: 16 };
const beamBudget = { sparks: 6, ribbons: 3, crystals: 0, rings: 1, streams: 1, pieces: 0 };
const powerBudget = { sparks: 400, ribbons: 130, crystals: 200, rings: 40, streams: 40, pieces: 160 };

function expectWithin(trace: Trace, budget: typeof attackBudget): void {
  for (const pool of ['sparks', 'ribbons', 'crystals', 'rings', 'streams', 'pieces'] as const) expect(trace[pool].length, pool).toBeLessThanOrEqual(budget[pool]);
}

describe.each(dragonIds)('%s', (id) => {
  it('stays within its budget', async () => {
    const { attackOf, powerOf } = await openStage();
    const targets = Math.max(2, dragons[id].heads ?? 0, dragons[id].barrage?.strikes ?? 0, (dragons[id].jumps ?? 0) + 1);
    const [first, ...others] = crowdOf(targets);
    for (const special of [false, true]) expectWithin(attackOf(id, shotAt([first!, ...others], { special, heat: 1 })), dragons[id].beam ? beamBudget : attackBudget);
    expectWithin(powerOf(id, castAt(crowdOf(dragons[id].power.bolts ?? dragons[id].power.wisps ?? 40))), powerBudget);
  });

  it('keeps its shape on the ground with reduced motion', async () => {
    const { powerOf } = await openStage();
    const usual = powerOf(id, castAt(crowdOf(3)));
    calm = true;
    const quiet = powerOf(id, castAt(crowdOf(3)));
    const lasting = ({ rings }: Trace): string[] => (id === 'kurogane' ? rings.filter((name) => !['mark:crater', 'mark:shade'].includes(name)) : rings);
    if (id === 'inazuma') return expect(quiet.sparks.length + quiet.rings.length).toBeLessThan((usual.sparks.length + usual.rings.length) * 0.6);
    expect(lasting(quiet)).toEqual(lasting(usual));
    expect(quiet.streams).toEqual(usual.streams);
    expect(quiet.sparks.length).toBeLessThanOrEqual(usual.sparks.length > 10 ? usual.sparks.length * 0.6 : usual.sparks.length);
  });

  it('survives a target on the dragon itself', async () => {
    const { attackOf, powerOf } = await openStage();
    const { Pool } = await import('../src/scene/pool.ts');
    const add = vi.spyOn(Pool.prototype, 'add');
    const here = new THREE.Vector3(0, 2, 0);
    for (const special of [false, true]) attackOf(id, shotAt([here, here], { from: here, center: here, special, heat: 1 }));
    powerOf(id, castAt([here], { center: here, place: here, dragons: [here], road: [{ at: here, order: 0 }] }));
    expect(add.mock.calls.flatMap(([span, values]) => [span, ...Object.values(values).flat()]).every(Number.isFinite)).toBe(true);
  });
});

it.each([0, 1, 2, 3, 4])('stays within its budget when breath %i is mixed with the next one', async (breath) => {
  const { attackOf } = await openStage();
  const [first, ...others] = crowdOf(3);
  expectWithin(attackOf('goshiki', shotAt([first!, ...others], { breath, mixed: 2 })), attackBudget);
});

it('never cuts an effect short with twenty dragons', async () => {
  const { effects, attacks, pools } = await openStage();
  const { Pool } = await import('../src/scene/pool.ts');
  const ends = new Map<object, number[]>();
  let now = 0;
  const cut = new Set<string>();
  const nameOf = (pool: object): string => Object.entries(pools).find(([, kind]) => pool instanceof kind)![0];
  const add = Pool.prototype.add;
  vi.spyOn(Pool.prototype, 'add').mockImplementation(function (this: InstanceType<typeof Pool>, span, values) {
    const mine = ends.get(this) ?? [];
    ends.set(this, mine);
    const capacity = this.object.geometry.getAttribute('aLife').count;
    if (mine.filter((end) => end > now).length >= capacity) cut.add(nameOf(this));
    mine.push(now + span);
    add.call(this, span, values);
  });
  const pace = (id: (typeof dragonIds)[number]): number => dragons[id].cooldown / TICKS_PER_SECOND;
  const waits = new Map(dragonIds.map((id, i) => [id, (i % 5) * 0.1]));
  for (; now < 10; now += 1 / 30) {
    for (const id of dragonIds) {
      const wait = waits.get(id)! - 1 / 30;
      waits.set(id, wait > 0 ? wait : wait + pace(id));
      if (wait > 0) continue;
      const [first, ...others] = crowdOf(Math.max(2, dragons[id].heads ?? 0, dragons[id].barrage?.strikes ?? 0, (dragons[id].jumps ?? 0) + 1));
      attacks[id](effects, shotAt([first!, ...others], { heat: 1 }));
    }
    effects.update(1 / 30);
  }
  expect([...cut]).toEqual([]);
});

it('shares the sparks of an eruption between fourteen enemies', async () => {
  const { attackOf } = await openStage();
  const [first, ...others] = crowdOf(14);
  const { rings, sparks } = attackOf('kazan', shotAt([first!, ...others], { special: true }));
  expect(rings).toHaveLength(14);
  expect(sparks.length).toBeLessThanOrEqual(attackBudget.sparks);
});

it.each(dragonIds)('%s leaves its marks on the ground under gliders', async (id) => {
  const { effects, play, attacks, powers } = await openStage();
  const burst = vi.spyOn(effects.rings, 'burst');
  const sprout = vi.spyOn(effects.crystals, 'sprout');
  const [first, ...others] = crowdOf(3).map((at) => at.setY(1.55));
  if (id !== 'gaikotsu') for (const special of [false, true]) attacks[id](effects, shotAt([first!, ...others], { special, heat: 1 }));
  play(1);
  powers[id](effects, castAt([first!, ...others], { place: first!.clone() }));
  play(3);
  for (const [, , , , ground] of burst.mock.calls) expect(ground ?? 0).toBeLessThanOrEqual(0);
  for (const [, foot] of sprout.mock.calls) expect(foot.y).toBeLessThan(0.7);
});

it.each(['ryusei', 'kurayami'] as const)('%s strikes where its victims fell, not on itself', async (id) => {
  const { effects, play, powers } = await openStage();
  const burst = vi.spyOn(effects.rings, 'burst');
  const center = new THREE.Vector3(9, 0, 9);
  powers[id](effects, castAt([new THREE.Vector3(2, 0, 1), new THREE.Vector3(4, 0, 3)], { center, place: center.clone() }));
  play(1);
  expect(burst).toHaveBeenCalled();
  for (const [, at] of burst.mock.calls) expect([at.x, at.z]).toEqual([3, 2]);
});

it.each([
  [['sango', 'inazuma', 'nichirin', 'tsurara', 'dokunuma', 'kodama', 'ryusei', 'kurayami', 'ishigaki']],
  [['okibi', 'shizuku', 'hibana', 'sango', 'inazuma', 'nichirin', 'tsurara', 'kodama', 'ryusei']],
  [['tatsuko', 'tsubame', 'sabi', 'hotaru', 'kitsunebi', 'ibuki', 'kagami', 'enishi', 'sango']],
  [['kinoko', 'kiba', 'kumo', 'renge', 'mogura', 'taiko', 'mamori', 'goshiki', 'iai']],
  [['kogane', 'toki', 'suzaku', 'goshiki', 'iai', 'kinoko', 'mogura', 'mamori', 'renge']],
] as const)('never cuts a power short when nine dragons cast together: %s', async (team) => {
  const { effects, powers } = await openStage();
  const { Pool } = await import('../src/scene/pool.ts');
  const add = Pool.prototype.add;
  const ends = new Map<object, number[]>();
  let time = 0;
  vi.spyOn(Pool.prototype, 'add').mockImplementation(function (this: InstanceType<typeof Pool>, span, values) {
    const living = (ends.get(this) ?? []).filter((end) => end > time);
    expect(living.length, this.constructor.name).toBeLessThan(this.object.geometry.getAttribute('aLife').count);
    ends.set(this, [...living, time + span]);
    add.call(this, span, values);
  });
  for (const id of team) powers[id](effects, castAt(crowdOf(20)));
  for (; time < 2.5; time += 1 / 30) effects.update(1 / 30);
  for (const pool of [effects.rings, effects.crystals, effects.ribbons, effects.sparks]) expect(ends.has(pool), pool.constructor.name).toBe(true);
});
