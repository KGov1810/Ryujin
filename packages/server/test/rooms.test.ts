import { canCall, dragonIds, starterIds } from '@ryujin/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { addressOfServer, call, errors, join, LIVE_RULES, OLD_RULES, query, queryRoom, restartRoom, signUp, startServer } from './harness.ts';
import type { RoomNews } from '../src/protocol.ts';
import { climb, closeRooms, everyoneSees, fight, gather, NAMES, openRoom, rooms, sitAt } from './table.ts';
import type { Phone } from './table.ts';

startServer();
afterEach(closeRooms);

async function learnEverything(): Promise<void> {
  await query('INSERT OR IGNORE INTO dragons (player, dragon) SELECT players.id, value FROM players, json_each(?)', JSON.stringify(dragonIds));
  await query('UPDATE players SET rank = 60');
}

describe('opening a room', () => {
  it('gives a code of four letters and lists the room for everyone', async () => {
    const [{ cookie }, { cookie: other }] = [await join('Aki'), await join('Ren')];
    const { status, body } = await openRoom(cookie);
    expect(status).toBe(201);
    expect(body.code).toMatch(/^[A-Z]{4}$/);
    const phone = await sitAt(body.code, cookie);
    await phone.until(() => phone.room);
    expect((await rooms(other)).body).toEqual([{ code: body.code, floor: 1, mates: [{ name: 'Aki', isHere: true }], isFighting: false }]);
  });

  it('refuses a stranger, an old version, a newcomer in the lessons and a floor that is not open', async () => {
    const { cookie } = await join('Aki');
    expect((await openRoom('')).body.error).toBe('signed-out');
    expect((await rooms('')).body).toMatchObject({ error: 'signed-out' });
    expect((await openRoom(cookie, 1, OLD_RULES)).body.error).toBe('outdated');
    for (const floor of [2, 20]) expect((await openRoom(cookie, floor)).body.error).toBe('unreachable');
    for (const floor of [0, 21, 1.5, '1', null]) expect((await openRoom(cookie, floor)).body.error).toBe('request');
    expect((await openRoom((await signUp('Ren')).cookie)).status).toBe(422);
  });
});

describe('opening a second room', () => {
  it('gives back the one that the player already holds, until it is closed or in battle', async () => {
    const { phones, code, cookies } = await gather(2);
    expect((await openRoom(cookies[0]!)).body.code).toBe(code);
    expect((await openRoom(cookies[1]!)).body.code).not.toBe(code);
    await fight(phones);
    await expect.poll(async () => (await rooms(cookies[0]!)).body.find((room) => room.code === code)?.isFighting).toBe(true);
    expect((await openRoom(cookies[0]!)).body.code).not.toBe(code);
  });
});

describe('entering a room', () => {
  it('refuses a wrong code, a stranger and an old version', async () => {
    const { cookie } = await join('Aki');
    const { code } = (await openRoom(cookie)).body;
    expect(await (await sitAt('ZZZZ', cookie)).refusal()).toBe('room');
    expect(await (await sitAt(code, '')).refusal()).toBe('signed-out');
    const late = await sitAt(code, cookie, OLD_RULES);
    expect(await late.refusal()).toBe('outdated');
    expect(await late.until(() => late.closed)).toMatchObject({ code: 4000 });
  });

  it('refuses a page of another site, and a call that is not live', async () => {
    const { cookie } = await join('Aki');
    const { code } = (await openRoom(cookie)).body;
    const path = `/api/rooms/${code}?rules=${LIVE_RULES}`;
    expect((await call(path, { method: 'GET', cookie })).status).toBe(426);
    expect((await call(path, { method: 'GET', cookie, headers: { origin: 'https://elsewhere.example' } })).body.error).toBe('origin');
    expect((await call(path, { method: 'GET', cookie, headers: { 'x-ryujin-guest': '%7B%22id%22%3A%22me%22%7D' } })).status).toBe(426);
    expect((await addressOfServer()).protocol).toBe('http:');
  });

  it('has four places', async () => {
    const { code, phones } = await gather(4);
    expect(phones[3]!.room).toMatchObject({ you: 3, isFighting: false });
    expect(phones[0]!.room?.mates.map(({ name }) => name)).toEqual(NAMES.slice(0, 4));
    expect(await (await sitAt(code, (await join('Kai')).cookie)).refusal()).toBe('crowded');
  });

  it('keeps only the last screen of a player', async () => {
    const { code, phones, cookies } = await gather(2);
    const second = await sitAt(code, cookies[1]!);
    expect(await phones[1]!.until(() => phones[1]!.closed)).toEqual({ code: 4001, reason: 'elsewhere' });
    await second.until(() => second.room?.mates[1]?.isHere && second.room.mates.length === 2);
  });
});

describe('a room that only the list remembers', () => {
  it('leaves the list as soon as someone tries its door', async () => {
    const { cookie } = await join('Aki');
    const { body: listing } = await openRoom(cookie);
    const phone = await sitAt(listing.code, cookie);
    await phone.until(() => phone.room);
    phone.tell({ type: 'leave' });
    await expect.poll(async () => (await rooms(cookie)).body).toEqual([]);
    await query("INSERT INTO rooms SELECT ?, id, ?, ? FROM players", listing.code, JSON.stringify(listing), Date.now());
    expect((await openRoom(cookie)).body.code).toBe(listing.code);
    expect(await (await sitAt(listing.code, cookie)).refusal()).toBe('room');
    expect((await rooms(cookie)).body).toEqual([]);
    expect((await openRoom(cookie)).body.code).not.toBe(listing.code);
  });
});

describe('a room that sleeps while its players wait', () => {
  it('keeps them when the game has not changed', async () => {
    const { phones, code } = await gather(2);
    await restartRoom(code, 'hibernate');
    phones[1]!.ready();
    await phones[0]!.until(() => phones[0]!.room?.mates[1]?.isReady);
    expect(phones.map(({ closed }) => closed)).toEqual([null, null]);
  });

  it.each([
    ['another version', `json_set(value, '$.rules', '${OLD_RULES}')`],
    ['no version', "json_remove(value, '$.rules')"],
  ])('sends them away when it was opened with %s, then lets them come back', async (_, lobby) => {
    const { phones, code, cookies } = await gather(2);
    await queryRoom(code, `UPDATE kept SET value = ${lobby} WHERE key = 'lobby'`);
    await restartRoom(code, 'hibernate');
    phones[1]!.ready();
    expect(await Promise.all(phones.map((phone) => phone.refusal()))).toEqual(['outdated', 'outdated']);
    await everyoneSees(phones, ({ closed }) => closed?.code === 4000);
    const back = [await sitAt(code, cookies[0]!), await sitAt(code, cookies[1]!)];
    await everyoneSees(back, ({ room }) => room?.mates.length === 2 && room.mates.every(({ isHere }) => isHere));
    await fight(back);
  });
});

describe('getting ready', () => {
  it('shares twenty dragons, and asks again whoever has too many when a third player comes', async () => {
    const { phones, code } = await gather(2, learnEverything);
    const [host, guest] = phones as [Phone, Phone];
    host.ready(dragonIds.slice(0, 6));
    guest.ready(dragonIds.slice(0, 9));
    await host.until(() => host.room?.mates.every(({ isReady }) => isReady));
    const { cookie } = await join('Yuna');
    await learnEverything();
    const third = await sitAt(code, cookie);
    await third.until(() => third.room);
    expect(third.room!.mates.map(({ isReady }) => isReady)).toEqual([true, false, false]);
    third.ready(dragonIds.slice(0, 7));
    expect(await third.refusal()).toBe('team');
    third.ready(dragonIds.slice(4, 10));
    guest.ready(dragonIds.slice(0, 6));
    await host.until(() => host.room?.mates.every(({ isReady }) => isReady));
  });

  it('refuses dragons that the player does not have', async () => {
    const { phones } = await gather(2);
    for (const team of [['kurayami'], ['okibi', 'okibi'], ['nobody'], 'okibi']) phones[1]!.tell({ type: 'team', team, isReady: true });
    await phones[1]!.until(() => phones[1]!.heard.filter(({ type }) => type === 'refused').length === 4);
    expect(phones[1]!.room?.mates[1]).toMatchObject({ team: [], isReady: false });
  });

  it('does not trouble the others with orders that mean nothing, nor with a flood', async () => {
    const { phones } = await gather(2);
    const [host, guest] = phones as [Phone, Phone];
    const told = () => host.heard.filter(({ type }) => type === 'room').length;
    const before = told();
    for (let i = 0; i < 100; i++) guest.tell({ type: 'nothing' });
    guest.ready();
    await host.until(() => host.room?.mates[1]?.isReady);
    expect(told()).toBe(before + 1);
    for (let i = 0; i < 300; i++) guest.tell({ type: 'slow' });
    await expect.poll(told).toBeGreaterThan(before + 20);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(told()).toBeLessThan(before + 60);
  });

  it('starts only for the host, once everyone is ready', async () => {
    const { phones } = await gather(2);
    const [host, guest] = phones as [Phone, Phone];
    host.tell({ type: 'start', team: starterIds });
    expect(await host.refusal()).toBe('team');
    guest.ready();
    await guest.until(() => guest.room?.mates[1]?.isReady);
    guest.tell({ type: 'start', team: starterIds });
    expect(await guest.refusal()).toBe('team');
    host.tell({ type: 'start', team: ['kurayami'] });
    await host.until(() => host.heard.filter(({ type }) => type === 'refused').length === 2);
    expect(host.battle).toBeNull();
    host.tell({ type: 'start', team: starterIds });
    await everyoneSees(phones, ({ battle }) => battle);
    expect(phones.map(({ live }) => live?.seat)).toEqual([0, 1]);
    expect(host.live?.crew).toEqual(guest.live?.crew);
  });

  it('gives the room to the next player when the host leaves, and closes it when it is empty', async () => {
    const { phones, cookies } = await gather(2);
    const [host, guest] = phones as [Phone, Phone];
    host.tell({ type: 'leave' });
    await guest.until(() => guest.room?.mates.length === 1);
    expect(guest.room).toMatchObject({ you: 0, mates: [{ name: 'Ren' }] });
    expect((await rooms(cookies[0]!)).body).toMatchObject([{ mates: [{ name: 'Ren', isHere: true }] }]);
    guest.tell({ type: 'leave' });
    await guest.until(() => guest.closed);
    await expect.poll(async () => (await rooms(cookies[0]!)).body).toEqual([]);
  });
});

describe('choosing the floor', () => {
  it('goes up to the one that follows the best floor of the host', async () => {
    const { phones, cookies, code } = await gather(2);
    const [host, guest] = phones as [Phone, Phone];
    host.tell({ type: 'floor', floor: 2 });
    expect(await host.refusal()).toBe('unreachable');
    await climb(cookies[1]!, [3, 5]);
    guest.tell({ type: 'floor', floor: 1 });
    host.tell({ type: 'leave' });
    await guest.until(() => guest.room?.you === 0);
    guest.hangUp();
    const back = await sitAt(code, cookies[1]!);
    await back.until(() => back.room?.mates[0]?.best === 5);
    back.tell({ type: 'floor', floor: 6 });
    await back.until(() => back.room?.floor === 6);
    back.tell({ type: 'floor', floor: 7 });
    expect(await back.refusal()).toBe('unreachable');
    expect((await openRoom(cookies[1]!, 6)).body.code).toBe(code);
  });
});

describe('a room that changes hands', () => {
  it('comes down to a floor that its new host may open', async () => {
    const { phones, cookies, code } = await gather(2);
    await climb(cookies[0]!, [1, 2, 3]);
    phones[0]!.hangUp();
    const host = await sitAt(code, cookies[0]!);
    await host.until(() => host.room?.mates[0]?.best === 3);
    host.tell({ type: 'floor', floor: 4 });
    await phones[1]!.until(() => phones[1]!.room?.floor === 4);
    host.tell({ type: 'leave' });
    await phones[1]!.until(() => phones[1]!.room?.you === 0);
    expect(phones[1]!.room!.floor).toBe(1);
  });
});

describe('fighting together', () => {
  it('goes twice as fast once everyone accepts, and slows down as soon as one asks', async () => {
    const { phones } = await gather(2);
    const [host, guest] = phones as [Phone, Phone];
    await fight(phones);
    host.tell({ type: 'ask', kind: 'pace' });
    expect(await guest.until(() => guest.last('wish'))).toMatchObject({ kind: 'pace', seat: 0, yes: [0] });
    guest.tell({ type: 'answer', kind: 'pace', isYes: false });
    expect(await host.until(() => host.last('wished'))).toMatchObject({ kind: 'pace', seat: 1, ending: 'refused' });
    expect(host.last('beat')?.speed ?? 1).toBe(1);
    guest.tell({ type: 'ask', kind: 'pace' });
    await host.until(() => host.last('wish')?.seat === 1);
    host.tell({ type: 'answer', kind: 'pace', isYes: true });
    await everyoneSees(phones, (phone) => phone.last('beat')?.speed === 2);
    expect(guest.last('wished')).toMatchObject({ kind: 'pace', ending: 'granted' });
    host.tell({ type: 'slow' });
    await everyoneSees(phones, (phone) => phone.last('beat')?.speed === 1);
  });

  it('calls the next wave only when everyone who is there accepts', async () => {
    const { phones } = await gather(3);
    const [host, guest, third] = phones as [Phone, Phone, Phone];
    await fight(phones);
    host.act({ type: 'call' });
    await host.until(() => host.battle!.wave >= 1 && canCall(host.battle!));
    host.tell({ type: 'ask', kind: 'wave' });
    await guest.until(() => guest.last('wish')?.kind === 'wave');
    guest.tell({ type: 'answer', kind: 'pace', isYes: false });
    guest.tell({ type: 'answer', kind: 'wave', isYes: false });
    await everyoneSees(phones, (phone) => phone.last('wished')?.ending === 'refused');
    expect(host.heard.filter(({ type }) => type === 'wished')).toEqual([{ type: 'wished', kind: 'wave', seat: 1, ending: 'refused' }]);
    expect(host.battle!.stats.calls).toBe(0);
    await host.until(() => canCall(host.battle!));
    host.tell({ type: 'ask', kind: 'wave' });
    await guest.until(() => guest.heard.filter(({ type }) => type === 'wish').length > 1);
    guest.tell({ type: 'ask', kind: 'wave' });
    expect(guest.battle!.stats.calls).toBe(0);
    third.hangUp();
    await everyoneSees([host, guest], ({ battle }) => battle!.stats.calls === 1);
    expect(host.heard.filter(({ type }) => type === 'beat').flatMap((beat) => (beat as Extract<RoomNews, { type: 'beat' }>).orders).map(({ command, seat }) => [command.type, seat])).toEqual([['call', 0]]);
  });

  it('asks again a phone whose battle was put right, and forgets the wish when everyone leaves', async () => {
    const { phones, code, cookies } = await gather(2);
    const [host, guest] = phones as [Phone, Phone];
    await fight(phones);
    host.tell({ type: 'ask', kind: 'pace' });
    await guest.until(() => guest.last('wish'));
    const tick = await guest.until(() => guest.battle!.tick >= 100 && 100);
    guest.tell({ type: 'mark', tick, fingerprint: -1 });
    await guest.until(() => guest.heard.filter(({ type }) => type === 'wish').length > 1);
    expect(guest.heard.filter(({ type }) => type === 'battle' || type === 'wish').map(({ type }) => type)).toEqual(['battle', 'wish', 'battle', 'wish']);
    host.hangUp();
    guest.hangUp();
    await expect.poll(async () => (await rooms(cookies[0]!)).body[0]?.mates.some(({ isHere }) => isHere)).toBe(false);
    const back = await sitAt(code, cookies[0]!);
    await back.until(() => back.last('beat'));
    expect(back.last('wish')).toBeUndefined();
    expect(back.last('beat')!.speed).toBe(1);
  });

  it('waits when everyone is away, and goes on when someone is back', async () => {
    const { phones, code, cookies } = await gather(2);
    await fight(phones);
    for (const phone of phones) phone.hangUp();
    await new Promise((resolve) => setTimeout(resolve, 500));
    const first = await sitAt(code, cookies[0]!);
    const { until } = await first.until(() => first.live);
    first.hangUp();
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const second = await sitAt(code, cookies[0]!);
    expect((await second.until(() => second.live)).until - until).toBeLessThan(400);
  });

  it('writes a problem of the battle in the logs, and goes on', async () => {
    const { phones, code } = await gather(2);
    await fight(phones);
    await queryRoom(code, 'DROP TABLE orders');
    phones[0]!.defend();
    await expect.poll(errors).toContainEqual(expect.stringContaining('no such table: orders'));
    const { tick } = phones[1]!.battle!;
    await phones[1]!.until(() => phones[1]!.battle!.tick > tick + 40);
  });

  it('sends the battle again to a phone that sees another one', async () => {
    const { phones } = await gather(2);
    await fight(phones);
    const [, guest] = phones as [Phone, Phone];
    await guest.until(() => guest.battle!.tick >= 200);
    const before = guest.heard.filter(({ type }) => type === 'battle').length;
    guest.tell({ type: 'mark', tick: 100, fingerprint: 1 });
    await guest.until(() => guest.heard.filter(({ type }) => type === 'battle').length > before);
  });
});

describe('a room whose clock moves faster', () => {
  const room = new URL('../src/room.ts', import.meta.url).href;

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.doUnmock('cloudflare:workers');
  });

  it('gives a guest who was ready for a while the time to enter the battle, then misses him', async () => {
    vi.doMock('cloudflare:workers', () => ({ DurableObject: function (this: object, ctx: object, env: object) { Object.assign(this, { ctx, env }); } }));
    vi.stubGlobal('WebSocketRequestResponsePair', class {});
    vi.useFakeTimers();
    const lineup = { ranks: Object.fromEntries(starterIds.map((id) => [id, 1])), fusions: {}, souls: {} };
    const lines = ['host', 'guest'].map((id) => ({ id, readyState: WebSocket.OPEN, send: vi.fn(), close: vi.fn() }));
    const mates = lines.map(({ id }) => ({ id, name: id, rank: 1, best: 0, team: starterIds, lineup, isReady: false, awaySince: null }));
    const kept = { value: JSON.stringify({ rules: LIVE_RULES, code: 'ABCD', floor: 1, mates, crew: null, isFast: false }) };
    const { Room } = await import(room);
    const live = new Room(
      {
        storage: { sql: { exec: (_: string, key?: string) => (key === 'lobby' ? [kept] : []) }, setAlarm: async () => {} },
        getWebSockets: (id?: string) => lines.filter((line) => id === undefined || line.id === id),
        getTags: ({ id }: { id: string }) => [id],
        setWebSocketAutoResponse: () => {},
      },
      { REALM: { getByName: () => ({ lineUp: async () => lineup, announce: async () => {} }) } },
    );
    const [host, guest] = lines as [(typeof lines)[0], (typeof lines)[0]];
    await live.webSocketMessage(guest, JSON.stringify({ type: 'team', team: starterIds, isReady: true }));
    await vi.advanceTimersByTimeAsync(60_000);
    await live.webSocketMessage(host, JSON.stringify({ type: 'start', team: starterIds }));
    await vi.advanceTimersByTimeAsync(14_000);
    expect(guest.send).toHaveBeenCalledWith(expect.stringContaining('"type":"battle"'));
    expect(guest.close).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2000);
    expect(guest.close).toHaveBeenCalledWith(1001, 'silent');
  });
});
