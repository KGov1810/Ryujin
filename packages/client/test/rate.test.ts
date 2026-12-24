import { expect, it } from 'vitest';
import { Rate } from '../src/fluidity/rate.ts';

function reportsAt(framesPerSecond: number, seconds: number, start = 5000): number[] {
  const reports: number[] = [];
  const rate = new Rate((value) => void reports.push(value));
  for (let frame = 0; frame <= framesPerSecond * seconds; frame++) rate.count(start + (frame * 1000) / framesPerSecond);
  return reports;
}

it('reports the frames of each second', () => {
  expect(reportsAt(60, 3.5)).toEqual([60, 60, 60]);
  expect(reportsAt(30, 3.5)).toEqual([30, 30, 30]);
});
