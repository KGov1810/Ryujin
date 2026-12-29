import { hourOfParis } from './calendar.ts';

export interface Timeline {
  storage: { getBookmarkForTime(time: number): Promise<string>; onNextSessionRestoreBookmark(bookmark: string): Promise<string> };
  abort(reason?: string): void;
}

const MOMENT = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/;
const BOOKMARK = /^[\w-]{20,}$/;
const HISTORY = 30 * 24 * 60 * 60 * 1000;

export function momentOf(to: string): number {
  const shown = MOMENT.test(to) ? Date.parse(`${to.replace(' ', 'T')}Z`) : NaN;
  const moment = Number.isNaN(shown) ? NaN : hourOfParis(shown);
  const age = Date.now() - moment;
  if (!(age > 0 && age < HISTORY)) throw new Error('Expected a moment of the last 30 days in Paris, as 2026-12-29 14:30');
  return moment;
}

export async function rescue(state: Timeline, to: string, claim: (to: string) => Promise<boolean>): Promise<void> {
  try {
    if (!(await claim(to))) return;
    const bookmark = BOOKMARK.test(to) ? to : await state.storage.getBookmarkForTime(momentOf(to));
    const undo = await state.storage.onNextSessionRestoreBookmark(bookmark);
    console.warn(`Rescue: the games go back to ${to}. To cancel it, set RESCUE to ${undo}`);
  } catch (error) {
    console.error(`Rescue to ${to} failed`, error);
    return;
  }
  state.abort('rescue');
}
