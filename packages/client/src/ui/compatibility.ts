import { combineFingerprints, EMPTY_FINGERPRINT, forestEdge, formatFingerprint, REFERENCE_FINGERPRINT, REFERENCE_GAMES } from '@ryujin/sim';

const BATCH = 10;

export interface CompatibilityResult {
  compatible: boolean;
  fingerprint: string;
}

export async function checkCompatibility(progress: (ratio: number) => void): Promise<CompatibilityResult> {
  let fingerprint = EMPTY_FINGERPRINT;
  for (let done = 0; done < REFERENCE_GAMES; done += BATCH) {
    fingerprint = combineFingerprints(forestEdge, done + 1, BATCH, fingerprint);
    progress((done + BATCH) / REFERENCE_GAMES);
    await new Promise((resume) => setTimeout(resume));
  }
  return { compatible: fingerprint === REFERENCE_FINGERPRINT, fingerprint: formatFingerprint(fingerprint) };
}
