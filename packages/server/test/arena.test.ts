import { buildableCells, enlist, fighterOf, floorLevel, sameRank, starterIds } from '@ryujin/sim';
import type { Hex, Lineup } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { Arena, MARK_EVERY } from '../src/arena.ts';
import type { Fight } from '../src/arena.ts';
import type { LiveOrder } from '../src/protocol.ts';

const lineup: Lineup = { ranks: sameRank(starterIds, 30), fusions: {}, souls: {} };
const fight: Fight = { id: 'one', floor: 1, seed: 7, crew: enlist([lineup, lineup]), names: ['Aki', 'Ren'], rules: '' };
const cells: Hex[] = buildableCells(floorLevel(1, 2));
const [mine, theirs] = [fighterOf('okibi', 0), fighterOf('okibi', 1)];

describe('the live battle', () => {
  it('gives one order to what the players ask, and plays it at once', () => {
    const arena = new Arena(fight);
    arena.advance(3);
    arena.hear(0, { type: 'place', dragon: mine, hex: cells[0] });
    arena.hear(1, { type: 'place', dragon: theirs, hex: cells[5] });
    expect(arena.advance(2)).toEqual([
      { tick: 3, command: { type: 'place', dragon: mine, hex: cells[0] }, seat: 0 },
      { tick: 3, command: { type: 'place', dragon: theirs, hex: cells[5] }, seat: 1 },
    ]);
    expect(arena.battle.tick).toBe(5);
    expect(arena.battle.dragons.map(({ id }) => id)).toEqual([mine, theirs]);
  });

  it('ignores an order about the dragon of someone else, except to free it', () => {
    const arena = new Arena(fight);
    for (const type of ['retreat', 'power', 'place']) arena.hear(0, { type, dragon: theirs, hex: cells[0] });
    expect(arena.advance(1)).toEqual([]);
    arena.hear(0, { type: 'free', dragon: theirs });
    expect(arena.advance(1)).toHaveLength(1);
  });

  it('leaves the next wave to the room, that asks everyone first', () => {
    const arena = new Arena(fight);
    arena.hear(0, { type: 'call' });
    expect(arena.advance(1)).toEqual([]);
    arena.call(1);
    expect(arena.advance(1)).toEqual([{ tick: 1, command: { type: 'call' }, seat: 1 }]);
  });

  it('ignores what is not an order, or a dragon left at home', () => {
    const arena = new Arena(fight);
    for (const value of [null, 3, 'call', {}, { type: 'place', dragon: mine }, { type: 'power', dragon: 'nobody' }, { type: 'power', dragon: fighterOf('kazan', 0) }, { type: 'fly', dragon: mine }]) arena.hear(0, value);
    expect(arena.advance(1)).toEqual([]);
  });

  it('does not let one phone flood the battle', () => {
    const arena = new Arena(fight);
    for (let i = 0; i < 500; i++) arena.hear(0, { type: 'free', dragon: mine });
    arena.hear(1, { type: 'free', dragon: mine });
    const heard = arena.advance(1).length;
    expect(heard).toBeGreaterThan(5);
    expect(heard).toBeLessThan(30);
  });

  it('comes back identical from its orders', () => {
    const arena = new Arena(fight);
    const orders: LiveOrder[] = [];
    for (let beat = 0; beat < 300 && arena.isRunning; beat++) {
      if (beat % 7 === 0) arena.hear(beat % 2 === 0 ? 0 : 1, { type: 'place', dragon: fighterOf(starterIds[beat % 3]!, beat % 2 === 0 ? 0 : 1), hex: cells[(beat * 5) % cells.length] });
      orders.push(...arena.advance(2));
    }
    expect(arena.battle.dragons.length).toBeGreaterThan(2);
    const again = new Arena(fight, orders, arena.battle.tick);
    expect(again.battle.fingerprint).toBe(arena.battle.fingerprint);
    expect(again.orders).toEqual(orders);
  });

  it('notices a phone that sees another battle', () => {
    const arena = new Arena(fight);
    arena.advance(MARK_EVERY);
    const { fingerprint } = arena.battle;
    expect(arena.agrees(MARK_EVERY, fingerprint)).toBe(true);
    expect(arena.agrees(MARK_EVERY, fingerprint + 1)).toBe(false);
    expect(arena.agrees(MARK_EVERY + 1, 0)).toBe(true);
  });
});
