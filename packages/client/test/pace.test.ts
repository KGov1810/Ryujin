import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Pace } from '../src/theatre/pace.ts';

const SCREEN = 1000 / 30;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
  vi.stubGlobal('requestAnimationFrame', (play: (now: number) => void) => setTimeout(() => play(performance.now()), SCREEN));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function counted(): { pace: Pace; drawnIn: (seconds: number) => number } {
  let drawn = 0;
  const pace = new Pace(() => void (drawn += 1));
  return {
    pace,
    drawnIn: (seconds) => {
      drawn = 0;
      vi.advanceTimersByTime(seconds * 1000);
      return drawn;
    },
  };
}

it('follows the screen until it is told to follow the clock', () => {
  const { pace, drawnIn } = counted();
  pace.run();
  expect(drawnIn(2)).toBeGreaterThanOrEqual(58);
  expect(drawnIn(2)).toBeLessThanOrEqual(61);
  pace.followClock();
  drawnIn(0.1);
  expect(drawnIn(2)).toBeGreaterThanOrEqual(118);
  expect(drawnIn(2)).toBeLessThanOrEqual(121);
});

it('draws nothing while the game is hidden, then starts again', () => {
  const { pace, drawnIn } = counted();
  pace.run();
  drawnIn(1);
  pace.rest();
  expect(drawnIn(1)).toBe(0);
  pace.run();
  expect(drawnIn(1)).toBeGreaterThanOrEqual(28);
});

it('never draws twice as often after a quick rest, nor after two starts', () => {
  const { pace, drawnIn } = counted();
  pace.run();
  pace.run();
  pace.rest();
  pace.run();
  expect(drawnIn(2)).toBeLessThanOrEqual(61);
});
