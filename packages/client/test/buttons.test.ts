import { describe, expect, it } from 'vitest';
import { contrast, drawing, gradientOf, weightOf } from './drawings.ts';

const labels = { lacquer: '#ffffff', stone: '#1e2233', charred: '#ffffff', timber: '#ffffff', gilded: '#1e2233' };

const faceOf = (name: string): string[] => gradientOf(name, 'f').slice(-2);

describe.each(Object.entries(labels))('%s', (name, label) => {
  it('is light enough to travel inside the style sheet', () => {
    expect(weightOf(name)).toBeLessThan(4096);
  });

  it('is cut like the others', () => {
    expect(drawing(name)).toContain('viewBox="0 0 160 62"');
  });

  it('keeps its label readable', () => {
    expect(faceOf(name)).toHaveLength(2);
    for (const colour of faceOf(name)) expect(contrast(label, colour)).toBeGreaterThanOrEqual(4.5);
  });
});

it('keeps the turquoise of the friends readable on the timber', () => {
  for (const colour of faceOf('timber')) expect(contrast('#8fe6e0', colour)).toBeGreaterThanOrEqual(4.5);
});
