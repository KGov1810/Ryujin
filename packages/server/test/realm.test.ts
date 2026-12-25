import { describeCard, hexDistance, levelOf, neighbors, replay, rewardOf, RULES, SANCTUARY, spiral, starterIds } from '@ryujin/sim';
import type { Hex } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import type { Outcome, Player } from '../src/protocol.ts';
import { call, callSlowly, finishBattle, FIRST, friends, INVITE, join, me, OLD_RULES, query, startBattle, startServer, warnings, winningRecording } from './harness.ts';

const LONGEST_BODY = 256_000;

startServer();

describe('joining', () => {
  it('creates a player with three dragons and a protected session', async () => {
    const { status, body, cookie, setCookie } = await join('Kévin');
    expect(status).toBe(201);
    expect(body.player).toEqual({ name: 'Kévin', rank: 1, experience: 0, shards: 0, dragons: starterIds.map((id) => ({ id, rank: 1, experience: 0, fusions: 0, spares: 0 })), team: starterIds, sealed: 1, souls: [], won: [], events: expect.any(Array), eventsEndIn: 0 });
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
    expect(again.body.player).toEqual({ ...lost.body.player, events: [] });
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
    expect(first.body.player).toMatchObject({ rank: 1, experience: reward.experience, shards: 12, won: [[1, 0]], dragons: starterIds.map((id) => ({ id, rank: 1, experience: reward.experience, fusions: 0, spares: 0 })) });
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

  it('writes down a victory that replays as a defeat', async () => {
    const { cookie } = await join('Hana');
    const { body: ticket } = await startBattle(cookie);
    await finishBattle(cookie, ticket.id, []);
    expect(warnings().filter((message) => message.includes(ticket.id))).toEqual([expect.stringMatching(/replays as lost at wave \d+ \([0-9A-F]{8}\)/)]);
  });

  it('still counts a waiting victory after a whole evening on another phone', async () => {
    const { cookie } = await join('Hana');
    const { body: waiting } = await startBattle(cookie);
    for (let i = 0; i < 40; i++) await startBattle(cookie);
    expect((await finishBattle(cookie, waiting.id, winningRecording(waiting))).body.won).toBe(true);
  }, 60_000);

  it('completes the answer about a battle settled by an older game', async () => {
    const { cookie } = await join('Hana');
    const { body: ticket } = await startBattle(cookie);
    await query('UPDATE expeditions SET outcome = ? WHERE id = ?', JSON.stringify({ won: true, experience: 33 }), ticket.id);
    expect((await finishBattle(cookie, ticket.id, [])).body).toMatchObject({ won: true, soul: false, experience: 33, shards: 0, challenge: false, event: null });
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
    const { status, body } = await startBattle(cookie, FIRST, { rules: OLD_RULES });
    expect([status, body.error]).toEqual([409, 'outdated']);
    const { body: ticket } = await startBattle(cookie);
    expect((await finishBattle(cookie, ticket.id, [], OLD_RULES)).status).toBe(409);
  });

  it('asks an old game that sends no team to reload', async () => {
    const { cookie } = await join('Hana');
    const { status, body } = await call('/api/battles', { cookie, body: { rules: OLD_RULES, hex: FIRST } });
    expect([status, body]).toEqual([409, { error: 'outdated' }]);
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
    expect((await call('/api/join', { body: { name: 'x'.repeat(LONGEST_BODY) } })).status).toBe(413);
  });

  it.each(['/api/summons', '/api/fusions'])('refuses a body far too long on %s', async (path) => {
    const { cookie } = await join('Hana');
    const { status, body } = await call(path, { cookie, body: { id: crypto.randomUUID(), count: 1, dragon: 'okibi', padding: 'x'.repeat(LONGEST_BODY) } });
    expect([status, body]).toEqual([413, { error: 'request' }]);
  });

  it('answers unknown addresses without details', async () => {
    const { status, body } = await call('/api/admin', { method: 'GET' });
    expect([status, body]).toEqual([404, { error: 'unknown' }]);
  });
});
