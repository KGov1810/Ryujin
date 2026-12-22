export const EMPTY_FINGERPRINT = 0x811c9dc5;

export function mix(fingerprint: number, value: number): number {
  const stirred = Math.imul(fingerprint ^ value, 0x9e3779b1);
  return Math.imul(stirred ^ (stirred >>> 15), 0x85ebca6b) >>> 0;
}

export function formatFingerprint(fingerprint: number): string {
  return fingerprint.toString(16).toUpperCase().padStart(8, '0');
}
