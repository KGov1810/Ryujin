import { formatFingerprint } from './fingerprint.ts';
import { CREW_FINGERPRINT, REFERENCE_FINGERPRINT } from './reference.ts';

export const RULES = formatFingerprint(REFERENCE_FINGERPRINT);
export const CREW_RULES = formatFingerprint(CREW_FINGERPRINT);
