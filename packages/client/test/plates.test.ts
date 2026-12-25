import { describeCard, spiral } from '@ryujin/sim';
import type { Effort } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { plateHeight, plateLook } from '../src/scene/plates.ts';

type Color = [number, number, number];

const colorOf = (value: string): Color => [1, 3, 5].map((at) => parseInt(value.slice(at, at + 2), 16)) as Color;
const over = (top: string, below: string, opacity: number): Color => colorOf(top).map((value, i) => value * opacity + colorOf(below)[i]! * (1 - opacity)) as Color;
const lightOf = (color: Color): number => {
  const [r, g, b] = color.map((value) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4)) as Color;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: Color, b: Color): number => (Math.max(lightOf(a), lightOf(b)) + 0.05) / (Math.min(lightOf(a), lightOf(b)) + 0.05);

const all = Array.from({ length: 700 }, (_, index) => describeCard(spiral(index)));
const plain = all.find(({ rule, den }) => !rule && !den)!;
const ruled = all.find(({ rule }) => rule)!;
const den = all.find((card) => card.den)!;
const efforts: Effort[] = ['easy', 'fair', 'hard', 'brutal'];

describe('the plates of the towers', () => {
  it('stay readable at any zoom without filling the screen', () => {
    expect(plateHeight(15.5, 844)).toBeCloseTo(21.8, 0);
    expect(plateHeight(20, 568)).toBe(20);
    expect(plateHeight(7, 844)).toBe(34);
  });

  it('read clearly, even over the palest mist', () => {
    for (const card of [plain, ruled, den]) {
      for (const effort of efforts) {
        for (const isReachable of [true, false]) {
          const { fill, ink, opacity } = plateLook(card, effort, isReachable);
          expect(contrast(over(ink, '#eeefef', opacity), over(fill, '#eeefef', opacity))).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it('tell a rule, a boss and the effort apart', () => {
    expect(new Set([plain, ruled, den].map((card) => plateLook(card, 'easy', true).fill)).size).toBe(3);
    expect(new Set(efforts.map((effort) => plateLook(plain, effort, true).border)).size).toBe(4);
  });
});
