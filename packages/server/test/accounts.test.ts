import { questIds, RULES, starterIds } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import type { Player } from '../src/protocol.ts';
import { call, callSlowly, FIRST, INVITE, join, me, query, startServer } from './harness.ts';

startServer();

describe('joining', () => {
  it('creates a player with three dragons and a protected session', async () => {
    const { status, body, cookie, setCookie } = await join('Kévin');
    expect(status).toBe(201);
    expect(body.player).toEqual({ name: 'Kévin', rank: 1, experience: 0, shards: 0, dragons: starterIds.map((id) => ({ id, rank: 1, experience: 0, fusions: 0, spares: 0 })), team: starterIds, sealed: 1, souls: [], won: [], events: expect.any(Array), quests: expect.any(Object), eventsEndIn: 0 });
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

  it('gives the same place back when the answer was lost on the way', async () => {
    const id = crypto.randomUUID();
    const lost = await join('Kévin', INVITE, id);
    const again = await join('Kévin', INVITE, id);
    expect(again.status).toBe(201);
    expect(again.body.player).toEqual({ ...lost.body.player, events: [], quests: { ...lost.body.player.quests, daily: [], done: questIds } });
    expect((await query('SELECT id FROM players'))).toHaveLength(1);
    expect((await me(again.cookie)).body.name).toBe('Kévin');
    expect((await me(lost.cookie)).status).toBe(200);
    expect((await call('/api/recover', { body: { code: lost.body.recovery } })).status).toBe(403);
    expect((await call('/api/recover', { body: { code: again.body.recovery } })).status).toBe(200);
  });

  it('takes the new name when it is changed before asking again', async () => {
    const id = crypto.randomUUID();
    await join('Kévin', INVITE, id);
    await join('Hana');
    expect((await join('Hana', INVITE, id)).body.error).toBe('taken');
    expect((await join('Kévin 2', INVITE, id)).body.player.name).toBe('Kévin 2');
    expect((await query<{ name: string }>('SELECT name FROM players ORDER BY name')).map(({ name }) => name)).toEqual(['Hana', 'Kévin 2']);
  });

  it('gives a place back even when the ten places are taken', async () => {
    const id = crypto.randomUUID();
    for (let i = 0; i < 9; i++) await join(`Joueur ${i}`);
    expect((await join('Dernier', INVITE, id)).status).toBe(201);
    expect((await join('Dernier', INVITE, id)).status).toBe(201);
    expect((await join('Onzième', INVITE, crypto.randomUUID())).body.error).toBe('full');
  });

  it('never gives a place back after a day, nor without the invitation', async () => {
    const id = crypto.randomUUID();
    await join('Kévin', INVITE, id);
    expect((await join('Kévin', 'dragons-du-soir-2025', id)).status).toBe(403);
    await query('UPDATE players SET created_at = created_at - ?', 25 * 60 * 60 * 1000);
    expect((await join('Kévin', INVITE, id)).body.error).toBe('taken');
  });

  it.each(['\u3164\u3164', 'a\u3164b', '\u115f\u1160', '\uffa0\uffa0'])('refuses the invisible name %j', async (name) => {
    expect((await join(name)).body.error).toBe('name');
  });

  it('counts the tries of a whole home network together', async () => {
    const tryFrom = (address: string) => call('/api/join', { headers: { 'cf-connecting-ip': address }, body: { name: 'Intrus', invite: 'un essai au hasard' } });
    for (let i = 1; i <= 10; i++) expect((await tryFrom(`2a01:e0a::${i}:1:2:3`)).status).toBe(403);
    expect((await tryFrom('2a01:0e0a:0:0:ffff::9')).status).toBe(429);
    expect((await tryFrom('2a01:e0a:0:1::9')).status).toBe(403);
    expect((await tryFrom('192.0.2.7')).status).toBe(403);
  });

  it('forgets the address of a failed try, even when nobody tries again', async () => {
    await join('Intrus', 'un essai au hasard');
    expect(await query('SELECT at FROM failures')).toHaveLength(1);
    await me('');
    expect(await query('SELECT at FROM failures')).toHaveLength(1);
    await query('UPDATE failures SET at = at - ?', 16 * 60 * 1000);
    await me('');
    expect(await query('SELECT at FROM failures')).toEqual([]);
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

  it('closes the other phones when the code is replaced', async () => {
    const { body, cookie } = await join('Sora');
    const thief = await call<Player>('/api/recover', { body: { code: body.recovery } });
    const { cookie: friend } = await join('Hana');
    await call('/api/recovery-code', { cookie });
    expect((await me(thief.cookie)).status).toBe(401);
    expect((await call('/api/recovery-code', { cookie: thief.cookie })).status).toBe(401);
    expect([(await me(cookie)).status, (await me(friend)).status]).toEqual([200, 200]);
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
    ['GET', '/api/summons'],
    ['POST', '/api/summons'],
    ['POST', '/api/fusions'],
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

  it.each(['/api/battles', '/api/battles/abc/finish', '/api/summons', '/api/fusions'])('signs out a player erased while %s is being sent', async (path) => {
    const { cookie } = await join('Adieu');
    const request = { rules: RULES, hex: FIRST, team: starterIds, id: crypto.randomUUID(), count: 1, dragon: 'okibi', recording: [] };
    const answer = await callSlowly(path, cookie, request, () => call('/api/me', { method: 'DELETE', cookie }));
    expect(answer).toEqual({ status: 401, body: { error: 'signed-out' } });
  });
});
