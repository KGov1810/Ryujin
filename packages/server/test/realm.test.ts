import { describeCard, hexDistance, levelOf, neighbors, replay, rewardOf, RULES, SANCTUARY, spiral, starterIds } from '@ryujin/sim';
import type { Hex } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import type { Outcome } from '../src/protocol.ts';
import { call, finishBattle, FIRST, friends, join, me, OLD_RULES, query, startBattle, startServer, warnings, winningRecording } from './harness.ts';

const LONGEST_BODY = 256_000;

startServer();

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
