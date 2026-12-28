import { writeFileSync } from 'node:fs';
import { combineCrewFingerprints, combineFingerprints, CREW_GAMES, formatFingerprint, REFERENCE_GAMES } from '../packages/sim/src/index.ts';

const alone = formatFingerprint(combineFingerprints(1, REFERENCE_GAMES));
const together = formatFingerprint(combineCrewFingerprints(1, CREW_GAMES));
const target = new URL('../packages/sim/src/reference.ts', import.meta.url);
const lines = [
  `export const REFERENCE_GAMES = ${REFERENCE_GAMES};`,
  `export const REFERENCE_FINGERPRINT = 0x${alone.toLowerCase()};`,
  `export const CREW_GAMES = ${CREW_GAMES};`,
  `export const CREW_FINGERPRINT = 0x${together.toLowerCase()};`,
];
writeFileSync(target, `${lines.join('\n')}\n`);
console.log(alone, together);
