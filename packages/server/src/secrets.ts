const RECOVERY_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const RECOVERY_LENGTH = 16;
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const ROOM_LENGTH = 4;
const RANDOM_VALUES = 2 ** 32;

const pool = new Uint32Array(256);
let unread = 0;

export function randomToken(): string {
  return crypto.getRandomValues(new Uint8Array(32)).toHex();
}

export function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]! >>> 1;
}

function randomValue(): number {
  if (unread === 0) unread = crypto.getRandomValues(pool).length;
  return pool[--unread]!;
}

export function randomBelow(bound: number): number {
  const fair = RANDOM_VALUES - (RANDOM_VALUES % bound);
  let value = randomValue();
  while (value >= fair) value = randomValue();
  return value % bound;
}

export function randomRecoveryCode(): string {
  const letters = [...crypto.getRandomValues(new Uint8Array(RECOVERY_LENGTH))].map((byte) => RECOVERY_ALPHABET[byte % RECOVERY_ALPHABET.length]);
  return letters.join('').replace(/(.{4})(?=.)/g, '$1-');
}

export function randomRoomCode(): string {
  return Array.from({ length: ROOM_LENGTH }, () => ROOM_ALPHABET[randomBelow(ROOM_ALPHABET.length)]).join('');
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
