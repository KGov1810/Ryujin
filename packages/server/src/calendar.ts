const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const clock = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Paris', hour: 'numeric', hourCycle: 'h23' });

function offsetAt(now: number): number {
  return ((Number(clock.format(now)) - new Date(now).getUTCHours() + 24) % 24) * HOUR;
}

export const hourOfParis = (shown: number): number => shown - offsetAt(shown - offsetAt(shown));

export function dayOf(now: number): number {
  return Math.floor((now + offsetAt(now)) / DAY);
}

export function timeLeft(now: number): number {
  const midnight = (dayOf(now) + 1) * DAY;
  return midnight - offsetAt(midnight - offsetAt(now)) - now;
}
