import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestHarness } from 'wrangler';
import { momentOf, rescue } from '../src/rescue.ts';

const BOOKMARK = '0000007b-0000b26e-00001538-0c3e87bb37b3db5cc52eedb93cd3b96b';
const NOW = Date.parse('2026-12-29T18:00:00Z');

function pretend(find: (time: number | Date) => Promise<string> = async (time) => `at ${new Date(time).toISOString()}`) {
  const steps: string[] = [];
  const claimed = new Set<string>();
  const state = {
    storage: {
      getBookmarkForTime: find,
      onNextSessionRestoreBookmark: async (bookmark: string) => {
        steps.push(`restore ${bookmark}`);
        return 'before';
      },
    },
    abort: () => steps.push('restart'),
  };
  const claim = async (to: string) => {
    if (claimed.has(to)) return false;
    claimed.add(to);
    return true;
  };
  return { steps, run: (to: string) => rescue(state, to, claim) };
}

describe('a rescue', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    return () => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    };
  });

  it('brings the games back once to the hour of Paris, then lets them run', async () => {
    const { steps, run } = pretend();
    await run('2026-12-29 14:30');
    expect(steps).toEqual(['restore at 2026-12-29T13:30:00.000Z', 'restart']);
    expect(console.warn).toHaveBeenCalledExactlyOnceWith('Rescue: the games go back to 2026-12-29 14:30. To cancel it, set RESCUE to before');
    await run('2026-12-29 14:30');
    expect(steps).toHaveLength(2);
    await run('2026-12-29 14:20:30');
    expect(steps.slice(2)).toEqual(['restore at 2026-12-29T13:20:30.000Z', 'restart']);
  });

  it('accepts the bookmark that cancels the last rescue', async () => {
    const { steps, run } = pretend();
    await run(BOOKMARK);
    expect(steps).toEqual([`restore ${BOOKMARK}`, 'restart']);
  });

  it.each(['hier', '2026-12-29', '29/12/2026 14:30', '2026-12-29 25:00', '2026-12-29 19:01', '2026-11-29 18:59'])('leaves the games alone when the moment is « %s »', async (to) => {
    const { steps, run } = pretend();
    await run(to);
    expect(steps).toEqual([]);
    expect(console.error).toHaveBeenCalledOnce();
  });

  it('leaves the games alone when Cloudflare refuses', async () => {
    const { steps, run } = pretend(() => Promise.reject(new Error('No history')));
    await run('2026-12-29 14:30');
    expect(steps).toEqual([]);
    expect(console.error).toHaveBeenCalledExactlyOnceWith('Rescue to 2026-12-29 14:30 failed', expect.objectContaining({ message: 'No history' }));
  });

  it('reads the hour of Paris in winter, in summer and around the change', () => {
    vi.setSystemTime('2027-11-01T12:00:00Z');
    const read = (to: string) => new Date(momentOf(to)).toISOString();
    expect(read('2027-10-31 03:00')).toBe('2027-10-31T02:00:00.000Z');
    expect(read('2027-10-31 01:59')).toBe('2027-10-30T23:59:00.000Z');
    expect(read('2027-10-30 00:10:05')).toBe('2027-10-29T22:10:05.000Z');
  });
});

describe('the server with a rescue that cannot work', () => {
  const to = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' }).format(Date.now() - 3_600_000);
  const server = createTestHarness({ root: fileURLToPath(new URL('..', import.meta.url)), workers: [{ configPath: './wrangler.jsonc', secrets: { INVITE_CODE: 'dragons-du-soir-2026' }, vars: { RESCUE: to } }] });
  beforeAll(() => server.listen(), 60_000);
  afterAll(() => server.close());

  it('says it in the logs and keeps answering', async () => {
    for (let restart = 0; restart < 2; restart++) {
      const answer = await server.fetch('/api/me');
      expect([answer.status, await answer.json()]).toEqual([401, { error: 'signed-out' }]);
      await server.getWorker().evictDurableObject('Realm', { name: 'ryujin' });
    }
    expect(server.getLogs().filter(({ level, message }) => level === 'error' && message.includes('Rescue')).map(({ message }) => message)).toEqual([expect.stringContaining(`Rescue to ${to} failed`)]);
  }, 60_000);
});
