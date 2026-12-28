import { dragonIds, dragons, fateOf, HISTORY_LENGTH, lowestRank, MAX_FUSIONS, rarities, recycledShards, spiral, starterIds, SUMMON_PRICE } from '@ryujin/sim';
import type { DragonId } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import type { Chronicle, Draw, Player, Summoning } from '../src/protocol.ts';
import { call, friends, join, me, query, startBattle, startServer, win } from './harness.ts';

const EMPTY = { common: 0, uncommon: 0, rare: 0, epic: 0, legendary: 0 };

const summon = (cookie: string, count: unknown = 1, id: unknown = crypto.randomUUID()) => call<Summoning>('/api/summons', { cookie, body: { id, count } });
const chronicle = (cookie: string) => call<Chronicle>('/api/summons', { method: 'GET', cookie });
const fuse = (cookie: string, dragon: unknown) => call<Player>('/api/fusions', { cookie, body: { dragon } });
const setShards = (shards: number) => query('UPDATE players SET shards = ?', shards);

async function ownEverything(fusions: number, spares: number): Promise<void> {
  for (const dragon of dragonIds) {
    await query('INSERT INTO dragons (player, dragon, rank, fusions, spares) SELECT id, ?1, 1, ?2, ?3 FROM players WHERE true ON CONFLICT DO UPDATE SET fusions = ?2, spares = ?3', dragon, fusions, spares);
  }
}

startServer();

describe('summons', () => {
  it('spends the shards earned on the map', async () => {
    const { cookie } = await join('Hana');
    for (let index = 0; index < 9; index++) expect((await win(cookie, spiral(index))).won).toBe(true);
    const before = (await me(cookie)).body;
    expect(before.shards).toBeGreaterThanOrEqual(SUMMON_PRICE);
    const { status, body } = await summon(cookie);
    expect(status).toBe(200);
    expect(body.draws).toHaveLength(1);
    const { dragon, fate, shards, at } = body.draws[0]!;
    expect(fate).toBe(starterIds.includes(dragon) ? 'spare' : 'new');
    expect(shards).toBe(0);
    expect(Math.abs(Date.now() - at)).toBeLessThan(60_000);
    expect(body.player.shards).toBe(before.shards - SUMMON_PRICE);
    expect(body.player.dragons.find(({ id }) => id === dragon)).toMatchObject(fate === 'new' ? { rank: lowestRank(before.rank), experience: 0, fusions: 0, spares: 0 } : { fusions: 0, spares: 1 });
    expect((await me(cookie)).body).toEqual(body.player);
  });

  it('refuses without enough shards and changes nothing', async () => {
    const { cookie } = await join('Hana');
    for (const [shards, count] of [[0, 1], [99, 1], [999, 10]] as const) {
      await setShards(shards);
      const before = (await me(cookie)).body;
      const { status, body } = await summon(cookie, count);
      expect([status, body]).toEqual([409, { error: 'shards' }]);
      expect((await me(cookie)).body).toEqual(before);
    }
    expect((await chronicle(cookie)).body).toEqual({ total: 0, byRarity: EMPTY, last: [] });
  });

  it.each([1, 10])('pays once when the same request of %i is sent again', async (count) => {
    const { cookie } = await join('Hana');
    await setShards(SUMMON_PRICE * count);
    const id = crypto.randomUUID();
    const first = await summon(cookie, count, id);
    expect(first.body.draws).toHaveLength(count);
    expect((await summon(cookie, count, id)).body).toEqual(first.body);
    await setShards(5000);
    const again = await summon(cookie, count, id);
    expect(again.body).toEqual({ draws: first.body.draws, player: { ...first.body.player, shards: 5000 } });
    expect((await chronicle(cookie)).body.total).toBe(count);
  });

  it('pays once when the same request arrives several times at once', async () => {
    const { cookie } = await join('Hana');
    await setShards(500);
    const id = crypto.randomUUID();
    const answers = await Promise.all(Array.from({ length: 5 }, () => summon(cookie, 1, id)));
    for (const { body } of answers) expect(body).toEqual(answers[0]!.body);
    expect((await me(cookie)).body.shards).toBe(400);
  });

  it('refuses the second of two summons sent at once when only one can be paid', async () => {
    const { cookie } = await join('Hana');
    await setShards(SUMMON_PRICE);
    const answers = await Promise.all([summon(cookie), summon(cookie)]);
    const [paid, refused] = answers.toSorted((a, b) => a.status - b.status);
    expect([paid!.status, paid!.body.draws.length, paid!.body.player.shards]).toEqual([200, 1, 0]);
    expect([refused!.status, refused!.body]).toEqual([409, { error: 'shards' }]);
    expect((await me(cookie)).body).toEqual(paid!.body.player);
    expect((await chronicle(cookie)).body.total).toBe(1);
  });

  it('says nothing about the request of another player', async () => {
    const [hana, thief] = [await join('Hana'), await join('Voleur')];
    await setShards(100);
    const id = crypto.randomUUID();
    const { body } = await summon(hana.cookie, 1, id);
    const known = await friends(thief.cookie);
    expect(known.body).toEqual([{ name: 'Hana', rank: 1, hex: null }]);
    const own = await summon(thief.cookie, 1, id);
    expect(own.body.player).toMatchObject({ name: 'Voleur', shards: 0 });
    expect((await chronicle(thief.cookie)).body.last).toEqual(own.body.draws);
    expect((await chronicle(hana.cookie)).body.last).toEqual(body.draws);
    expect((await me(hana.cookie)).body).toEqual(body.player);
    const stranger = await join('Curieux');
    expect((await summon(stranger.cookie, 1, id)).body).toEqual({ error: 'shards' });
  });

  it('applies ten draws one after the other', async () => {
    const { cookie } = await join('Hana');
    await setShards(10_000);
    await query('UPDATE players SET rank = 12');
    const { shards: start, dragons: owned } = (await me(cookie)).body;
    const collection = new Map<DragonId, { rank: number; fusions: number; spares: number }>(owned.map(({ id, rank, fusions, spares }) => [id, { rank, fusions, spares }]));
    let shards = start;
    for (let request = 0; request < 10; request++) {
      const { body } = await summon(cookie, 10);
      expect(body.draws).toHaveLength(10);
      shards -= 10 * SUMMON_PRICE;
      for (const { dragon, fate, shards: gain } of body.draws) {
        const known = collection.get(dragon);
        expect(fate).toBe(fateOf(known));
        expect(gain).toBe(fate === 'shards' ? recycledShards[dragons[dragon].rarity] : 0);
        if (!known) collection.set(dragon, { rank: 9, fusions: 0, spares: 0 });
        else if (fate === 'spare') known.spares += 1;
        shards += gain;
      }
      expect(body.player.shards).toBe(shards);
      expect(new Map(body.player.dragons.map(({ id, rank, fusions, spares }) => [id, { rank, fusions, spares }]))).toEqual(collection);
      if (shards < 10 * SUMMON_PRICE) break;
    }
    expect(collection.size).toBeGreaterThan(starterIds.length);
  });

  it('pays back at once a dragon that has its five fusions', async () => {
    const { cookie } = await join('Hana');
    await ownEverything(MAX_FUSIONS, 0);
    await setShards(1000);
    const { body } = await summon(cookie, 10);
    expect(body.draws.map(({ fate }) => fate)).toEqual(Array(10).fill('shards'));
    const gain = body.draws.reduce((sum, { dragon }) => sum + recycledShards[dragons[dragon].rarity], 0);
    expect(body.player.shards).toBe(gain);
    expect(body.player.dragons.every(({ fusions, spares }) => fusions === MAX_FUSIONS && spares === 0)).toBe(true);
  });

  it('refuses a request that is not exactly right', async () => {
    const { cookie } = await join('Hana');
    await setShards(5000);
    const id = '3b241101-e2bb-4255-8caf-4136c566a962';
    const wrong: [unknown, unknown][] = [
      [undefined, 1],
      [12, 1],
      [[id], 1],
      [id.toUpperCase(), 1],
      [id.replace('-4255-', '-1255-'), 1],
      [`${id}\n`, 1],
      [id, null],
      [id, 0],
      [id, 2],
      [id, -1],
      [id, 1.5],
      [id, '1'],
      [id, [1]],
    ];
    for (const [number, count] of wrong) {
      const { status, body } = await summon(cookie, count, number ?? null);
      expect([status, body], JSON.stringify([number, count])).toEqual([422, { error: 'request' }]);
    }
    expect((await me(cookie)).body.shards).toBe(5000);
  });
});

describe('chronicle', () => {
  it('counts every draw and shows the last hundred, newest first', async () => {
    const { cookie } = await join('Hana');
    await setShards(20_000);
    const drawn: Draw[] = [];
    for (let request = 0; request < 11; request++) drawn.push(...(await summon(cookie, 10)).body.draws);
    drawn.push(...(await summon(cookie)).body.draws);
    const { status, body } = await chronicle(cookie);
    expect(status).toBe(200);
    expect(body.total).toBe(111);
    expect(body.last).toEqual(drawn.toReversed().slice(0, HISTORY_LENGTH));
    expect(body.byRarity).toEqual(Object.fromEntries(rarities.map((rarity) => [rarity, drawn.filter(({ dragon }) => dragons[dragon].rarity === rarity).length])));
  });
});

describe('fusions', () => {
  it('uses twice as many duplicates each time, up to five fusions', async () => {
    const { cookie } = await join('Hana');
    await ownEverything(0, 0);
    await setShards(100);
    const { dragon, fate } = (await summon(cookie)).body.draws[0]!;
    expect(fate).toBe('spare');
    const fused = await fuse(cookie, dragon);
    expect(fused.status).toBe(200);
    expect(fused.body.dragons.find(({ id }) => id === dragon)).toMatchObject({ fusions: 1, spares: 0 });
    expect(fused.body.dragons.filter(({ fusions }) => fusions > 0)).toHaveLength(1);
    expect((await me(cookie)).body).toEqual(fused.body);
    const refused = await fuse(cookie, dragon);
    expect([refused.status, refused.body]).toEqual([409, { error: 'fusion' }]);
    for (const [fusions, price] of [[1, 2], [2, 4], [3, 8], [4, 16]] as const) {
      await query('UPDATE dragons SET spares = ? WHERE dragon = ?', price - 1, dragon);
      expect((await fuse(cookie, dragon)).body, `${price - 1} duplicates`).toEqual({ error: 'fusion' });
      await query('UPDATE dragons SET spares = ? WHERE dragon = ?', price + 1, dragon);
      expect((await fuse(cookie, dragon)).body.dragons.find(({ id }) => id === dragon)).toMatchObject({ fusions: fusions + 1, spares: 1 });
    }
    await query('UPDATE dragons SET spares = 40 WHERE dragon = ?', dragon);
    expect((await fuse(cookie, dragon)).body).toEqual({ error: 'fusion' });
  });

  it('uses a single duplicate once when two fusions are sent at once', async () => {
    const { cookie } = await join('Hana');
    await query("UPDATE dragons SET spares = 1 WHERE dragon = 'okibi'");
    const answers = await Promise.all([fuse(cookie, 'okibi'), fuse(cookie, 'okibi')]);
    const [fused, refused] = answers.toSorted((a, b) => a.status - b.status);
    expect(fused!.status).toBe(200);
    expect([refused!.status, refused!.body]).toEqual([409, { error: 'fusion' }]);
    const { body } = await me(cookie);
    expect(body).toEqual(fused!.body);
    expect(body.dragons.find(({ id }) => id === 'okibi')).toMatchObject({ fusions: 1, spares: 0 });
  });

  it('keeps the duplicates of the others out of reach', async () => {
    const [hana, sora] = [await join('Hana'), await join('Sora')];
    await query("UPDATE dragons SET spares = 1 WHERE player = (SELECT id FROM players WHERE name = 'Sora')");
    expect((await fuse(hana.cookie, 'okibi')).body).toEqual({ error: 'fusion' });
    expect((await fuse(sora.cookie, 'okibi')).status).toBe(200);
  });

  it('refuses a dragon that is unknown or not owned', async () => {
    const { cookie } = await join('Hana');
    for (const dragon of [undefined, null, 3, 'smaug', '__proto__', ['okibi']]) {
      const { status, body } = await fuse(cookie, dragon);
      expect([status, body]).toEqual([422, { error: 'request' }]);
    }
    const { status, body } = await fuse(cookie, 'kurayami');
    expect([status, body]).toEqual([409, { error: 'fusion' }]);
  });
});

describe('leaving', () => {
  it('erases everything about the player and nothing about the others', async () => {
    const [hana, sora] = [await join('Hana'), await join('Sora')];
    await setShards(1000);
    for (const { cookie } of [hana, sora]) {
      await startBattle(cookie);
      await win(cookie);
      await summon(cookie, 10);
    }
    await call('/api/me', { method: 'DELETE', cookie: hana.cookie });
    const [left] = await query<{ id: string }>('SELECT id FROM players');
    for (const table of ['dragons', 'sessions', 'expeditions', 'victories', 'draws']) {
      expect(await query(`SELECT DISTINCT player FROM ${table}`), table).toEqual([{ player: left!.id }]);
    }
    expect((await chronicle(sora.cookie)).body.total).toBe(10);
  });
});
