import { seatOf } from '@ryujin/sim';
import { afterEach, describe, expect, it } from 'vitest';
import { join, me, query, queryRoom, restartRoom, startServer } from './harness.ts';
import { climb, closeRooms, everyoneSees, fight, gather, NAMES, rooms, sitAt } from './table.ts';
import type { Phone } from './table.ts';

const HURRIED = 60;

startServer(HURRIED);
afterEach(closeRooms);

async function winTogether(phones: Phone[]): Promise<void> {
  await fight(phones);
  for (const phone of phones) phone.defend();
  await everyoneSees(phones, (phone) => phone.last('end'));
}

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

describe('a battle played to the end', () => {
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
});
