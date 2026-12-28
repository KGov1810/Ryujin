import { starterIds } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import type { Summoning, Ticket } from '../src/protocol.ts';
import { call, finishBattle, FIRST, join, me, OLD_RULES, query, restartRealm, startBattle, startServer, winningRecording } from './harness.ts';

const FIRST_ONLINE_SCHEMA = `
  CREATE TABLE IF NOT EXISTS players (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    name_key TEXT NOT NULL UNIQUE,
    recovery_hash TEXT NOT NULL UNIQUE,
    rank INTEGER NOT NULL DEFAULT 1,
    experience INTEGER NOT NULL DEFAULT 0,
    shards INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS dragons (
    player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    dragon TEXT NOT NULL,
    rank INTEGER NOT NULL DEFAULT 1,
    experience INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (player, dragon)
  );
  CREATE TABLE IF NOT EXISTS sessions (
    hash TEXT PRIMARY KEY,
    player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  );
  DROP TABLE IF EXISTS battles;
  CREATE TABLE IF NOT EXISTS expeditions (
    id TEXT PRIMARY KEY,
    player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    q INTEGER NOT NULL,
    r INTEGER NOT NULL,
    seed INTEGER NOT NULL,
    ranks TEXT NOT NULL,
    started_at INTEGER NOT NULL,
    outcome TEXT
  );
  CREATE INDEX IF NOT EXISTS expeditions_by_player ON expeditions (player, started_at);
  CREATE TABLE IF NOT EXISTS victories (
    player TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    q INTEGER NOT NULL,
    r INTEGER NOT NULL,
    won_at INTEGER NOT NULL,
    PRIMARY KEY (player, q, r)
  );
  CREATE INDEX IF NOT EXISTS victories_by_date ON victories (player, won_at);
  CREATE TABLE IF NOT EXISTS failures (
    address TEXT NOT NULL,
    at INTEGER NOT NULL
  );
`;

const PARENTS_LAST = ['daily_quests', 'done_quests', 'draws', 'events', 'souls', 'dragons', 'sessions', 'expeditions', 'victories', 'failures', 'players'];
const DRAWN = { hex: { q: expect.any(Number), r: expect.any(Number) }, event: expect.any(String) };
const ASKED = { id: expect.any(String), dragon: expect.toBeOneOf([null, ...starterIds]), goal: expect.any(Number), difficulty: 2, progress: 0 };
const QUESTS = { daily: [ASKED, ASKED, ASKED], feats: { lesson: 1, reach: 1, rank: 7, won: 1, hunts: 0, events: 0, challenges: 0, dragons: 3, stars: 0, rare: 0, epic: 0, souls: 0, kinds: 0, bosses: [], climbed: [], lands: { forest: 1 } }, done: ['lesson-1'], news: { count: 1, shards: 100 } };
const KEPT = { name: 'Hana', rank: 7, experience: 45, shards: 350, dragons: starterIds.map((id) => ({ id, rank: 6, experience: 30, fusions: 0, spares: 0 })), team: starterIds, sealed: 1, souls: [], won: [[0, 1]], events: [DRAWN, DRAWN], quests: QUESTS, lesson: null, tips: [], eventsEndIn: 0 };
const BEFORE: Ticket = { id: 'before', seed: 1234, hex: FIRST, ranks: { okibi: 6, shizuku: 6, hibana: 6 }, fusions: {}, souls: {}, event: null };
const NEW_COLUMNS = ['players ADD COLUMN team TEXT', 'dragons ADD COLUMN fusions INTEGER NOT NULL DEFAULT 0', 'dragons ADD COLUMN spares INTEGER NOT NULL DEFAULT 0', "expeditions ADD COLUMN fusions TEXT NOT NULL DEFAULT '{}'", "expeditions ADD COLUMN souls TEXT NOT NULL DEFAULT '{}'", 'players ADD COLUMN events_day INTEGER', 'expeditions ADD COLUMN event TEXT', 'players ADD COLUMN quests_day INTEGER', 'players ADD COLUMN quests_news INTEGER NOT NULL DEFAULT 0', 'players ADD COLUMN quests_news_shards INTEGER NOT NULL DEFAULT 0', 'players ADD COLUMN lesson INTEGER', 'players ADD COLUMN tips TEXT', 'victories ADD COLUMN won_event TEXT', 'victories ADD COLUMN won_challenge INTEGER'];
const columnsOf = async (table: string) => (await query<{ name: string }>('SELECT name FROM pragma_table_info(?)', table)).map(({ name }) => name);

async function goBackToTheFirstSchema(): Promise<void> {
  const [player] = await query<{ id: string; name: string; name_key: string; recovery_hash: string }>('SELECT id, name, name_key, recovery_hash FROM players');
  const [session] = await query<{ hash: string; expires_at: number }>('SELECT hash, expires_at FROM sessions');
  for (const table of PARENTS_LAST) await query(`DROP TABLE ${table}`);
  await query(FIRST_ONLINE_SCHEMA);
  await query('INSERT INTO players VALUES (?, ?, ?, ?, 7, 45, 250, 1)', player!.id, player!.name, player!.name_key, player!.recovery_hash);
  for (const dragon of starterIds) await query('INSERT INTO dragons VALUES (?, ?, 6, 30)', player!.id, dragon);
  await query('INSERT INTO sessions VALUES (?, ?, ?)', session!.hash, player!.id, session!.expires_at);
  await query('INSERT INTO victories VALUES (?, 0, 1, 5)', player!.id);
  await query('INSERT INTO expeditions VALUES (?, ?, 1, 0, 1234, ?, 6, NULL)', 'before', player!.id, JSON.stringify({ okibi: 6, shizuku: 6, hibana: 6 }));
}

startServer();

describe('an update of the game', () => {
  it('keeps the player, the dragons and the shards of the first online version', async () => {
    const { cookie, body } = await join('Hana');
    await goBackToTheFirstSchema();
    expect(await columnsOf('players')).not.toContain('team');
    expect(await columnsOf('dragons')).not.toContain('spares');
    expect(await columnsOf('expeditions')).not.toContain('fusions');
    for (const table of ['draws', 'souls', 'events', 'daily_quests', 'done_quests']) expect(await columnsOf(table), table).toEqual([]);
    await restartRealm();
    const { body: kept } = await me(cookie);
    expect(kept).toEqual(KEPT);
    await restartRealm();
    expect((await me(cookie)).body).toEqual(kept);
    expect((await call('/api/recover', { body: { code: body.recovery } })).body).toEqual(kept);
  });

  it.each(NEW_COLUMNS.map((_, i) => i + 1))('finishes an update stopped after %i new columns', async (count) => {
    const { cookie } = await join('Hana');
    await goBackToTheFirstSchema();
    for (const column of NEW_COLUMNS.slice(0, count)) await query(`ALTER TABLE ${column}`);
    await restartRealm();
    expect((await me(cookie)).body).toEqual(KEPT);
    expect((await finishBattle(cookie, 'before', winningRecording(BEFORE))).body.won).toBe(true);
  });

  it('refuses a battle started and finished by the old game, and takes nothing from the player', async () => {
    const { cookie } = await join('Hana');
    await goBackToTheFirstSchema();
    await restartRealm();
    const { status, body } = await finishBattle(cookie, 'before', winningRecording(BEFORE), OLD_RULES);
    expect([status, body]).toEqual([409, { error: 'outdated' }]);
    expect((await me(cookie)).body).toEqual(KEPT);
  });

  it('settles a battle started before it, then lets the player summon and fight', async () => {
    const { cookie } = await join('Hana');
    await goBackToTheFirstSchema();
    await restartRealm();
    await me(cookie);
    await query('DELETE FROM daily_quests');
    const { status, body } = await finishBattle(cookie, 'before', winningRecording(BEFORE));
    expect(status).toBe(200);
    expect(body).toMatchObject({ won: true, shards: 12, event: null, player: { shards: 362 } });
    expect(body.player.dragons.map(({ experience }) => experience)).toEqual(Array(3).fill(30 + body.experience));
    const summoning = await call<Summoning>('/api/summons', { cookie, body: { id: crypto.randomUUID(), count: 1 } });
    expect(summoning.body.player.shards).toBe(262);
    await query('DELETE FROM events');
    expect((await startBattle(cookie, { q: 2, r: 0 })).status).toBe(201);
    await restartRealm();
    expect((await me(cookie)).body).toEqual({ ...summoning.body.player, events: [] });
  });
});

describe('the accounts made to try the game', () => {
  it('are erased once, with all they had, and never again', async () => {
    const cookies: string[] = [];
    for (const name of ['test', 'Fred', 'Testtuto', 'Frédéric', 'Test 2']) cookies.push((await join(name)).cookie);
    await query('DELETE FROM chores');
    await restartRealm();
    expect((await query<{ name: string }>('SELECT name FROM players ORDER BY name')).map(({ name }) => name)).toEqual(['Frédéric', 'Test 2']);
    expect(await query('SELECT player FROM souls WHERE player NOT IN (SELECT id FROM players)')).toEqual([]);
    expect(await Promise.all(cookies.map(async (cookie) => (await me(cookie)).status))).toEqual([401, 401, 401, 200, 200]);
    expect((await join('Fred')).status).toBe(201);
    await restartRealm();
    expect(await query("SELECT name FROM players WHERE name = 'Fred'")).toHaveLength(1);
  });
});
