import { expect, it } from 'vitest';
import { agree, ANSWER_TIME, isGranted, lapseOf } from '../src/wishes.ts';
import type { Wish } from '../src/wishes.ts';

const wishFor = (kind: Wish['kind']): Wish => ({ kind, seat: 1, wave: 3, yes: [1], until: ANSWER_TIME });

it('is granted once every player who is there said yes', () => {
  const wish = wishFor('wave');
  expect(isGranted(wish, [0, 1])).toBe(false);
  expect(isGranted(wish, [1])).toBe(true);
  expect(isGranted(wish, [])).toBe(false);
  agree(wish, 0);
  agree(wish, 0);
  expect(wish.yes).toEqual([1, 0]);
  expect(isGranted(wish, [0, 1])).toBe(true);
  expect(isGranted(wish, [0, 1, 2])).toBe(false);
});

it('lapses when nobody answers in time, or when the wave comes by itself', () => {
  expect(lapseOf(wishFor('wave'), 3, ANSWER_TIME - 1)).toBeNull();
  expect(lapseOf(wishFor('wave'), 3, ANSWER_TIME)).toBe('late');
  expect(lapseOf(wishFor('wave'), 4, 0)).toBe('gone');
  expect(lapseOf(wishFor('pace'), 4, 0)).toBeNull();
  expect(lapseOf(wishFor('pace'), 4, ANSWER_TIME)).toBe('late');
});
