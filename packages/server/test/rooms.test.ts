import { createHash } from 'node:crypto';
import { canCall, dragonIds, seatOf, starterIds } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import { addressOfServer, call, errors, join, LIVE_RULES, me, OLD_RULES, query, queryRoom, restartRoom, signUp, startServer, strengthenAll } from './harness.ts';
import type { RoomNews } from '../src/protocol.ts';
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

const winTogether = async (phones: Phone[]): Promise<void> => {
  await fight(phones);
  for (const phone of phones) phone.defend();
  await everyoneSees(phones, (phone) => phone.last('end'));
};

const climb = (cookie: string, floors: number[]) => query('INSERT INTO climbs (player, floor, won_at) SELECT player, value, 1 FROM sessions, json_each(?) WHERE hash = ?', JSON.stringify(floors), createHash('sha256').update(cookie.split('=')[1]!).digest('hex'));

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

describe('winning a floor', () => {
  it('pays everyone in full once, then half of the experience', async () => {
    const { phones, cookies } = await gather(2);
    await winTogether(phones);
    await everyoneSees(phones, (phone) => phone.last('gains'));
    expect(phones[0]!.last('gains')!.outcome).toMatchObject({ floor: 1, isFirst: true, experience: 39, shards: 60, quests: [], player: { name: 'Aki', shards: 60, experience: 39, quests: { feats: { climbed: [1] } } } });
    for (const cookie of cookies) expect((await me(cookie)).body).toMatchObject({ shards: 60, experience: 39, quests: { feats: { climbed: [1] } } });
    await phones[0]!.until(() => phones[0]!.room?.mates.every(({ best }) => best === 1));
    expect(phones[0]!.room).toMatchObject({ floor: 2, isFighting: false });

    phones[0]!.tell({ type: 'floor', floor: 1 });
    await phones[0]!.until(() => phones[0]!.room?.floor === 1);
    await winTogether(phones);
    await everyoneSees(phones, (phone) => phone.heard.filter(({ type }) => type === 'gains').length === 2);
    expect(phones[1]!.last('gains')!.outcome).toMatchObject({ isFirst: false, experience: 19, shards: 0, player: { shards: 60 } });
    expect((await me(cookies[0]!)).body.quests.feats.climbed).toEqual([1]);
  });

  it('pays a victory once, even when the room sends it twice', async () => {
    const { phones, cookies, code } = await gather(2);
    await winTogether(phones);
    await everyoneSees(phones, (phone) => phone.last('gains'));
    const before = await Promise.all(cookies.map(async (cookie) => (await me(cookie)).body));
    const crew = phones[0]!.live!;
    const climbers = await query<{ id: string }>('SELECT id FROM players ORDER BY rowid');
    const lineup = { ranks: { okibi: 30 }, fusions: {}, souls: {} };
    const claim = [{ battle: crew.id, floor: 1, climbers: [...climbers.map(({ id }) => ({ player: id, lineup })), { player: 'gone', lineup }] }];
    for (const phone of phones) phone.hangUp();
    await queryRoom(code, "INSERT INTO kept (key, value) VALUES ('climbs', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", JSON.stringify(claim));
    await restartRoom(code);
    const back = await sitAt(code, cookies[0]!);
    expect((await back.until(() => back.last('gains'))).outcome).toMatchObject({ isFirst: true, experience: 39, shards: 60 });
    expect(await Promise.all(cookies.map(async (cookie) => (await me(cookie)).body))).toEqual(before);
  });

  it('pays the experience of a card at the level of a beginner, and nothing for a defeat', async () => {
    const { phones, cookies } = await gather(2, async () => {});
    await climb(cookies[0]!, [1, 2, 3]);
    await fight(phones);
    await everyoneSees(phones, (phone) => phone.last('end'));
    expect(phones[0]!.last('end')!.status).toBe('lost');
    await phones[0]!.until(() => phones[0]!.room?.isFighting === false);
    expect(phones[0]!.room!.floor).toBe(1);
    expect((await me(cookies[1]!)).body).toMatchObject({ shards: 0, experience: 0 });
    expect(phones.some((phone) => phone.last('gains'))).toBe(false);
  });

  it('pays later when everyone leaves before the realm could answer', async () => {
    const { phones, cookies, code } = await gather(2);
    const climbers = await query<{ id: string }>('SELECT id FROM players ORDER BY rowid');
    const claim = [{ battle: 'late', floor: 1, climbers: climbers.map(({ id }) => ({ player: id, lineup: { ranks: { okibi: 30 }, fusions: {}, souls: {} } })) }];
    await queryRoom(code, "INSERT INTO kept (key, value) VALUES ('climbs', ?)", JSON.stringify(claim));
    for (const phone of phones) phone.tell({ type: 'leave' });
    await Promise.all(phones.map((phone) => phone.until(() => phone.closed)));
    await expect.poll(async () => (await me(cookies[1]!)).body.shards, { timeout: 15_000 }).toBe(60);
  }, 40_000);

  it('keeps the gains for a phone until it has heard them', async () => {
    const { phones, cookies, code } = await gather(2);
    await winTogether(phones);
    await everyoneSees(phones, (phone) => phone.last('gains'));
    const again = await sitAt(code, cookies[1]!);
    const { battle } = await again.until(() => again.last('gains'));
    again.tell({ type: 'heard', battle: 'another' });
    again.tell({ type: 'heard', battle });
    again.ready();
    await again.until(() => again.room?.mates[1]?.isReady);
    const calm = await sitAt(code, cookies[1]!);
    await calm.until(() => calm.room);
    expect(calm.last('gains')).toBeUndefined();
  });

  it('gives a sealed soul for the first boss of a land, also to a player who left before the end', async () => {
    const { phones, cookies, code } = await gather(2);
    await climb(cookies[0]!, [1, 2, 3]);
    await query("DELETE FROM done_quests WHERE quest = 'tower-forest'");
    phones[0]!.hangUp();
    const host = await sitAt(code, cookies[0]!);
    await host.until(() => host.room?.mates[0]?.best === 3);
    host.tell({ type: 'floor', floor: 4 });
    await host.until(() => host.room?.floor === 4);
    const guest = phones[1]!;
    const sealed = (await me(cookies[1]!)).body.sealed;
    await fight([host, guest]);
    for (const phone of [host, guest]) phone.defend();
    await guest.until(() => guest.battle!.dragons.length === 6);
    guest.hangUp();
    await host.until(() => host.last('gains'));
    expect(host.last('gains')!.outcome.quests).toEqual([{ id: 'tower-forest', progress: 1, goal: 1, shards: 0, souls: 1 }]);
    expect((await me(cookies[1]!)).body).toMatchObject({ sealed: sealed + 1, shards: 60, quests: { feats: { climbed: [4] } } });
    const back = await sitAt(code, cookies[1]!);
    expect((await back.until(() => back.last('gains'))).outcome).toMatchObject({ floor: 4, isFirst: true, shards: 60 });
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
    await Promise.all([host, guest].map((phone) => phone.until(() => phone.closed)));
    const back = await sitAt(code, cookies[0]!);
    await back.until(() => back.last('beat'));
    expect(back.last('wish')).toBeUndefined();
    expect(back.last('beat')!.speed).toBe(1);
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
