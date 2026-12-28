import type { Player } from '@ryujin/server/protocol';
import { teamSize, tipIds } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { nextTip, tips } from '../src/ui/tips.ts';
import { noQuests } from './players.ts';

const own = (ids: DragonId[], spares = 0) => ids.map((id) => ({ id, rank: 1, experience: 0, fusions: 0, spares }));
const three: DragonId[] = ['okibi', 'shizuku', 'hibana'];
const newcomer: Player = { name: 'Léa', rank: 1, experience: 0, shards: 0, dragons: own(three), team: three, sealed: 0, events: [], quests: noQuests, lesson: null, tips: [...tipIds], eventsEndIn: 3_600_000, souls: [], won: [] };
const winner: Player = { ...newcomer, won: [[1, 0]], tips: tipIds.filter((id) => id !== 'play') };

describe('the tips', () => {
  it('cover each subject once, with the two guided visits', () => {
    expect([...tips.map(({ id }) => id), 'map', 'wear'].sort()).toEqual([...tipIds].sort());
  });

  it('start with the button that leads to the map', () => {
    expect(nextTip('home', newcomer)?.id).toBe('play');
  });

  it('wait until they are useful', () => {
    expect(nextTip('map', newcomer)).toBeNull();
    expect(nextTip('home', { ...newcomer, tips: winner.tips })).toBeNull();
    expect(nextTip('home', winner)?.id).toBe('quests');
    expect(nextTip('home', { ...winner, sealed: 1 })?.id).toBe('souls');
    expect(nextTip('home', { ...winner, dragons: own(three, 1) })?.text(({ ...winner, dragons: own(three, 1) }))).toContain('Okibi en double');
  });

  it('speak of the team once there are more dragons than places', () => {
    const crowded = { ...newcomer, dragons: own([...three, 'ryusei']) };
    expect(nextTip('map', crowded)?.text(crowded)).toBe(`Touche une tour, puis « Équipe » pour choisir tes ${teamSize(1)} dragons.`);
    expect(nextTip('map', { ...crowded, rank: 60 })?.id).not.toBe('squad');
  });

  it('speak of the tower once its first floor is within reach, and never after a climb', () => {
    const ready = { ...winner, rank: 3 };
    expect(nextTip('map', { ...winner, rank: 2 })).toBeNull();
    expect(nextTip('map', ready)).toMatchObject({ id: 'tower', target: 'map-tenkaku' });
    expect(nextTip('map', { ...ready, quests: { ...noQuests, feats: { ...noQuests.feats, climbed: [1] } } })).toBeNull();
  });

  it('are only for new players', () => {
    expect(nextTip('home', { ...newcomer, tips: [] })).toBeNull();
  });
});
