import { mkdirSync } from 'node:fs';
import { createBattle, dragonIds, experienceFor, forestEdge, playPlan, careful, canPlace, canUnleash, countPowerTargets, RULES, shardsFor, step } from '@ryujin/sim';
import type { Command, Recording } from '@ryujin/sim';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestHarness } from 'wrangler';
import type { Outcome, Player, Ticket, Welcome } from '../src/protocol.ts';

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
const startBattle = (cookie: string, rules: string = RULES) => call<Ticket>('/api/battles', { cookie, body: { rules } });
const finishBattle = (cookie: string, id: string, recording: unknown, rules: string = RULES) => call<Outcome>(`/api/battles/${id}/finish`, { cookie, body: { rules, recording } });

function winningRecording({ seed, ranks }: Ticket): Recording {
  const battle = createBattle(forestEdge, seed, ranks);
  const waiting = careful(forestEdge, seed);
  const recording: Recording = [];
  while (battle.status === 'running') {
    const next = waiting[0];
    let commands: Command[] = [];
    if (next && canPlace(battle, next.dragon, next.hex) === 'ok') commands = [{ type: 'place', ...waiting.shift()! }];
    else if (!next) {
      const ready = dragonIds.find((id) => canUnleash(battle, id) === 'ok' && countPowerTargets(battle, id) >= 5);
      if (ready) commands = [{ type: 'power', dragon: ready }];
    }
    for (const command of commands) recording.push({ tick: battle.tick, command });
    step(battle, commands);
  }
  expect(battle.status).toBe('won');
  return recording;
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
    expect(body.player).toEqual({ name: 'Kévin', rank: 1, experience: 0, shards: 0, dragons: dragonIds.map((id) => ({ id, rank: 1, experience: 0 })) });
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
    expect(ticket.ranks).toEqual({ okibi: 1, shizuku: 1, hibana: 1 });
    const recording = winningRecording(ticket);
    const first = await finishBattle(cookie, ticket.id, recording);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ won: true, experience: experienceFor(1), shards: shardsFor() });
    expect(first.body.player).toMatchObject({ rank: 1, experience: 33, shards: 12, dragons: dragonIds.map((id) => ({ id, rank: 1, experience: 33 })) });
    const second = await finishBattle(cookie, ticket.id, recording);
    expect(second.body).toEqual(first.body);
    expect((await me(cookie)).body.shards).toBe(12);
  });

  it('ranks up after enough victories and lends the new ranks to the next battle', async () => {
    const { cookie } = await join('Hana');
    for (let i = 0; i < 4; i++) {
      const { body: ticket } = await startBattle(cookie);
      expect((await finishBattle(cookie, ticket.id, winningRecording(ticket))).body.won).toBe(true);
    }
    const { body } = await me(cookie);
    expect(body).toMatchObject({ rank: 2, experience: 32, shards: 48 });
    expect((await startBattle(cookie)).body.ranks).toEqual({ okibi: 2, shizuku: 2, hibana: 2 });
  });

  it('gives nothing for a lost or abandoned battle', async () => {
    const { cookie } = await join('Hana');
    const { body: ticket } = await startBattle(cookie);
    expect(playPlan(forestEdge, ticket.seed, [], false).status).toBe('lost');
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
    const { status, body } = await startBattle(cookie, 'DEADBEEF');
    expect([status, body.error]).toEqual([409, 'outdated']);
    const { body: ticket } = await startBattle(cookie);
    expect((await finishBattle(cookie, ticket.id, [], 'DEADBEEF')).status).toBe(409);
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
