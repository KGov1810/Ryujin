import { describe, expect, it } from 'vitest';
import { biomeRules, describeCard, levelOf, playPlan, skilled, spiral, spread, usualCompany } from '../src/index.ts';
import type { Biome, EventId, Strategy } from '../src/index.ts';

const RINGS = 30;
const GAMES = 160;
const world = Array.from({ length: 3 * RINGS * (RINGS + 1) }, (_, i) => describeCard(spiral(i))).filter(({ den, difficulty }) => !den && difficulty >= 6);

function winRate(biome: Biome, event: EventId | null = null, strategy: Strategy = skilled): number {
  const rings = Array.from({ length: RINGS - 5 }, (_, i) => world.filter((card) => card.biome === biome && card.difficulty === 6 + i)).filter((ring) => ring.length > 0);
  const wins = Array.from({ length: GAMES }, (_, game) => {
    const ring = rings[game % rings.length]!;
    const level = levelOf(describeCard(ring[(game * 7) % ring.length]!.hex, event));
    const { team, ranks, fusions } = usualCompany(ring[0]!.difficulty);
    return playPlan(level, game + 1, strategy(level, game + 1, team), true, ranks, fusions).status === 'won';
  });
  return wins.filter(Boolean).length / GAMES;
}

describe('the balance of the biomes', () => {
  it('ask as much of a good player as the forest', () => {
    const forest = winRate('forest');
    for (const biome of (Object.keys(biomeRules) as Biome[]).filter((id) => id !== 'forest')) expect(Math.abs(winRate(biome) - forest), biome).toBeLessThan(0.15);
  }, 120_000);

  it('give a fair chance against every wandering boss', () => {
    for (const biome of Object.keys(biomeRules) as Biome[]) {
      const rate = winRate(biome, 'wanderer', biome === 'marsh' ? spread : skilled);
      expect(rate, biome).toBeGreaterThan(0.32);
      expect(rate, biome).toBeLessThan(0.72);
    }
  }, 120_000);
});
