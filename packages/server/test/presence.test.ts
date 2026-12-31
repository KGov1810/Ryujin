import { describe, expect, it } from 'vitest';
import { Patience, Presence } from '../src/presence.ts';

const crew = ['host', 'guest'];

describe('who is still there', () => {
  it('misses a player who says nothing for fifteen seconds', () => {
    const presence = new Presence();
    for (const player of crew) presence.hear(player, 0);
    presence.hear('host', 10_000);
    expect(presence.missing(crew, 15_000)).toEqual([]);
    expect(presence.missing(crew, 15_001)).toEqual(['guest']);
  });

  it('gives everyone fifteen more seconds when a battle starts', () => {
    const presence = new Presence();
    presence.hear('guest', 0);
    presence.callOver(crew, 60_000);
    expect(presence.missing(crew, 60_100)).toEqual([]);
    expect(presence.missing(crew, 75_001)).toEqual(crew);
  });

  it('misses a player it never heard, once it has waited for him', () => {
    const presence = new Presence();
    expect(presence.missing(crew, 1000)).toEqual([]);
    presence.hear('host', 9000);
    expect(presence.missing(crew, 16_001)).toEqual(['guest']);
  });
});

describe('how much a player may ask', () => {
  it('lets a player hurry for a moment, but not flood the room', () => {
    const patience = new Patience();
    const answered = (count: number, now: number): number => Array.from({ length: count }, () => patience.allows('host', now)).filter(Boolean).length;
    expect(answered(20, 0)).toBe(20);
    expect(answered(300, 0)).toBeLessThan(20);
    expect(patience.allows('guest', 0)).toBe(true);
    expect(answered(300, 1000)).toBe(5);
    expect(answered(20, 60_000)).toBe(20);
  });
});
