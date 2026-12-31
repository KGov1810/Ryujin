import { describe, expect, it } from 'vitest';
import { combineFingerprints, EMPTY_FINGERPRINT, hexDistance, MAX_RANK, mix, playReference, REFERENCE_FINGERPRINT, REFERENCE_GAMES, sameHex, SANCTUARY } from '../src/index.ts';
import type { Battle, Biome, Level } from '../src/index.ts';

function ringOf({ id }: Level): number {
  const [q, r] = id.split(':').slice(1).map(Number);
  return q === undefined || r === undefined ? 0 : hexDistance({ q, r }, SANCTUARY);
}

describe('the games that tell one version of the rules from another', () => {
  const battles = Array.from({ length: REFERENCE_GAMES }, (_, i) => playReference(i + 1));

  it('give the fingerprint of this version', () => {
    expect(battles.reduce((combined, { fingerprint }) => mix(combined, fingerprint), EMPTY_FINGERPRINT)).toBe(REFERENCE_FINGERPRINT);
  });

  it('are combined by a phone in the same way', () => {
    expect(combineFingerprints(11, 5, combineFingerprints(1, 10))).toBe(battles.slice(0, 15).reduce((combined, { fingerprint }) => mix(combined, fingerprint), EMPTY_FINGERPRINT));
  });

  it('take dragons back and place them again', () => {
    expect(battles.filter(({ stats }) => stats.retreats > 1).length).toBeGreaterThan(100);
  });

  it('visit every ring of the world up to the last rank', () => {
    const rings = new Set(battles.map(({ level }) => ringOf(level)));
    for (let ring = 1; ring <= MAX_RANK; ring++) expect(rings).toContain(ring);
  });

  it('beat or lose to the wandering boss of every biome, once he has used his skill', () => {
    const visits = battles.filter(({ level }) => level.id.endsWith(':wanderer'));
    expect(visits.every(({ level }) => ringOf(level) >= 6)).toBe(true);
    const met = visits.filter(({ wave, level, stats }) => wave === level.waves.length && (level.biome === 'storm' || stats.longestHold + stats.widestVial + stats.longestAway + stats.widestForge > 0));
    expect(met.length).toBeGreaterThan(10);
    expect(new Set(met.map(({ level }) => level.biome)).size).toBe(5);
    expect(new Set(met.map(({ status }) => status))).toEqual(new Set(['won', 'lost']));
  });

  it('walk through the marsh, free its hounds and receive its vials', () => {
    const marshes = battles.filter(({ level }) => level.biome === 'marsh');
    expect(marshes.filter(({ hatched }) => hatched > 0).length).toBeGreaterThan(100);
    expect(marshes.filter(({ stats }) => stats.widestVial > 1).length).toBeGreaterThan(2);
    expect(new Set(marshes.map(({ status }) => status))).toEqual(new Set(['won', 'lost']));
  });

  it('meet the tide, the lava, the lightning, and all that lives there', () => {
    const of = (biome: Biome): Battle[] => battles.filter(({ level }) => level.biome === biome);
    expect(of('reef').filter(({ kills }) => kills.diver > 0).length).toBeGreaterThan(40);
    expect(of('reef').filter(({ stats }) => stats.longestAway > 0).length).toBeGreaterThan(1);
    expect(of('volcano').filter(({ kills }) => kills.plated > 0).length).toBeGreaterThan(20);
    expect(of('volcano').filter(({ stats }) => stats.widestForge > 0).length).toBeGreaterThan(1);
    expect(of('storm').filter(({ hatched }) => hatched > 0).length).toBeGreaterThan(20);
    expect(of('storm').filter(({ level, dragons }) => dragons.some(({ hex }) => level.rods!.some((rod) => sameHex(rod, hex)))).length).toBeGreaterThan(5);
  });

  it('see late waves far from the sanctuary', () => {
    const far = battles.filter(({ level }) => ringOf(level) > 18);
    expect(far.filter(({ wave, level }) => wave > level.waves.length / 2).length).toBeGreaterThan(10);
  });
});
