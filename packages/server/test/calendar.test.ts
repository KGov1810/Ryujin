import { describe, expect, it } from 'vitest';
import { dayOf, timeLeft } from '../src/calendar.ts';

const HOUR = 60 * 60 * 1000;
const at = (time: string): number => Date.parse(time);

describe('the days of the game', () => {
  it('change at midnight in Paris, in winter and in summer', () => {
    expect(dayOf(at('2026-12-25T23:00:00Z'))).toBe(dayOf(at('2026-12-25T22:59:59.999Z')) + 1);
    expect(dayOf(at('2027-07-14T22:00:00Z'))).toBe(dayOf(at('2027-07-14T21:59:59.999Z')) + 1);
    expect(dayOf(at('2026-12-25T23:00:00Z'))).toBe(dayOf(at('2026-12-26T22:59:59.999Z')));
  });

  it('follow each other over two years, one midnight after the other', () => {
    let now = at('2026-12-31T23:00:00Z');
    const long = new Map<number, string[]>();
    for (let day = 0; day < 730; day++) {
      const next = now + timeLeft(now);
      const hours = (next - now) / HOUR;
      expect([dayOf(next - 1), dayOf(next)]).toEqual([dayOf(now), dayOf(now) + 1]);
      if (hours !== 24) long.set(hours, [...(long.get(hours) ?? []), new Date(next - 1).toISOString().slice(0, 10)]);
      now = next;
    }
    expect(long).toEqual(new Map([[23, ['2027-03-28', '2028-03-26']], [25, ['2027-10-31', '2028-10-29']]]));
    expect(new Date(now).toISOString()).toBe('2028-12-30T23:00:00.000Z');
  });

  it.each([
    ['2027-03-27T23:00:00Z', 23 * HOUR],
    ['2027-03-28T00:59:59Z', 21 * HOUR + 1000],
    ['2027-03-28T01:00:00Z', 21 * HOUR],
    ['2027-03-28T21:59:59.999Z', 1],
    ['2027-10-30T22:00:00Z', 25 * HOUR],
    ['2027-10-31T00:59:59Z', 22 * HOUR + 1000],
    ['2027-10-31T01:00:00Z', 22 * HOUR],
    ['2027-10-31T22:59:59.999Z', 1],
    ['2026-12-25T12:30:00Z', 10.5 * HOUR],
    ['2026-12-31T23:00:00Z', 24 * HOUR],
  ])('leave the right time at %s', (time, left) => {
    expect(timeLeft(at(time))).toBe(left);
  });
});
