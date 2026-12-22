import { describe, expect, it } from 'vitest';
import { createRandom } from '../src/random.ts';

describe('seeded random', () => {
  it('replays the same sequence for the same seed', () => {
    const a = createRandom(42);
    const b = createRandom(42);
    expect(Array.from({ length: 20 }, () => a.below(1000))).toEqual(Array.from({ length: 20 }, () => b.below(1000)));
  });

  it('stays under the requested bound', () => {
    const random = createRandom(7);
    const values = Array.from({ length: 2000 }, () => random.below(6));
    expect(Math.min(...values)).toBe(0);
    expect(Math.max(...values)).toBe(5);
  });
});
