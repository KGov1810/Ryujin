import { describeCard, effortOf, eventIds, hexDistance, hexKey, levelOf, neighbors, replay, rewardOf, SANCTUARY, spiral, starterIds } from '@ryujin/sim';
import type { DailyEvent, EventId, Hex } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import type { Player, Welcome } from '../src/protocol.ts';
import { call, finishBattle, FIRST, INVITE, join, me, query, startBattle, startServer, win, winningRecording } from './harness.ts';

const SECOND: Hex = { q: 0, r: 1 };
const THIRD: Hex = { q: -1, r: 1 };
const LONGEST_DAY = 25 * 60 * 60 * 1000;
const REQUEST = [422, { error: 'request' }];
const REFUSED = [409, { error: 'event' }];

const passMidnight = () => query('UPDATE players SET events_day = events_day - 1');
const discover = (cells: readonly Hex[]) => query(`INSERT INTO victories (player, q, r, won_at) SELECT players.id, value ->> 'q', value ->> 'r', 1 FROM players, json_each(?)`, JSON.stringify(cells));
const disc = (radius: number): Hex[] => Array.from({ length: 3 * radius * (radius + 1) }, (_, i) => spiral(i));

async function plan(...events: [Hex, EventId][]): Promise<void> {
  await query('DELETE FROM events');
  for (const [{ q, r }, event] of events) await query('INSERT INTO events (player, q, r, event) SELECT id, ?, ?, ? FROM players', q, r, event);
}

async function strengthenAll(): Promise<void> {
  await query('UPDATE players SET rank = 30');
  await query('UPDATE dragons SET rank = 30');
}

startServer();

describe('the events of the day', () => {
  it('wait for a new player on two of the first places', async () => {
    const { body } = await call<Welcome>('/api/join', { body: { name: 'Hana', invite: INVITE } });
    const { events } = body.player;
    expect(events).toHaveLength(2);
    expect(new Set(events.map(({ hex }) => hexKey(hex))).size).toBe(2);
    expect(new Set(events.map(({ event }) => event)).size).toBe(2);
    for (const { hex, event } of events) {
      expect(hexDistance(hex, SANCTUARY)).toBe(1);
      expect(['rain', 'spirits', 'training']).toContain(event);
    }
  });

  it('stay the same until midnight, and say when it comes', async () => {
    const { cookie, body } = await call<Welcome>('/api/join', { body: { name: 'Hana', invite: INVITE } });
    for (let i = 0; i < 5; i++) expect((await me(cookie)).body.events).toEqual(body.player.events);
    const { eventsEndIn } = (await call<Player>('/api/me', { method: 'GET', cookie, isTimed: true })).body;
    expect(eventsEndIn).toBeGreaterThan(0);
    expect(eventsEndIn).toBeLessThanOrEqual(LONGEST_DAY);
  });

  it('are replaced by new ones at midnight, and forgotten', async () => {
    const { cookie } = await join('Hana');
    await plan([FIRST, 'wanderer'], [SECOND, 'wanderer']);
    expect((await me(cookie)).body.events).toEqual([{ hex: FIRST, event: 'wanderer' }, { hex: SECOND, event: 'wanderer' }]);
    await passMidnight();
    const { events } = (await me(cookie)).body;
    expect(events).toHaveLength(2);
    expect(events.map(({ event }) => event)).not.toContain('wanderer');
    expect(await query('SELECT q, r, event FROM events ORDER BY rowid')).toEqual(events.map(({ hex, event }) => ({ ...hex, event })));
  });

  it('are found on the places next to the won ones, never on a den', async () => {
    const { cookie } = await join('Hana');
    const den = disc(9).map((hex) => describeCard(hex)).find((card) => card.den)!;
    const around = neighbors(den.hex);
    await strengthenAll();
    await discover(disc(20).filter((hex) => hexKey(hex) !== hexKey(den.hex) && hexKey(hex) !== hexKey(around[0]!)));
    const seen = new Set<string>();
    for (let day = 0; day < 40; day++) {
      await passMidnight();
      const { events } = (await me(cookie)).body;
      expect(events).toHaveLength(2);
      for (const { hex, event } of events) {
        expect(hexKey(hex)).not.toBe(hexKey(den.hex));
        expect(hexDistance(hex, SANCTUARY) === 21 || hexKey(hex) === hexKey(around[0]!)).toBe(true);
        seen.add(event);
      }
    }
    expect([...seen].sort()).toEqual([...eventIds].sort());
  }, 60_000);

  it('count the dragons the player can really bring, and leave a day without any place as it is', async () => {
    const { cookie } = await join('Hana');
    await strengthenAll();
    await discover(disc(27));
    expect([effortOf(28, 30, 3), effortOf(28, 30, 6)]).toEqual(['brutal', 'easy']);
    await passMidnight();
    expect((await me(cookie)).body.events).toEqual([]);
    for (const dragon of ['sango', 'inazuma', 'kurogane']) await query('INSERT INTO dragons (player, dragon, rank) SELECT id, ?, 30 FROM players', dragon);
    expect((await me(cookie)).body.events).toEqual([]);
    await passMidnight();
    expect((await me(cookie)).body.events).toHaveLength(2);
  });

  it('are not the same for everyone, and leave with their player', async () => {
    const [hana, sora] = [await join('Hana'), await join('Sora')];
    await plan([FIRST, 'rain']);
    await query("UPDATE events SET event = 'training' WHERE player = (SELECT id FROM players WHERE name = 'Sora')");
    expect((await me(hana.cookie)).body.events).toEqual([{ hex: FIRST, event: 'rain' }]);
    expect((await startBattle(hana.cookie, FIRST, { event: 'training' })).body).toEqual({ error: 'event' });
    await call('/api/me', { method: 'DELETE', cookie: hana.cookie });
    expect(await query('SELECT event FROM events')).toEqual([{ event: 'training' }]);
    expect((await me(sora.cookie)).body.events).toEqual([{ hex: FIRST, event: 'training' }]);
  });
});

describe('starting a battle on an event', () => {
  it('gives a ticket with the event of the card, or none', async () => {
    const { cookie } = await join('Hana');
    await plan([FIRST, 'rain']);
    const { status, body } = await startBattle(cookie, FIRST, { event: 'rain' });
    expect([status, body.event]).toEqual([201, 'rain']);
    for (const event of [undefined, null]) {
      const plain = await startBattle(cookie, SECOND, { event });
      expect([plain.status, plain.body.event]).toEqual([201, null]);
    }
  });

  it('refuses an event that is not the one of the card today', async () => {
    const { cookie } = await join('Hana');
    await plan([FIRST, 'rain'], [SECOND, 'spirits']);
    for (const [hex, event] of [[FIRST, null], [FIRST, undefined], [FIRST, 'spirits'], [THIRD, 'rain']] as const) {
      const { status, body } = await startBattle(cookie, hex, { event });
      expect([status, body], `${hexKey(hex)} ${event}`).toEqual(REFUSED);
    }
    expect(await query('SELECT id FROM expeditions')).toEqual([]);
  });

  it('refuses an event that does not exist', async () => {
    const { cookie } = await join('Hana');
    for (const event of ['boss', '', 0, false, ['rain'], {}]) {
      const { status, body } = await startBattle(cookie, FIRST, { event });
      expect([status, body], JSON.stringify(event)).toEqual(REQUEST);
    }
  });

  it('refuses the event of yesterday and prepares the ones of today', async () => {
    const { cookie } = await join('Hana');
    await plan([FIRST, 'wanderer']);
    await passMidnight();
    const { status, body } = await startBattle(cookie, FIRST, { event: 'wanderer' });
    expect([status, body]).toEqual(REFUSED);
    const { events } = (await me(cookie)).body;
    expect(events).toHaveLength(2);
    const [{ hex, event }] = events as [DailyEvent];
    expect((await startBattle(cookie, hex, { event })).status).toBe(201);
  });
});

describe('winning on an event', () => {
  it.each([
    ['rain', { shards: 2, experience: 1 }],
    ['training', { shards: 1, experience: 2 }],
    ['spirits', { shards: 1, experience: 1 }],
  ] as const)('pays the victory of %s and takes the event away', async (event, times) => {
    const { cookie } = await join('Hana');
    await query('UPDATE players SET rank = 9');
    await query('UPDATE dragons SET rank = 9');
    await plan([FIRST, event], [THIRD, 'wanderer']);
    const { body: ticket } = await startBattle(cookie, FIRST, { event });
    const recording = winningRecording(ticket);
    const plain = describeCard(FIRST);
    const { shards, experience } = rewardOf(plain, replay(levelOf(plain), ticket.seed, ticket.ranks, recording));
    const { body } = await finishBattle(cookie, ticket.id, recording);
    expect(body).toMatchObject({ won: true, event, shards: times.shards * shards, experience: times.experience * experience });
    expect(body.player).toMatchObject({ shards: body.shards, experience: body.experience, events: [{ hex: THIRD, event: 'wanderer' }] });
    expect(body.player.dragons.map((dragon) => dragon.experience)).toEqual(starterIds.map(() => body.experience));
    expect((await finishBattle(cookie, ticket.id, recording)).body).toEqual(body);
    expect((await me(cookie)).body.events).toEqual([{ hex: THIRD, event: 'wanderer' }]);
  });

  it('pays the wandering boss without doubling the experience', async () => {
    const { cookie } = await join('Hana');
    await strengthenAll();
    await plan([FIRST, 'wanderer']);
    const outcome = await win(cookie, FIRST, starterIds, 'wanderer');
    expect(outcome).toMatchObject({ won: true, event: 'wanderer', shards: 60 });
    expect([33, 41]).toContain(outcome.experience);
  });

  it('counts after midnight when the battle was started before', async () => {
    const { cookie } = await join('Hana');
    await strengthenAll();
    await plan([FIRST, 'wanderer']);
    const { body: ticket } = await startBattle(cookie, FIRST, { event: 'wanderer' });
    await passMidnight();
    expect((await me(cookie)).body.events.map(({ event }) => event)).not.toContain('wanderer');
    const { body } = await finishBattle(cookie, ticket.id, winningRecording(ticket));
    expect(body).toMatchObject({ won: true, event: 'wanderer', shards: 60 });
    expect(body.player.events.some(({ hex }) => hexKey(hex) === hexKey(FIRST))).toBe(false);
  });

  it('gives nothing for a defeat nor for a card already won', async () => {
    const { cookie } = await join('Hana');
    await plan([FIRST, 'rain']);
    const { body: lost } = await startBattle(cookie, FIRST, { event: 'rain' });
    expect((await finishBattle(cookie, lost.id, [])).body).toMatchObject({ won: false, event: null, shards: 0, player: { events: [{ hex: FIRST, event: 'rain' }] } });
    const [first, second] = [(await startBattle(cookie, FIRST, { event: 'rain' })).body, (await startBattle(cookie, FIRST, { event: 'rain' })).body];
    expect((await finishBattle(cookie, first.id, winningRecording(first))).body).toMatchObject({ won: true, event: 'rain', shards: 24 });
    expect((await finishBattle(cookie, second.id, winningRecording(second))).body).toMatchObject({ won: true, event: null, shards: 0, player: { shards: 24, events: [] } });
  });
});
