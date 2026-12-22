import { expect, it } from 'vitest';
import { roomAbove } from '../src/ui/room.ts';

it('keeps the dragon between the status bar and the title', () => {
  const { y, height } = roomAbove(220, 393, 59);
  expect(y - height / 2).toBe(59);
  expect(y + height / 2).toBe(220);
});

it('never pushes the dragon off the top when the title is high', () => {
  const { y, height } = roomAbove(54, 393, 0);
  expect(y - height / 2).toBe(0);
  expect(height).toBeGreaterThan(100);
});
