import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const folder = new URL('../src/icons/', import.meta.url);
const labels = { lacquer: '#ffffff', stone: '#1e2233', charred: '#ffffff', timber: '#ffffff', gilded: '#1e2233' };

const drawing = (name: string): string => readFileSync(new URL(`${name}.svg`, folder), 'utf8');

function faceOf(name: string): string[] {
  const face = /<linearGradient id="f".*?<\/linearGradient>/.exec(drawing(name))![0];
  return [...face.matchAll(/stop-color="(#[0-9a-f]{6})"/g)].map((stop) => stop[1]!).slice(-2);
}

function lightOf(colour: string): number {
  const [red, green, blue] = [1, 3, 5].map((at) => {
    const share = Number.parseInt(colour.slice(at, at + 2), 16) / 255;
    return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
}

function contrast(one: string, other: string): number {
  const [dark, bright] = [lightOf(one), lightOf(other)].sort((a, b) => a - b);
  return (bright! + 0.05) / (dark! + 0.05);
}

describe.each(Object.entries(labels))('%s', (name, label) => {
  it('is light enough to travel inside the style sheet', () => {
    expect(statSync(new URL(`${name}.svg`, folder)).size).toBeLessThan(4096);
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
