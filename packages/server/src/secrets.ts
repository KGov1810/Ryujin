const RECOVERY_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const RECOVERY_LENGTH = 16;

export function randomToken(): string {
  return crypto.getRandomValues(new Uint8Array(32)).toHex();
}

export function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]! >>> 1;
}

export function randomRecoveryCode(): string {
  const letters = [...crypto.getRandomValues(new Uint8Array(RECOVERY_LENGTH))].map((byte) => RECOVERY_ALPHABET[byte % RECOVERY_ALPHABET.length]);
  return letters.join('').replace(/(.{4})(?=.)/g, '$1-');
}

export async function digest(text: string): Promise<string> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))).toHex();
}

export function digestRecoveryCode(code: string): Promise<string> {
  return digest(code.toUpperCase().replace(/[^0-9A-Z]/g, '').replaceAll('O', '0').replace(/[IL]/g, '1'));
}

export async function sameInvitation(candidate: string, expected: string): Promise<boolean> {
  const normalize = (text: string) => digest(text.trim().toLowerCase());
  const [a, b] = await Promise.all([normalize(candidate), normalize(expected)]);
  return crypto.subtle.timingSafeEqual(new TextEncoder().encode(a), new TextEncoder().encode(b));
}
