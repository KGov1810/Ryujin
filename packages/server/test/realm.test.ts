import { mkdirSync } from 'node:fs';
import { careful, describeCard, hexDistance, levelOf, neighbors, recordPlan, replay, rewardOf, RULES, SANCTUARY, skilled, spiral, starterIds } from '@ryujin/sim';
import type { Hex, Recording } from '@ryujin/sim';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestHarness } from 'wrangler';
import type { Friend, Outcome, Player, Ticket, Welcome } from '../src/protocol.ts';

const INVITE = 'dragons-du-soir-2026';
const root = new URL('..', import.meta.url).pathname;
const server = createTestHarness({ root, workers: [{ configPath: './wrangler.jsonc', secrets: { INVITE_CODE: INVITE } }] });

interface Answer<T> {
  status: number;
  body: T & { error?: string };
  cookie: string;
  setCookie: string;
}

interface Call {
  method?: string;
  body?: unknown;
  cookie?: string;
  headers?: Record<string, string>;
}

async function call<T = object>(path: string, { method = 'POST', body, cookie = '', headers = {} }: Call = {}): Promise<Answer<T>> {
  const response = await server.fetch(path, {
    method,
    headers: { ...(method === 'POST' ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...headers },
    ...(method === 'POST' ? { body: typeof body === 'string' ? body : JSON.stringify(body ?? {}) } : {}),
  });
  const setCookie = response.headers.get('set-cookie') ?? '';
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : {}) as T & { error?: string }, cookie: setCookie.split(';')[0]!, setCookie };
}

const join = (name: string, invite = INVITE) => call<Welcome>('/api/join', { body: { name, invite } });
const me = (cookie: string) => call<Player>('/api/me', { method: 'GET', cookie });
const friends = (cookie: string) => call<Friend[]>('/api/friends', { method: 'GET', cookie });
const FIRST: Hex = { q: 1, r: 0 };
const startBattle = (cookie: string, hex: unknown = FIRST, rules: string = RULES) => call<Ticket>('/api/battles', { cookie, body: { rules, hex } });
const finishBattle = (cookie: string, id: string, recording: unknown, rules: string = RULES) => call<Outcome>(`/api/battles/${id}/finish`, { cookie, body: { rules, recording } });

function winningRecording({ seed, ranks, hex }: Ticket): Recording {
  const level = levelOf(describeCard(hex));
  for (let attempt = 0; attempt < 200; attempt++) {
    const plan = attempt === 0 ? careful(level, seed) : skilled(level, attempt);
    const { battle, recording } = recordPlan(level, seed, plan, { powers: true, ranks });
    if (battle.status === 'won') return recording;
  }
  throw new Error(`No victory found on ${hex.q},${hex.r}`);
}

beforeAll(async () => {
  mkdirSync(new URL('../../client/dist', import.meta.url), { recursive: true });
  await server.listen();
}, 60_000);

beforeEach(() => server.reset(), 60_000);

afterAll(() => server.close());

describe('joining', () => {
  it('creates a player with three dragons and a protected session', async () => {
    const { status, body, cookie, setCookie } = await join('Kévin');
    expect(status).toBe(201);
    expect(body.player).toEqual({ name: 'Kévin', rank: 1, experience: 0, shards: 0, dragons: starterIds.map((id) => ({ id, rank: 1, experience: 0 })), won: [] });
    expect(body.recovery).toMatch(/^[0-9A-Z]{4}(-[0-9A-Z]{4}){3}$/);
    for (const flag of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/']) expect(setCookie).toContain(flag);
    expect(setCookie).toMatch(/^__Host-/);
    expect((await me(cookie)).body.name).toBe('Kévin');
  });

  it('accepts the invitation whatever the case and spaces around it', async () => {
    expect((await join('Aiko', `  ${INVITE.toUpperCase()} `)).status).toBe(201);
  });

  it('refuses a wrong invitation', async () => {
    const { status, body } = await join('Intrus', 'dragons-du-soir-2025');
    expect([status, body.error]).toEqual([403, 'invite']);
  });

  it.each(['', 'a', 'x'.repeat(17), '<b>hé</b>', '   ', '-ab', 42, null])('refuses the name %j', async (name) => {
    const { status, body } = await call('/api/join', { body: { name, invite: INVITE } });
    expect([status, body.error]).toEqual([422, 'name']);
  });

  it('refuses a name already used, whatever the case', async () => {
    await join('Ryoko');
    const { status, body } = await join('RYOKO');
    expect([status, body.error]).toEqual([409, 'taken']);
  });

  it('stops at ten players', async () => {
    for (let i = 0; i < 10; i++) expect((await join(`Joueur ${i}`)).status).toBe(201);
    const { status, body } = await join('Onzième');
    expect([status, body.error]).toEqual([409, 'full']);
  });

  it('keeps a member from creating a second player by mistake', async () => {
    const { cookie } = await join('Mika');
    const { status, body } = await call('/api/join', { cookie, body: { name: 'Mika 2', invite: INVITE } });
    expect([status, body.error]).toEqual([409, 'member']);
  });

  it('blocks an address after ten wrong invitations', async () => {
    for (let i = 0; i < 10; i++) expect((await join('Intrus', `essai numéro ${i}`)).status).toBe(403);
    const { status, body } = await join('Ami');
    expect([status, body.error]).toEqual([429, 'wait']);
  });
});

describe('recovering', () => {
  it('opens the same game on another phone', async () => {
    const { body, cookie } = await join('Sora');
    const other = await call<Player>('/api/recover', { body: { code: body.recovery.toLowerCase().replaceAll('-', ' ') } });
    expect(other.status).toBe(200);
    expect(other.body.name).toBe('Sora');
    expect(other.cookie).not.toBe(cookie);
    expect((await me(other.cookie)).status).toBe(200);
    expect((await me(cookie)).status).toBe(200);
  });

  it('refuses a wrong code, then blocks after ten tries', async () => {
    const { body } = await join('Sora');
    for (let i = 0; i < 10; i++) {
      const { status, body: refusal } = await call('/api/recover', { body: { code: `AAAA-BBBB-CCCC-000${i}` } });
      expect([status, refusal.error]).toEqual([403, 'code']);
    }
    expect((await call('/api/recover', { body: { code: body.recovery } })).status).toBe(429);
  });

  it('replaces the old code by the new one', async () => {
    const { body, cookie } = await join('Sora');
    const renewed = await call<{ recovery: string }>('/api/recovery-code', { cookie });
    expect(renewed.status).toBe(200);
    expect(renewed.body.recovery).not.toBe(body.recovery);
    expect((await call('/api/recover', { body: { code: body.recovery } })).status).toBe(403);
    expect((await call('/api/recover', { body: { code: renewed.body.recovery } })).status).toBe(200);
  });
});

describe('sessions', () => {
  it.each([
    ['GET', '/api/me'],
    ['DELETE', '/api/me'],
    ['GET', '/api/friends'],
    ['POST', '/api/recovery-code'],
    ['POST', '/api/battles'],
    ['POST', '/api/battles/abc/finish'],
  ])('%s %s needs a session', async (method, path) => {
    for (const cookie of ['', '__Host-ryujin=', '__Host-ryujin=forged']) {
      const { status, body } = await call(path, { method, cookie, body: { rules: RULES } });
      expect([status, body.error]).toEqual([401, 'signed-out']);
    }
  });

  it('erases the player for good', async () => {
    const { body, cookie } = await join('Adieu');
    const { status, setCookie } = await call('/api/me', { method: 'DELETE', cookie });
    expect(status).toBe(204);
    expect(setCookie).toContain('Max-Age=0');
    expect((await me(cookie)).status).toBe(401);
    expect((await call('/api/recover', { body: { code: body.recovery } })).status).toBe(403);
    expect((await join('Adieu')).status).toBe(201);
  });
});

describe('battles', () => {
  it('rewards a victory once, even when it is sent twice', async () => {
    const { cookie } = await join('Hana');
    const { status, body: ticket } = await startBattle(cookie);
    expect(status).toBe(201);
    expect(ticket).toMatchObject({ hex: FIRST, ranks: { okibi: 1, shizuku: 1, hibana: 1 } });
    const recording = winningRecording(ticket);
    const card = describeCard(FIRST);
    const reward = rewardOf(card, replay(levelOf(card), ticket.seed, ticket.ranks, recording));
    const first = await finishBattle(cookie, ticket.id, recording);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ won: true, ...reward });
    expect(reward.experience).toBeGreaterThanOrEqual(33);
    expect(first.body.player).toMatchObject({ rank: 1, experience: reward.experience, shards: 12, won: [[1, 0]], dragons: starterIds.map((id) => ({ id, rank: 1, experience: reward.experience })) });
    const second = await finishBattle(cookie, ticket.id, recording);
    expect(second.body).toEqual(first.body);
    expect((await me(cookie)).body.shards).toBe(12);
  });

  it('opens the neighbors of a won map, and never the same map twice', async () => {
    const { cookie } = await join('Hana');
    const next: Hex = { q: 2, r: 0 };
    for (const hex of [next, { q: 0, r: 0 }, { q: 40, r: -3 }]) {
      const { status, body } = await startBattle(cookie, hex);
      expect([status, body.error]).toEqual([409, 'unreachable']);
    }
    const { body: ticket } = await startBattle(cookie);
    await finishBattle(cookie, ticket.id, winningRecording(ticket));
    expect((await startBattle(cookie)).body.error).toBe('unreachable');
    expect((await startBattle(cookie, next)).status).toBe(201);
  });

  it('pays a map once even when two battles were started on it', async () => {
    const { cookie } = await join('Hana');
    const { body: first } = await startBattle(cookie);
    const { body: second } = await startBattle(cookie);
    await finishBattle(cookie, first.id, winningRecording(first));
    const { body } = await finishBattle(cookie, second.id, winningRecording(second));
    expect(body).toMatchObject({ won: true, experience: 0, shards: 0 });
    expect(body.player).toMatchObject({ shards: 12, won: [[1, 0]] });
  });

  it('refuses a place that is not one', async () => {
    const { cookie } = await join('Hana');
    for (const hex of [null, 'home', { q: 1 }, { q: 0.5, r: 0 }, { q: '1', r: 0 }]) expect((await startBattle(cookie, hex)).status).toBe(422);
  });

  it('ranks up after enough victories and lends the new ranks to the next battle', async () => {
    const { cookie } = await join('Hana');
    for (const hex of [{ q: 1, r: 0 }, { q: 0, r: 1 }, { q: -1, r: 1 }, { q: -1, r: 0 }]) {
      const { body: ticket } = await startBattle(cookie, hex);
      expect((await finishBattle(cookie, ticket.id, winningRecording(ticket))).body.won).toBe(true);
    }
    const { body } = await me(cookie);
    expect(body).toMatchObject({ rank: 2, shards: 48 });
    expect((await startBattle(cookie, { q: 0, r: -1 })).body.ranks).toEqual({ okibi: 2, shizuku: 2, hibana: 2 });
  });

  it('pays the den of a boss beaten by freeing the dragons from its nets', async () => {
    const { cookie } = await join('Hana');
    const den = Array.from({ length: 700 }, (_, index) => describeCard(spiral(index))).find((card) => card.den)!;
    const win = async (hex: Hex): Promise<Outcome> => {
      const { body: ticket } = await startBattle(cookie, hex);
      return (await finishBattle(cookie, ticket.id, winningRecording(ticket))).body;
    };
    const way: Hex[] = [SANCTUARY];
    while (hexDistance(way.at(-1)!, den.hex) > 1) way.push(neighbors(way.at(-1)!).sort((a, b) => hexDistance(a, den.hex) - hexDistance(b, den.hex))[0]!);
    const known = new Set(way.map(({ q, r }) => `${q},${r}`));
    const around = Array.from({ length: 40 }, (_, index) => spiral(index)).filter(({ q, r }) => !known.has(`${q},${r}`));
    for (const hex of way.slice(1, 3)) await win(hex);
    for (const hex of around) if ((await win(hex)).player.rank >= 5) break;
    for (const hex of way.slice(3)) expect((await win(hex)).won).toBe(true);
    const before = (await me(cookie)).body.shards;
    const { body: ticket } = await startBattle(cookie, den.hex);
    const recording = winningRecording(ticket);
    expect(recording.some(({ command }) => command.type === 'free')).toBe(true);
    const { body } = await finishBattle(cookie, ticket.id, recording);
    expect(body).toMatchObject({ won: true, shards: 60 });
    expect(body.player.shards).toBe(before + 60);
  }, 120_000);

  it('gives nothing for a lost or abandoned battle', async () => {
    const { cookie } = await join('Hana');
    const { body: ticket } = await startBattle(cookie);
    const { status, body } = await finishBattle(cookie, ticket.id, []);
    expect(status).toBe(200);
    expect(body).toMatchObject({ won: false, experience: 0, shards: 0 });
    expect((await finishBattle(cookie, ticket.id, winningRecording(ticket))).body.won).toBe(false);
  });

  it('refuses a victory recorded for another battle', async () => {
    const { cookie } = await join('Hana');
    const { body: first } = await startBattle(cookie);
    const { body: other } = await startBattle(cookie);
    const { body } = await finishBattle(cookie, first.id, [{ tick: 0, command: { type: 'place', dragon: 'okibi', hex: { q: 0, r: 0 } } }]);
    expect(body.won).toBe(false);
    expect(first.id).not.toBe(other.id);
    expect(first.seed).not.toBe(other.seed);
  });

  it('keeps battles private to their player', async () => {
    const { cookie: hana } = await join('Hana');
    const { cookie: thief } = await join('Voleur');
    const { body: ticket } = await startBattle(hana);
    const { status, body } = await finishBattle(thief, ticket.id, winningRecording(ticket));
    expect([status, body.error]).toEqual([404, 'battle']);
    expect((await me(thief)).body.shards).toBe(0);
  });

  it('refuses a malformed recording without closing the battle', async () => {
    const { cookie } = await join('Hana');
    const { body: ticket } = await startBattle(cookie);
    const { status, body } = await finishBattle(cookie, ticket.id, [{ tick: -5 }]);
    expect([status, body.error]).toEqual([422, 'request']);
    expect((await finishBattle(cookie, ticket.id, winningRecording(ticket))).body.won).toBe(true);
  });

  it('asks an outdated game to reload', async () => {
    const { cookie } = await join('Hana');
    const { status, body } = await startBattle(cookie, FIRST, 'DEADBEEF');
    expect([status, body.error]).toEqual([409, 'outdated']);
    const { body: ticket } = await startBattle(cookie);
    expect((await finishBattle(cookie, ticket.id, [], 'DEADBEEF')).status).toBe(409);
  });
});

describe('friends', () => {
  it('shows where the others stand, and nothing else about them', async () => {
    const [hana, sora] = [await join('Hana'), await join('Sora')];
    expect((await friends(hana.cookie)).body).toEqual([{ name: 'Sora', rank: 1, hex: null }]);
    const { body: ticket } = await startBattle(sora.cookie);
    await finishBattle(sora.cookie, ticket.id, winningRecording(ticket));
    expect((await friends(hana.cookie)).body).toEqual([{ name: 'Sora', rank: 1, hex: FIRST }]);
    expect((await friends(sora.cookie)).body).toEqual([{ name: 'Hana', rank: 1, hex: null }]);
  });

  it('follows the last map each of them won', async () => {
    const [hana, sora] = [await join('Hana'), await join('Sora')];
    for (const hex of [FIRST, { q: 0, r: 1 }]) {
      const { body: ticket } = await startBattle(sora.cookie, hex);
      await finishBattle(sora.cookie, ticket.id, winningRecording(ticket));
    }
    expect((await friends(hana.cookie)).body[0]!.hex).toEqual({ q: 0, r: 1 });
  });

  it('forgets a player who left', async () => {
    const [hana, sora] = [await join('Hana'), await join('Sora')];
    await call('/api/me', { method: 'DELETE', cookie: sora.cookie });
    expect((await friends(hana.cookie)).body).toEqual([]);
  });
});

describe('requests', () => {
  it('refuses calls coming from another site', async () => {
    const { cookie } = await join('Hana');
    const strangers: Record<string, string>[] = [{ 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'same-site' }, { origin: 'https://evil.example' }];
    for (const headers of strangers) {
      const { status, body } = await call('/api/battles', { cookie, headers, body: { rules: RULES } });
      expect([status, body.error]).toEqual([403, 'origin']);
    }
  });

  it('refuses a body that is not JSON, or far too long', async () => {
    expect((await call('/api/join', { body: '{oops' })).status).toBe(400);
    expect((await call('/api/join', { body: 'null' })).status).toBe(400);
    expect((await call('/api/join', { headers: { 'content-type': 'text/plain' } })).status).toBe(415);
    expect((await call('/api/join', { body: { name: 'x'.repeat(300_000) } })).status).toBe(413);
  });

  it('answers unknown addresses without details', async () => {
    const { status, body } = await call('/api/admin', { method: 'GET' });
    expect([status, body]).toEqual([404, { error: 'unknown' }]);
  });
});
