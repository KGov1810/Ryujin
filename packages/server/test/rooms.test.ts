import { dragonIds, seatOf, starterIds } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { addressOfServer, call, join, LIVE_RULES, OLD_RULES, query, restartRoom, signUp, startServer, strengthenAll } from './harness.ts';
import { openRoom, Phone, rooms, sitAt } from './table.ts';

startServer();

const NAMES = ['Aki', 'Ren', 'Yuna', 'Sora', 'Kai'];

async function gather(count: number, prepare: () => Promise<void> = strengthenAll): Promise<{ code: string; phones: Phone[]; cookies: string[] }> {
  const cookies: string[] = [];
  for (const name of NAMES.slice(0, count)) cookies.push((await join(name)).cookie);
  await prepare();
  const { code } = (await openRoom(cookies[0]!)).body;
  const phones: Phone[] = [];
  for (const cookie of cookies) {
    const phone = await sitAt(code, cookie);
    await phone.until(() => phone.room);
    phones.push(phone);
  }
  await phones[0]!.until(() => phones[0]!.room?.mates.length === count);
  return { code, phones, cookies };
}

async function fight(phones: Phone[]): Promise<void> {
  const [host, ...others] = phones;
  for (const phone of others) phone.ready();
  await host!.until(() => others.every((_, i) => host!.room?.mates[i + 1]?.isReady));
  host!.tell({ type: 'start', team: starterIds });
  await Promise.all(phones.map((phone) => phone.until(() => phone.battle)));
}

const everyoneSees = (phones: Phone[], find: (phone: Phone) => unknown) => Promise.all(phones.map((phone) => phone.until(() => find(phone))));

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
    expect((await openRoom(cookie, 20)).body.error).toBe('unreachable');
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

describe('fighting together', () => {
  it('shows the same battle to four players until the victory, then opens the room again', async () => {
    const { phones, code, cookies } = await gather(4);
    await fight(phones);
    expect((await rooms(cookies[0]!)).body).toMatchObject([{ code, mates: NAMES.slice(0, 4).map((name) => ({ name, isHere: true })), isFighting: true }]);
    expect(await (await sitAt(code, (await join('Kai')).cookie)).refusal()).toBe('busy');
    for (const phone of phones) phone.defend();
    await everyoneSees(phones, (phone) => phone.last('end'));
    expect(phones.map((phone) => phone.last('end')?.status)).toEqual(phones.map(() => 'won'));
    expect(new Set(phones.map(({ battle }) => battle!.fingerprint)).size).toBe(1);
    expect(phones[0]!.battle).toMatchObject({ status: 'won' });
    expect(new Set(phones[0]!.battle!.stats.placed.map(seatOf)).size).toBe(4);
    await everyoneSees(phones, ({ room }) => room && !room.isFighting && room.mates.every(({ isReady }) => !isReady));
    await fight(phones);
  });

  it('goes twice as fast only when everyone wants it', async () => {
    const { phones } = await gather(2);
    await fight(phones);
    phones[0]!.tell({ type: 'pace', isFast: true });
    await everyoneSees(phones, ({ room }) => room?.mates[0]?.isFast);
    expect(phones[1]!.last('beat')?.speed ?? 1).toBe(1);
    phones[1]!.tell({ type: 'pace', isFast: true });
    await everyoneSees(phones, (phone) => phone.last('beat')?.speed === 2);
  });

  it('lets a player come back in the middle of the battle, up to date', async () => {
    const { phones, code, cookies } = await gather(3);
    await fight(phones);
    for (const phone of phones) phone.defend();
    await phones[2]!.until(() => phones[2]!.battle!.dragons.length > 2);
    phones[2]!.hangUp();
    await phones[0]!.until(() => phones[0]!.room?.mates[2]?.isHere === false);
    const left = phones[0]!.battle!.tick;
    await phones[0]!.until(() => phones[0]!.battle!.tick > left + 600);
    const back = await sitAt(code, cookies[2]!);
    await back.until(() => back.battle && back.battle.tick > left + 600);
    expect(back.live).toMatchObject({ id: phones[0]!.live!.id, seat: 2 });
    const present = [phones[0]!, phones[1]!, back];
    await everyoneSees(present, (phone) => phone.last('end'));
    expect(new Set(present.map(({ battle }) => battle!.fingerprint)).size).toBe(1);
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

  it('finds its battle again after a restart of the server', async () => {
    const { phones, code, cookies } = await gather(2);
    await fight(phones);
    for (const phone of phones) phone.defend();
    await phones[0]!.until(() => phones[0]!.battle!.dragons.length >= 4);
    const { id } = phones[0]!.live!;
    for (const phone of phones) phone.hangUp();
    await restartRoom(code);
    const seen = Math.max(...phones.map(({ battle }) => battle!.tick));
    const back = [await sitAt(code, cookies[0]!), await sitAt(code, cookies[1]!)];
    await everyoneSees(back, ({ live }) => live);
    expect(back[0]!.live!.id).toBe(id);
    expect(back[0]!.live!.until).toBeGreaterThanOrEqual(seen);
    for (const phone of back) phone.defend();
    await everyoneSees(back, (phone) => phone.last('end'));
    expect(back[0]!.battle!.fingerprint).toBe(back[1]!.battle!.fingerprint);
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
