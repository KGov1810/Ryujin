import { describeCard, RULES } from '@ryujin/sim';
import type { ErrorCode, Outcome, Player } from '@ryujin/server/protocol';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Account, RECONNECTION_DELAY, ServerError } from '../src/account.ts';
import type { Verdict } from '../src/account.ts';
import { explainLateVerdict, explainOutcome, explainRenewal } from '../src/ui/messages.ts';
import { noQuests } from './players.ts';

const KEY = 'ryujin.pending';
const player: Player = { name: 'Kévin', rank: 1, experience: 0, shards: 0, dragons: [], team: [], sealed: 0, events: [], quests: noQuests, lesson: null, tips: [], eventsEndIn: 3_600_000, souls: [], won: [] };
const outcome: Outcome = { won: true, challenge: false, event: null, soul: true, quests: [], experience: 33, shards: 12, player: { ...player, shards: 12 } };
const wait = (delay = 0) => vi.advanceTimersByTimeAsync(delay);

let storage: Map<string, string>;
let isCut: boolean;
let refusal: ErrorCode | null;
let sick: string[];
let finished: string[];
let joined: { id: string }[];
let name: string;
let told: [string, Verdict][];
let server: { isAway: boolean; isBroken: boolean };

const kept = (): string[] => JSON.parse(storage.get(KEY) ?? '[]').map(({ id }: { id: string }) => id);
const keep = (...ids: string[]) => storage.set(KEY, JSON.stringify(ids.map((id) => ({ id, rules: RULES, recording: [] }))));
const refusals = () => told.map(([id, verdict]) => [id, verdict instanceof ServerError ? verdict.code : 'counted']);
const createAccount = (changed = () => {}) => new Account(changed, (id, verdict) => told.push([id, verdict]));

function answer(url: string, method: string, body: string): Response {
  if (isCut || (server.isAway && url.endsWith('/me'))) throw new TypeError('Failed to fetch');
  if (server.isBroken) {
    finished.push(url);
    return new Response('<h1>Error 1101</h1>', { status: 500 });
  }
  const id = /battles\/(.+)\/finish/.exec(url)?.[1];
  if (id) finished.push(id);
  if (url.endsWith('/join')) joined.push(JSON.parse(body));
  if (id && name === 'Ren') return Response.json({ error: 'battle' }, { status: 404 });
  if (id && sick.includes(id)) return Response.json({ error: 'internal' }, { status: 500 });
  if (refusal && method === 'POST') return Response.json({ error: refusal }, { status: refusal === 'internal' ? 500 : 409 });
  if (method === 'DELETE') return new Response(null, { status: 204 });
  if (url.endsWith('/join')) return Response.json({ player, recovery: 'AAAA-BBBB-CCCC-DDDD' }, { status: 201 });
  const present = { ...player, name };
  return Response.json(id ? { ...outcome, player: { ...outcome.player, name } } : url.endsWith('/battles') ? { id: 'battle' } : present);
}

beforeEach(() => {
  vi.useFakeTimers();
  [storage, isCut, refusal, sick, finished, joined, told, name] = [new Map(), false, null, [], [], [], [], player.name];
  server = { isAway: false, isBroken: false };
  vi.stubGlobal('window', {
    setTimeout: (action: () => void, delay: number) => setTimeout(action, delay),
    clearTimeout: (timer: number) => clearTimeout(timer),
  });
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
  vi.stubGlobal('fetch', vi.fn(async (url: string, { method, body = '' }: { method: string; body?: string }) => {
    if (server.isAway && url.endsWith('/me')) await new Promise((resolve) => setTimeout(resolve, 1000));
    return answer(url, method, body);
  }));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('a victory', () => {
  it('is counted at once when the network is there', async () => {
    const account = createAccount();
    await account.load();
    await account.finishBattle('battle', []);
    expect(told).toEqual([['battle', outcome]]);
    expect([account.player, kept(), vi.getTimerCount()]).toEqual([outcome.player, [], 0]);
  });

  it('is sent again by itself after a cut, without waiting for the phone to notice', async () => {
    const account = createAccount();
    await account.load();
    isCut = true;
    await account.finishBattle('battle', []);
    expect(refusals()).toEqual([['battle', 'offline']]);
    expect(kept()).toEqual(['battle']);
    await wait(RECONNECTION_DELAY * 2);
    isCut = false;
    await wait(RECONNECTION_DELAY);
    expect(told.at(-1)).toEqual(['battle', outcome]);
    expect([finished, kept(), vi.getTimerCount()]).toEqual([['battle'], [], 0]);
  });

  it('is kept when the battle ends while the account is out of reach', async () => {
    const account = createAccount();
    isCut = true;
    await account.load();
    expect(account.player).toBeNull();
    await account.finishBattle('battle', []);
    expect(kept()).toEqual(['battle']);
    isCut = false;
    await wait(RECONNECTION_DELAY);
    expect([account.status, kept(), told.at(-1)]).toEqual(['member', [], ['battle', outcome]]);
  });

  it('is kept after a failure of the server, which is asked less and less often', async () => {
    const account = createAccount();
    await account.load();
    refusal = 'internal';
    await account.finishBattle('battle', []);
    expect([refusals(), kept()]).toEqual([[['battle', 'internal']], ['battle']]);
    await wait(60 * 60 * 1000);
    expect(finished.length).toBeGreaterThan(8);
    expect(finished.length).toBeLessThan(20);
    refusal = null;
    await wait(5 * 60 * 1000);
    expect([kept(), told.at(-1), vi.getTimerCount()]).toEqual([[], ['battle', outcome], 0]);
  });

  it('is kept when the session is over, and sent once the player is back', async () => {
    const account = createAccount();
    await account.load();
    refusal = 'signed-out';
    await account.finishBattle('battle', []);
    expect([account.status, kept(), refusals(), vi.getTimerCount()]).toEqual(['guest', ['battle'], [['battle', 'signed-out']], 0]);
    refusal = null;
    await account.recover('code');
    await wait();
    expect([kept(), told.at(-1)]).toEqual([[], ['battle', outcome]]);
  });

  it('is sent even when it cannot be stored', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('Full', 'QuotaExceededError');
      },
      removeItem: () => {},
    });
    const account = createAccount();
    await account.load();
    isCut = true;
    await account.finishBattle('battle', []);
    isCut = false;
    await wait(RECONNECTION_DELAY);
    expect([finished, told.at(-1), vi.getTimerCount()]).toEqual([['battle'], ['battle', outcome], 0]);
  });

  it('is not forgotten when it ends while an older one is being sent', async () => {
    keep('old');
    const account = createAccount();
    const loading = account.load();
    await Promise.resolve();
    void account.finishBattle('new', []);
    await loading;
    await wait();
    expect(finished).toEqual(['old', 'new']);
    expect(kept()).toEqual([]);
  });

  it('brings the account back when it is refused while the account is out of reach', async () => {
    const account = createAccount();
    await account.load();
    isCut = true;
    server.isAway = true;
    void account.load();
    await wait(1000);
    expect(account.status).toBe('offline');
    [isCut, refusal] = [false, 'outdated'];
    await account.finishBattle('battle', []);
    expect([refusals().at(-1), kept()]).toEqual([['battle', 'outdated'], []]);
    [refusal, server.isAway] = [null, false];
    await wait(RECONNECTION_DELAY);
    expect(account.status).toBe('member');
  });

  it('keeps being sent when the account is read again meanwhile, and in vain', async () => {
    const account = createAccount();
    await account.load();
    isCut = true;
    await account.finishBattle('battle', []);
    isCut = false;
    server.isAway = true;
    void account.load();
    await account.fuse('okibi');
    await wait(1000);
    expect([account.status, kept()]).toEqual(['member', ['battle']]);
    await wait(RECONNECTION_DELAY);
    expect(kept()).toEqual([]);
  });

  it('is asked for less often when the server answers with a page instead of an error', async () => {
    const account = createAccount();
    await account.load();
    server.isBroken = true;
    await account.finishBattle('battle', []);
    expect(refusals()).toEqual([['battle', 'internal']]);
    await wait(60 * 60 * 1000);
    expect(finished.length).toBeLessThan(20);
  });

  it('waits as little as at first once the server is well again', async () => {
    const account = createAccount();
    await account.load();
    refusal = 'internal';
    await account.finishBattle('one', []);
    await wait(60 * 60 * 1000);
    refusal = null;
    await account.finishBattle('two', []);
    refusal = 'internal';
    await account.finishBattle('three', []);
    refusal = null;
    await wait(RECONNECTION_DELAY * 2);
    expect([kept(), told.at(-1)]).toEqual([[], ['three', outcome]]);
  });

  it('is told once, even when the storage cannot be written any more', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    keep('battle');
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: () => {
        throw new DOMException('Full', 'QuotaExceededError');
      },
    });
    await createAccount().load();
    await wait(60 * 1000);
    expect([refusals(), finished, vi.getTimerCount()]).toEqual([[['battle', 'counted']], ['battle'], 0]);
  });

  it('tells every kept victory that the network is away', async () => {
    const account = createAccount();
    await account.load();
    keep('old');
    isCut = true;
    await account.finishBattle('new', []);
    expect(refusals()).toEqual([['old', 'offline'], ['new', 'offline']]);
  });
});

describe('a kept victory', () => {
  it.each(['outdated', 'battle', 'request'] as const)('is told and given up when the server answers %s', async (code) => {
    keep('one', 'two');
    refusal = code;
    await createAccount().load();
    expect(refusals()).toEqual([['one', code], ['two', code]]);
    expect([kept(), vi.getTimerCount()]).toEqual([[], 0]);
  });

  it('does not block the others when the server fails on it', async () => {
    keep('sick', 'fine');
    sick = ['sick'];
    await createAccount().load();
    expect(refusals()).toEqual([['sick', 'internal'], ['fine', 'counted']]);
    expect([kept(), vi.getTimerCount()]).toEqual([['sick'], 1]);
  });

  it('is ignored when it is not readable', async () => {
    storage.set(KEY, '[null, 4]');
    const account = createAccount();
    await account.load();
    expect([account.status, told]).toEqual(['member', []]);
  });

  it('goes away with the account', async () => {
    const account = createAccount();
    await account.load();
    isCut = true;
    await account.finishBattle('battle', []);
    isCut = false;
    await account.erase();
    await wait(RECONNECTION_DELAY * 2);
    expect([kept(), finished, account.status]).toEqual([[], [], 'guest']);
  });
});

describe('a victory on a phone that several players share', () => {
  const card = describeCard({ q: 1, r: 0 });

  async function leaveVictory(account: Account): Promise<void> {
    await account.load();
    await account.startBattle(card, []);
    refusal = 'signed-out';
    await account.finishBattle('battle', []);
    refusal = null;
    expect([account.status, kept()]).toEqual(['guest', ['battle']]);
  }

  it('waits for its own player', async () => {
    const account = createAccount();
    await leaveVictory(account);
    name = 'Ren';
    await account.recover('code');
    await wait(RECONNECTION_DELAY * 3);
    expect([kept(), refusals(), vi.getTimerCount()]).toEqual([['battle'], [['battle', 'signed-out']], 0]);
    name = 'Kévin';
    await account.recover('code');
    await wait();
    expect([kept(), refusals().at(-1)]).toEqual([[], ['battle', 'counted']]);
  });

  it('is counted for a player who took a new name on another phone', async () => {
    const account = createAccount();
    await leaveVictory(account);
    name = 'Kévin II';
    await account.recover('code');
    await wait();
    expect([kept(), refusals().at(-1)]).toEqual([[], ['battle', 'counted']]);
  });

  it('waits for its own player, even when the session ended before the battle', async () => {
    const account = createAccount();
    await account.load();
    await account.startBattle(card, []);
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ error: 'signed-out' }, { status: 401 }));
    await account.refresh();
    expect(account.status).toBe('guest');
    isCut = true;
    await account.finishBattle('battle', []);
    [isCut, name] = [false, 'Ren'];
    await account.recover('code');
    await wait(RECONNECTION_DELAY);
    expect(kept()).toEqual(['battle']);
  });

  it('is not told to someone else when the network is away', async () => {
    const account = createAccount();
    await leaveVictory(account);
    name = 'Ren';
    await account.recover('code');
    await wait();
    [isCut, told] = [true, []];
    await account.finishBattle('other', []);
    expect([refusals(), kept()]).toEqual([[['other', 'offline']], ['battle', 'other']]);
  });

  it('survives the end of the account of someone else', async () => {
    const account = createAccount();
    await leaveVictory(account);
    name = 'Ren';
    await account.recover('code');
    await account.erase();
    expect(kept()).toEqual(['battle']);
  });

  it('follows its player to a new name', async () => {
    const account = createAccount();
    await account.load();
    await account.startBattle(card, []);
    isCut = true;
    await account.finishBattle('battle', []);
    isCut = false;
    name = 'Kévin II';
    await account.rename(name);
    await wait(RECONNECTION_DELAY);
    expect([kept(), refusals().at(-1)]).toEqual([[], ['battle', 'counted']]);
  });

  it('is still sent by itself after a failure of the server, once its player has a new name', async () => {
    const account = createAccount();
    await account.load();
    await account.startBattle(card, []);
    isCut = true;
    await account.finishBattle('battle', []);
    [isCut, name, sick] = [false, 'Kévin II', ['battle']];
    await account.rename(name);
    await wait(RECONNECTION_DELAY);
    expect([kept(), refusals().at(-1)]).toEqual([['battle'], ['battle', 'internal']]);
    sick = [];
    await wait(RECONNECTION_DELAY * 2);
    expect([kept(), refusals().at(-1)]).toEqual([[], ['battle', 'counted']]);
  });
});

describe('joining', () => {
  it('asks for the same place again after a cut, and for another one later', async () => {
    const account = createAccount();
    refusal = 'internal';
    await expect(account.join({ invite: 'i', name: 'Kévin' })).rejects.toThrow('internal');
    refusal = null;
    expect(await account.join({ invite: 'i', name: 'Kévin' })).toBe('AAAA-BBBB-CCCC-DDDD');
    expect(joined).toEqual([joined[0], { invite: 'i', name: 'Kévin', id: joined[0]!.id }]);
    await account.erase();
    await account.join({ invite: 'i', name: 'Kévin' });
    expect(joined[2]!.id).not.toBe(joined[0]!.id);
  });
});

describe('the account', () => {
  it('leaves a trace of an error of the screens', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const account = createAccount(() => {
      if (account.status === 'member') throw new TypeError('A screen is broken');
    });
    await account.load();
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ message: 'A screen is broken' }));
  });

  it('does not take a cut for an empty list of friends', async () => {
    const account = createAccount();
    isCut = true;
    expect(await account.friends()).toBeNull();
  });
});

describe('the words', () => {
  const textOf = (code: ErrorCode | 'offline') => explainOutcome(new ServerError(code));

  it('say that a victory is kept, or why it is lost', () => {
    for (const code of ['offline', 'internal', 'signed-out'] as const) expect(textOf(code)).toContain('ta victoire est gardée');
    for (const code of ['outdated', 'battle', 'request'] as const) expect(textOf(code)).toContain('Ta victoire n’a pas pu être comptée');
  });

  it('tell a late victory only when something changed', () => {
    expect(explainLateVerdict(outcome)).toBe('Ta victoire est comptée : +33 d’expérience, +12 éclats et une âme scellée !');
    expect(explainLateVerdict({ ...outcome, soul: false })).toBe('Ta victoire est comptée : +33 d’expérience et +12 éclats.');
    expect(explainLateVerdict({ ...outcome, experience: 0, shards: 0, soul: false })).toBe('');
    expect(explainLateVerdict({ ...outcome, won: false })).toContain('ne compte pas');
    expect(explainLateVerdict(new ServerError('offline'))).toBe('');
    expect(explainLateVerdict(new ServerError('signed-out'))).toBe(textOf('signed-out'));
    expect(explainLateVerdict(new ServerError('battle'))).toBe(textOf('battle'));
  });

  it('warn that the old recovery code may be gone', () => {
    expect(explainRenewal(new ServerError('offline'))).toContain('Ton ancien code ne marche peut-être plus');
    expect(explainRenewal(new ServerError('internal'))).not.toContain('ancien code');
  });
});

describe('a session that another phone ended', () => {
  it('is noticed the next time the account is read', async () => {
    const account = createAccount();
    await account.load();
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'signed-out' }, { status: 401 })));
    await account.refresh();
    expect([account.status, account.player]).toEqual(['guest', null]);
  });
});

describe('the events of the day', () => {
  it('are read again once, a little after midnight', async () => {
    const account = createAccount();
    const asked = (): number => vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith('/me')).length;
    await account.load();
    await wait(player.eventsEndIn);
    account.watchMidnight();
    expect(asked()).toBe(1);
    await wait(3000);
    account.watchMidnight();
    account.watchMidnight();
    await wait();
    account.watchMidnight();
    expect(asked()).toBe(2);
    await wait(player.eventsEndIn + 3000);
    isCut = true;
    account.watchMidnight();
    await wait();
    account.watchMidnight();
    expect([asked(), account.status, account.player]).toEqual([3, 'member', player]);
    isCut = false;
    await wait(RECONNECTION_DELAY);
    account.watchMidnight();
    await wait();
    account.watchMidnight();
    expect(asked()).toBe(4);
  });
});
