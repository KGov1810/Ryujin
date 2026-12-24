import { expect, it } from 'vitest';
import { gainedSince, Unveil } from '../src/scene/unveil.ts';

it('has nothing to unveil the first time the map opens', () => {
  expect(gainedSince(null, new Set(['0,1', '0,2']))).toEqual([]);
  expect(gainedSince(new Set(), new Set(['0,1']))).toEqual(['0,1']);
  expect(gainedSince(new Set(['0,1']), new Set(['0,1', '0,2', '1,0']))).toEqual(['0,2', '1,0']);
});

it('lights the tower first, then draws the mist back', () => {
  const unveil = new Unveil();
  unveil.start();
  expect([unveil.fire, unveil.share.value, unveil.isOver]).toEqual([0, 0, false]);
  unveil.update(0.5, false);
  expect(unveil.fire).toBe(1);
  expect(unveil.share.value).toBeLessThan(0.2);
  unveil.update(1, false);
  expect(unveil.share.value).toBe(1);
  expect(unveil.isOver).toBe(true);
});

it('shows the end at once with reduced motion', () => {
  const unveil = new Unveil();
  unveil.start();
  unveil.update(0, true);
  expect([unveil.fire, unveil.share.value]).toEqual([1, 1]);
});

it('starts again for the next victory, and is over before the first', () => {
  const unveil = new Unveil();
  expect(unveil.isOver).toBe(true);
  unveil.start();
  unveil.update(2, false);
  unveil.start();
  expect([unveil.share.value, unveil.isOver]).toEqual([0, false]);
});
