import { describe, expect, it } from 'vitest';
import { combineFingerprints, REFERENCE_FINGERPRINT, REFERENCE_GAMES } from '../src/index.ts';

describe('reference fingerprint', () => {
  it('matches the thousand reference games', () => {
    expect(combineFingerprints(1, REFERENCE_GAMES)).toBe(REFERENCE_FINGERPRINT);
  }, 120_000);
});
