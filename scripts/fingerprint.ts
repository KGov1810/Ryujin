import { writeFileSync } from 'node:fs';
import { combineFingerprints, forestEdge, formatFingerprint, REFERENCE_GAMES } from '../packages/sim/src/index.ts';

const fingerprint = combineFingerprints(forestEdge, 1, REFERENCE_GAMES);
const target = new URL('../packages/sim/src/reference.ts', import.meta.url);
writeFileSync(target, `export const REFERENCE_GAMES = ${REFERENCE_GAMES};\nexport const REFERENCE_FINGERPRINT = 0x${formatFingerprint(fingerprint).toLowerCase()};\n`);
console.log(formatFingerprint(fingerprint));
