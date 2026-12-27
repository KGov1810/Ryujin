import { dragonIds, teamSize } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import type { DragonProgress, Player } from '@ryujin/server/protocol';
import { expect, it } from 'vitest';
import { costWarning, emptyWarning, isAllowed, keptTeam, nextPlace, withDragon } from '../src/ui/squad.ts';
import { noQuests } from './players.ts';

const owned = (id: DragonId, rank = 1): DragonProgress => ({ id, rank, experience: 0, fusions: 0, spares: 0 });

const player = (part: Partial<Player> = {}): Player => ({
  name: 'Kévin',
  rank: 9,
  experience: 0,
  shards: 0,
  dragons: [owned('okibi', 9), owned('shizuku', 9), owned('hibana', 9), owned('sango', 6), owned('nichirin', 6)],
  team: ['okibi', 'shizuku', 'hibana'],
  sealed: 0,
  events: [],
  quests: noQuests,
  lesson: null,
  tips: [],
  eventsEndIn: 3_600_000,
  souls: [],
  won: [],
  ...part,
});

it('only allows owned dragons, once each, within the size of the team', () => {
  expect(isAllowed(['okibi', 'nichirin'], player())).toBe(true);
  expect(isAllowed(['okibi', 'shizuku', 'hibana'], player())).toBe(true);
  expect(isAllowed([], player())).toBe(false);
  expect(isAllowed(['okibi', 'kurayami'], player())).toBe(false);
  expect(isAllowed(['okibi', 'okibi'], player())).toBe(false);
  expect(isAllowed(['okibi', 'shizuku', 'hibana', 'sango'], player())).toBe(false);
  expect(isAllowed(['okibi', 'shizuku', 'hibana', 'sango'], player({ rank: 10 }))).toBe(true);
});

it('starts from the team of the server', () => {
  expect(keptTeam(player({ team: ['sango', 'okibi'] }), null)).toEqual(['okibi', 'sango']);
});

it('falls back to the best dragons, by level then by rarity', () => {
  expect(keptTeam(player({ team: [] }), null)).toEqual(['okibi', 'shizuku', 'hibana']);
  expect(keptTeam(player({ team: ['kurayami'] }), null)).toEqual(['okibi', 'shizuku', 'hibana']);
  const dragons = [owned('okibi', 5), owned('shizuku', 7), owned('sango', 5), owned('nichirin', 5), owned('hibana', 5)];
  expect(keptTeam(player({ team: [], dragons }), null)).toEqual(['shizuku', 'sango', 'nichirin']);
  expect(keptTeam(player({ team: [], dragons: [] }), null)).toEqual([]);
});

it('leaves a new place free instead of filling it', () => {
  expect(keptTeam(player({ rank: 10 }), null)).toEqual(['okibi', 'shizuku', 'hibana']);
});

it('keeps the choice of the player when the account is refreshed', () => {
  const choice: DragonId[] = ['okibi', 'nichirin'];
  expect(keptTeam(player(), choice)).toEqual(choice);
  expect(keptTeam(player({ rank: 10, shards: 12, team: ['hibana'] }), choice)).toEqual(choice);
});

it('forgets a choice that is not allowed any more', () => {
  expect(keptTeam(player(), ['kurayami'])).toEqual(['okibi', 'shizuku', 'hibana']);
  expect(keptTeam(player(), [])).toEqual(['okibi', 'shizuku', 'hibana']);
});

it('adds and removes a dragon, and refuses one more when the team is full', () => {
  expect(withDragon(['okibi', 'sango'], 'shizuku', 3)).toEqual(['okibi', 'shizuku', 'sango']);
  expect(withDragon(['okibi', 'sango'], 'okibi', 3)).toEqual(['sango']);
  expect(withDragon(['okibi', 'shizuku', 'sango'], 'hibana', 3)).toBeNull();
  expect(withDragon(['okibi', 'shizuku', 'sango'], 'sango', 3)).toEqual(['okibi', 'shizuku']);
});

it('announces the level of the next place until the last one', () => {
  expect(nextPlace(1)).toEqual({ place: 4, rank: 10 });
  expect(nextPlace(10)).toEqual({ place: 5, rank: 20 });
  expect(nextPlace(59)).toEqual({ place: 9, rank: 60 });
  expect(nextPlace(60)).toBeNull();
  expect(teamSize(60)).toBeLessThanOrEqual(dragonIds.length);
});

it('warns when even the cheapest dragon costs more than the first energy', () => {
  expect(costWarning(['nichirin', 'kurayami'], 5)).toContain('18\u00a0d’énergie');
  expect(costWarning(['okibi', 'kurayami'], 5)).toBe('');
  expect(costWarning(['tsurara'], 5)).toBe('');
  expect(costWarning(['tsurara'], 3)).toContain('5\u00a0d’énergie');
  expect(costWarning([], 5)).toBe('');
});

it('names the dragons that come back when the team is empty', () => {
  expect(emptyWarning(keptTeam(player(), []))).toBe('Ton équipe est vide\u00a0: en revenant à la carte, tu reprends Okibi, Shizuku et Hibana.');
});
