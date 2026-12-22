export const EMPTY_FINGERPRINT = 0x811c9dc5;

export function mix(fingerprint: number, value: number): number {
  let result = fingerprint;
  for (let shift = 0; shift < 32; shift += 8) {
    result = Math.imul(result ^ ((value >>> shift) & 0xff), 0x01000193) >>> 0;
  }
  return result;
}

export function formatFingerprint(fingerprint: number): string {
  return fingerprint.toString(16).toUpperCase().padStart(8, '0');
}
