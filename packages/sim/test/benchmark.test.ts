import { describe, expect, it } from 'vitest';
import { hexDistance, MAX_RANK, playReference, REFERENCE_GAMES, SANCTUARY } from '../src/index.ts';
import type { Level } from '../src/index.ts';

function ringOf({ id }: Level): number {
  const [q, r] = id.split(':').slice(1).map(Number);
  return q === undefined || r === undefined ? 0 : hexDistance({ q, r }, SANCTUARY);
}

describe('the games that tell one version of the rules from another', () => {
  const battles = Array.from({ length: REFERENCE_GAMES }, (_, i) => playReference(i + 1));

  it('take dragons back and place them again', () => {
    expect(battles.filter(({ stats }) => stats.retreats > 1).length).toBeGreaterThan(100);
  });

  it('visit every ring of the world up to the last rank', () => {
    const rings = new Set(battles.map(({ level }) => ringOf(level)));
    for (let ring = 1; ring <= MAX_RANK; ring++) expect(rings).toContain(ring);
  });

  it('see late waves far from the sanctuary', () => {
    const far = battles.filter(({ level }) => ringOf(level) > 18);
    expect(far.filter(({ wave, level }) => wave > level.waves.length / 2).length).toBeGreaterThan(10);
  });
});
