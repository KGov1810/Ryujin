import { dragonIds, sameRank } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import { beforeEach, describe, expect, it } from 'vitest';
import { ABSENCE, canStart, enter, forgetAbsent, leave, listingOf, nextAbsence, speedOf, stepOut } from '../src/lobby.ts';
import type { Lobby } from '../src/lobby.ts';

let lobby: Lobby;

const get = (id: string) => lobby.mates.find((mate) => mate.id === id)!;

function prepare(id: string, size = 3): void {
  const team: DragonId[] = dragonIds.slice(0, size);
  Object.assign(get(id), { team, lineup: { ranks: sameRank(team, 60), fusions: {}, souls: {} }, isReady: true });
}

beforeEach(() => {
  lobby = { code: 'ABCD', floor: 1, mates: [], crew: null };
  for (const name of ['Aki', 'Ren', 'Yuna']) enter(lobby, { id: name.toLowerCase(), name, rank: 60 });
});

describe('who can start', () => {
  it('is the host, when the others are ready with teams that fit', () => {
    prepare('aki');
    prepare('ren', 6);
    expect(canStart(lobby, 'aki')).toBe(false);
    prepare('yuna', 7);
    expect(canStart(lobby, 'aki')).toBe(false);
    prepare('yuna', 6);
    expect(canStart(lobby, 'aki')).toBe(true);
    expect(canStart(lobby, 'ren')).toBe(false);
    stepOut(lobby, 'ren', 5);
    expect(canStart(lobby, 'aki')).toBe(false);
  });

  it('is nobody when the host is alone, or while a battle goes on', () => {
    for (const id of ['aki', 'ren', 'yuna']) prepare(id);
    lobby.crew = ['aki', 'ren', 'yuna'];
    expect(canStart(lobby, 'aki')).toBe(false);
    lobby.crew = null;
    leave(lobby, 'ren');
    leave(lobby, 'yuna');
    expect(canStart(lobby, 'aki')).toBe(false);
  });
});

describe('the absent', () => {
  it('lose their place after two minutes, and keep it if they are back before', () => {
    stepOut(lobby, 'aki', 1000);
    stepOut(lobby, 'ren', 9000);
    expect(nextAbsence(lobby)).toBe(1000 + ABSENCE);
    forgetAbsent(lobby, 1000 + ABSENCE - 1);
    expect(lobby.mates).toHaveLength(3);
    enter(lobby, { id: 'ren', name: 'Ren', rank: 60 });
    forgetAbsent(lobby, 9000 + ABSENCE);
    expect(listingOf(lobby).mates).toEqual([{ name: 'Ren', isHere: true }, { name: 'Yuna', isHere: true }]);
    expect(nextAbsence(lobby)).toBeNull();
  });

  it('keep their place during a battle as long as someone is there', () => {
    lobby.crew = ['aki', 'ren', 'yuna'];
    stepOut(lobby, 'aki', 1000);
    stepOut(lobby, 'ren', 2000);
    expect(nextAbsence(lobby)).toBeNull();
    forgetAbsent(lobby, 1000 + 10 * ABSENCE);
    expect(lobby.mates).toHaveLength(3);
    stepOut(lobby, 'yuna', 3000);
    expect(nextAbsence(lobby)).toBe(3000 + ABSENCE);
    forgetAbsent(lobby, 3000 + ABSENCE);
    expect(lobby.mates).toEqual([]);
  });

  it('can come back to their battle even after leaving, but nobody else can', () => {
    lobby.crew = ['aki', 'ren', 'yuna'];
    leave(lobby, 'ren');
    enter(lobby, { id: 'ren', name: 'Ren', rank: 60 });
    expect(get('ren').awaySince).toBeNull();
    expect(() => enter(lobby, { id: 'kai', name: 'Kai', rank: 60 })).toThrow('busy');
  });

  it('do not hold back the speed of the others', () => {
    get('aki').isFast = get('ren').isFast = true;
    expect(speedOf(lobby)).toBe(1);
    stepOut(lobby, 'yuna', 1000);
    expect(speedOf(lobby)).toBe(2);
  });
});
