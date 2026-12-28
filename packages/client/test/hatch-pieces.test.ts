import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { pieces, shell } from '../src/ui/hatch-pieces.ts';

const picture = (name: string) => new URL(`../public/souls/hatch/${name}.webp`, import.meta.url);

describe('the pieces of the hatching', () => {
  it('every picture of the hatching is there, and they weigh 620 KB at most', () => {
    const weights = Object.keys(pieces).map((name) => statSync(picture(name)).size);
    expect(weights).toHaveLength(15);
    expect(weights.reduce((sum, weight) => sum + weight, 0)).toBeLessThanOrEqual(620 * 1024);
  });

  it('every piece stays inside the scene', () => {
    for (const [name, [x, y, width, height]] of Object.entries(pieces)) {
      if (name === 'shards' || name === 'dragon') continue;
      expect(Math.min(x, y), name).toBeGreaterThanOrEqual(0);
      expect(x + width, name).toBeLessThanOrEqual(1000);
      expect(y + height, name).toBeLessThanOrEqual(1704);
    }
  });

  it('the shell has a picture for every piece', () => {
    const [, , width, height] = pieces.shards;
    expect([width, height]).toEqual([8 * 160, 12 * 160]);
    expect(readFileSync(picture('shards')).toString('latin1', 8, 12)).toBe('WEBP');
    expect(shell.length).toBeGreaterThanOrEqual(10);
    for (const { row } of shell) {
      expect(Number.isInteger(row)).toBe(true);
      expect(row).toBeGreaterThanOrEqual(0);
      expect(row).toBeLessThan(10);
    }
  });
});
