import type { Seat } from '@ryujin/sim';
import type { RoomNews, WishKind } from './protocol.ts';

export const ANSWER_TIME = 8000;

export interface Wish {
  kind: WishKind;
  seat: Seat;
  wave: number;
  yes: Seat[];
  until: number;
}

export const isWishKind = (value: unknown): value is WishKind => value === 'wave' || value === 'pace';

export const describeWish = ({ kind, seat, yes, until }: Wish): RoomNews => ({ type: 'wish', kind, seat, yes, left: until - Date.now() });

export function lapseOf({ kind, wave, until }: Wish, currentWave: number, now: number): 'gone' | 'late' | null {
  if (kind === 'wave' && wave !== currentWave) return 'gone';
  return now >= until ? 'late' : null;
}

export function agree(wish: Wish, seat: Seat): void {
  if (!wish.yes.includes(seat)) wish.yes.push(seat);
}

export const isGranted = ({ yes }: Wish, here: readonly Seat[]): boolean => here.length > 0 && here.every((seat) => yes.includes(seat));
