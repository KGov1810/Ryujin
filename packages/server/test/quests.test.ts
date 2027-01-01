import { dailyIds, describeCard, dragonIds, questIds, quests, soulIds, spiral, starterIds } from '@ryujin/sim';
import type { DailyId, DragonId, Hex } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import type { Opening, Player, QuestStep } from '../src/protocol.ts';
import { call, discover, finishBattle, finishLessons, FIRST, join, me, query, restartRealm, signUp, startBattle, startServer, strengthenAll, win, winningRecording } from './harness.ts';

const SECOND: Hex = { q: 0, r: 1 };
const THIRD: Hex = { q: -1, r: 1 };
const FULL_DAY: QuestStep = { id: 'full-day', progress: 3, goal: 3, shards: 20, souls: 0 };
const places = Array.from({ length: 3 * 40 * 41 }, (_, i) => spiral(i));

const passMidnight = () => query('UPDATE players SET quests_day = quests_day - 1');
const openLadders = () => query("DELETE FROM done_quests WHERE quest <> 'lesson-1'");
async function joinFresh(name: string): Promise<{ cookie: string; body: Player }> {
  const { cookie } = await signUp(name);
  await finishLessons();
  await query("INSERT INTO done_quests SELECT id, 'lesson-1', 0 FROM players WHERE TRUE ON CONFLICT DO NOTHING");
  return { cookie, body: (await me(cookie)).body };
}
const daily = (id: DailyId, progress: number, goal: number, dragon: DragonId | null = null) => ({ id, dragon, goal, difficulty: 1, progress });

async function ask(...asked: ReturnType<typeof daily>[]): Promise<void> {
  await query('DELETE FROM daily_quests');
  for (const { id, dragon, goal, progress } of asked) await query('INSERT INTO daily_quests (player, quest, dragon, goal, progress) SELECT id, ?, ?, ?, ? FROM players', id, dragon, goal, progress);
}

startServer();

describe('the quests of the day', () => {
  it('wait for a new player, three and all different', async () => {
    const { quests: log } = (await joinFresh('Hana')).body;
    expect(log).toEqual({ daily: expect.any(Array), feats: { lesson: 1, reach: 0, rank: 1, won: 0, hunts: 0, events: 0, challenges: 0, dragons: 3, stars: 0, rare: 0, epic: 0, souls: 0, kinds: 0, bosses: [], climbed: [], lands: {} }, done: ['lesson-1'], news: { count: 0, shards: 0 } });
    expect(new Set(log.daily.map(({ id }) => id)).size).toBe(3);
    for (const { id, progress, dragon } of log.daily) {
      expect(dailyIds).toContain(id);
      expect(progress).toBe(0);
      expect(dragon === null || starterIds.includes(dragon)).toBe(true);
    }
  });

  it('stay the same until midnight, then change', async () => {
    const { cookie, body } = await joinFresh('Hana');
    for (let i = 0; i < 5; i++) expect((await me(cookie)).body.quests).toEqual(body.quests);
    const seen = new Set<string>();
    for (let day = 0; day < 25; day++) {
      await passMidnight();
      const { quests: log } = (await me(cookie)).body;
      expect(log.daily).toHaveLength(3);
      seen.add(log.daily.map(({ id }) => id).join());
    }
    expect(seen.size).toBeGreaterThan(5);
  });

  it('never ask for an event when the player has none left', async () => {
    const { cookie } = await join('Hana');
    for (let day = 0; day < 40; day++) {
      await passMidnight();
      expect((await me(cookie)).body.quests.daily.map(({ id }) => id)).not.toContain('festive');
    }
  });

  it('are not the same for everyone, and leave with their player', async () => {
    const [hana, sora] = [await joinFresh('Hana'), await joinFresh('Sora')];
    await query("UPDATE daily_quests SET progress = 1, goal = 9 WHERE player = (SELECT id FROM players WHERE name = 'Sora')");
    expect((await me(hana.cookie)).body.quests).toEqual(hana.body.quests);
    await call('/api/me', { method: 'DELETE', cookie: hana.cookie });
    expect((await query<{ goal: number }>('SELECT goal FROM daily_quests')).map(({ goal }) => goal)).toEqual([9, 9, 9]);
    expect((await me(sora.cookie)).status).toBe(200);
  });
});

describe('a victory', () => {
  it('moves the quests of the day, and says which ones', async () => {
    const { cookie } = await join('Hana');
    await strengthenAll();
    await ask(daily('explorer', 0, 3), daily('bulwark', 0, 600), daily('companion', 0, 1, 'kurayami'));
    const outcome = await win(cookie);
    const [explorer, bulwark] = outcome.quests as [QuestStep, QuestStep];
    expect(explorer).toEqual({ id: 'explorer', progress: 1, goal: 3, shards: 0, souls: 0 });
    expect(bulwark).toMatchObject({ id: 'bulwark', goal: 600, shards: 0 });
    expect(bulwark.progress).toBeGreaterThan(50);
    expect(outcome.quests).toHaveLength(2);
    expect(outcome.player).toMatchObject({ shards: outcome.shards, quests: { news: { count: 0, shards: 0 } } });
    expect(outcome.player.quests.daily).toEqual([daily('explorer', 1, 3), daily('bulwark', bulwark.progress, 600), daily('companion', 0, 1, 'kurayami')]);
  });

  it('pays 20 shards for each finished quest, and 20 more for the three', async () => {
    const { cookie } = await join('Hana');
    await strengthenAll();
    await ask(daily('explorer', 1, 3), daily('companion', 0, 1, 'okibi'), daily('hasty', 3, 3));
    const first = await win(cookie);
    expect(first.quests).toEqual([
      { id: 'explorer', progress: 2, goal: 3, shards: 0, souls: 0 },
      { id: 'companion', progress: 1, goal: 1, shards: 20, souls: 0 },
    ]);
    expect(first.player).toMatchObject({ shards: first.shards + 20, quests: { news: { count: 1, shards: 20 } } });
    const second = await win(cookie, SECOND);
    expect(second.quests).toEqual([{ id: 'explorer', progress: 3, goal: 3, shards: 20, souls: 0 }, FULL_DAY]);
    expect(second.player).toMatchObject({ shards: first.player.shards + second.shards + 40, quests: { news: { count: 2, shards: 60 } } });
    const third = await win(cookie, THIRD);
    expect(third.quests).toEqual([]);
    expect(third.player.shards).toBe(second.player.shards + third.shards);
  });

  it('pays the three quests finished at once', async () => {
    const { cookie } = await join('Hana');
    await strengthenAll();
    await ask(daily('explorer', 2, 3), daily('companion', 0, 1, 'okibi'), daily('bulwark', 599, 600));
    const outcome = await win(cookie);
    expect(outcome.quests.map(({ id, shards }) => [id, shards])).toEqual([['explorer', 20], ['companion', 20], ['bulwark', 20], ['full-day', 20]]);
    expect(outcome.player).toMatchObject({ shards: outcome.shards + 80, quests: { news: { count: 3, shards: 80 } } });
  });

  it('moves nothing on a card too easy for the day, and says how hard it must be', async () => {
    const { cookie } = await join('Hana');
    await strengthenAll();
    await discover([1, 2, 3, 4].map((r) => ({ q: 0, r })));
    await ask(daily('explorer', 0, 3), daily('companion', 0, 1, 'okibi'), daily('bulwark', 0, 600));
    await query('UPDATE daily_quests SET difficulty = 2');
    const { quests: steps, player } = await win(cookie);
    expect(steps).toEqual([]);
    expect(player.quests.daily.map(({ difficulty, progress }) => [difficulty, progress])).toEqual([[2, 0], [2, 0], [2, 0]]);
  });

  it('moves quests drawn too hard for the explored lands, from the same day', async () => {
    const { cookie } = await join('Hana');
    await strengthenAll();
    await ask(daily('explorer', 0, 3), daily('companion', 0, 1, 'kurayami'), daily('festive', 0, 1));
    await query('UPDATE daily_quests SET difficulty = 9');
    expect((await me(cookie)).body.quests.daily.map(({ difficulty }) => difficulty)).toEqual([1, 1, 1]);
    await query('UPDATE daily_quests SET difficulty = 9');
    expect((await win(cookie)).quests).toEqual([{ id: 'explorer', progress: 1, goal: 3, shards: 0, souls: 0 }]);
  });

  it('never makes the quests of the day harder', async () => {
    const { cookie } = await join('Hana');
    await strengthenAll();
    await ask(daily('explorer', 0, 3), daily('companion', 0, 1, 'okibi'), daily('bulwark', 0, 600));
    await discover([1, 2, 3, 4].map((r) => ({ q: 0, r })));
    expect((await me(cookie)).body.quests.daily.map(({ difficulty }) => difficulty)).toEqual([1, 1, 1]);
  });

  it('counts once, even when it is sent twice', async () => {
    const { cookie } = await join('Hana');
    await strengthenAll();
    await openLadders();
    await ask(daily('explorer', 2, 3), daily('hasty', 0, 3), daily('festive', 0, 1));
    const { body: ticket } = await startBattle(cookie);
    const recording = winningRecording(ticket);
    const { body } = await finishBattle(cookie, ticket.id, recording);
    expect(body.quests.map(({ id }) => id)).toEqual(expect.arrayContaining(['explorer', 'rank-10', 'rank-20', 'rank-30']));
    expect((await finishBattle(cookie, ticket.id, recording)).body).toEqual(body);
    expect((await me(cookie)).body).toEqual(body.player);
  });

  it('counts for nothing when it is not one, or on a card already won', async () => {
    const { cookie } = await join('Hana');
    await strengthenAll();
    const [lost, first, second] = [(await startBattle(cookie)).body, (await startBattle(cookie)).body, (await startBattle(cookie)).body];
    await ask(daily('explorer', 0, 3), daily('hasty', 0, 3), daily('festive', 0, 1));
    expect((await finishBattle(cookie, lost.id, [])).body.quests).toEqual([]);
    await finishBattle(cookie, first.id, winningRecording(first));
    const { body } = await finishBattle(cookie, second.id, winningRecording(second));
    expect(body).toMatchObject({ won: true, quests: [] });
    expect(body.player.quests.daily[0]).toEqual(daily('explorer', 1, 3));
  });

  it('started before midnight counts for the quests of the new day', async () => {
    const { cookie } = await join('Hana');
    await strengthenAll();
    const { body: ticket } = await startBattle(cookie);
    await ask(daily('explorer', 2, 3), daily('hasty', 0, 3), daily('festive', 0, 1));
    await passMidnight();
    const { body } = await finishBattle(cookie, ticket.id, winningRecording(ticket));
    expect(body.player.quests.daily.map(({ difficulty }) => difficulty)).toEqual([1, 1, 1]);
    for (const { progress, goal, id } of body.player.quests.daily) expect(progress, id).toBeLessThanOrEqual(goal);
    expect(body.player.quests.daily.find(({ id }) => id === 'explorer')?.progress ?? 1).toBe(1);
  });
});

describe('the quests done once', () => {
  it('are paid at the first visit for what is already done', async () => {
    const { cookie } = await join('Hana');
    const den = places.map((hex) => describeCard(hex)).find((card) => card.den)!;
    await query('UPDATE players SET rank = 23, shards = 0');
    await query("UPDATE souls SET soul = 'force'");
    for (let i = 0; i < 9; i++) await query("INSERT INTO souls (player, soul, recycled, gained_at) SELECT id, 'mist', 1, 1 FROM players");
    await query("INSERT INTO dragons (player, dragon, rank, fusions) SELECT id, 'kazan', 20, 5 FROM players");
    await query("INSERT INTO dragons (player, dragon, rank, fusions) SELECT id, 'suigin', 20, 1 FROM players");
    await discover([den.hex, places.find((hex) => describeCard(hex).difficulty === 12)!]);
    await openLadders();
    const { body } = await me(cookie);
    expect(new Set(body.quests.done)).toEqual(new Set(['lesson-1', 'reach-5', 'reach-10', `boss-${den.biome}`, 'rank-10', 'rank-20', 'stars-3', 'stars-4', 'stars-5', 'rare-5', 'epic-1', 'souls-10']));
    expect(body).toMatchObject({ shards: 25 + 40 + 50 + 50 + 50 + 50 + 100 + 200 + 50 + 75 + 50, sealed: 2, quests: { news: { count: 11, shards: 740 }, feats: { reach: 12, rank: 23, won: 2, hunts: 1, dragons: 5, stars: 5, rare: 5, epic: 1, souls: 10, kinds: 2, bosses: [den.biome] } } });
    expect((await me(cookie)).body).toEqual(body);
    await restartRealm();
    expect((await me(cookie)).body).toEqual(body);
  });

  it('are not marked as done when their payment fails', async () => {
    const { cookie } = await join('Hana');
    await query('UPDATE players SET rank = 23, shards = 0');
    await openLadders();
    await query("CREATE TRIGGER broken BEFORE UPDATE OF shards ON players BEGIN SELECT RAISE(ABORT, 'full'); END");
    expect((await me(cookie)).status).toBe(500);
    expect(await query('SELECT quest FROM done_quests')).toEqual([{ quest: 'lesson-1' }]);
    await query('DROP TRIGGER broken');
    expect((await me(cookie)).body).toMatchObject({ shards: 100, sealed: 3, quests: { done: ['lesson-1', 'rank-10', 'rank-20'] } });
  });

  it('are news until the player has seen them, on every phone', async () => {
    const { cookie } = await join('Hana');
    await query('UPDATE players SET rank = 23, shards = 0');
    await openLadders();
    const { body } = await me(cookie);
    expect(body.quests.news).toEqual({ count: 2, shards: 100 });
    const seen = await call<Player>('/api/quests/seen', { cookie });
    expect([seen.status, seen.body]).toEqual([200, { ...body, quests: { ...body.quests, news: { count: 0, shards: 0 } } }]);
    expect((await me(cookie)).body).toEqual(seen.body);
    expect((await call('/api/quests/seen')).status).toBe(401);
  });

  it('are paid as soon as a level, a fusion or a soul finishes them', async () => {
    const { cookie } = await join('Hana');
    await strengthenAll();
    await query('UPDATE players SET rank = 9, experience = 259');
    await query("INSERT INTO dragons (player, dragon, rank, spares) SELECT id, 'suigin', 9, 1 FROM players");
    await query("UPDATE souls SET soul = 'force'");
    for (let i = 0; i < 8; i++) await query("INSERT INTO souls (player, soul, gained_at) SELECT id, 'mist', 1 FROM players");
    await query('INSERT INTO souls (player, gained_at) SELECT id, 1 FROM players');
    await openLadders();
    const outcome = await win(cookie);
    expect(outcome.quests).toEqual([{ id: 'rank-10', progress: 10, goal: 10, shards: 50, souls: 1 }]);
    expect(outcome.player).toMatchObject({ rank: 10, shards: outcome.shards + 50, sealed: 2 + Number(outcome.soul) });
    const { body: fused } = await call<Player>('/api/fusions', { cookie, body: { dragon: 'suigin' } });
    expect(fused).toMatchObject({ shards: outcome.player.shards + 75, quests: { done: ['lesson-1', 'rank-10', 'epic-1'] } });
    const { body: opened } = await call<Opening>('/api/souls/open', { cookie, body: { id: crypto.randomUUID(), count: 1 } });
    expect(opened.player).toMatchObject({ shards: fused.shards + 50, quests: { done: ['lesson-1', 'rank-10', 'epic-1', 'souls-10'], news: { count: 3, shards: 175 } } });
  });

  it('count the wandering bosses as well as the dens', async () => {
    const { cookie } = await join('Hana');
    await strengthenAll();
    await query("INSERT INTO events (player, q, r, event) SELECT id, 1, 0, 'wanderer' FROM players");
    await openLadders();
    await me(cookie);
    const { quests: steps } = await win(cookie, FIRST, starterIds, 'wanderer');
    expect(steps).toEqual([{ id: 'boss-forest', progress: 1, goal: 1, shards: 50, souls: 0 }]);
  });

  it('do not count a wandering boss that was not beaten', async () => {
    const { cookie } = await join('Hana');
    await query("INSERT INTO events (player, q, r, event) SELECT id, 1, 0, 'wanderer' FROM players");
    await openLadders();
    const { body: ticket } = await startBattle(cookie, FIRST, { event: 'wanderer' });
    await finishBattle(cookie, ticket.id, []);
    await query('DELETE FROM events');
    await strengthenAll();
    await win(cookie);
    expect((await me(cookie)).body.quests.feats).toMatchObject({ bosses: [], hunts: 0, events: 0 });
  });

  it('count the cards, the events and the challenges won, whatever happens to the battles', async () => {
    const { cookie } = await join('Hana');
    await strengthenAll();
    await query("INSERT INTO events (player, q, r, event) SELECT id, 1, 0, 'rain' FROM players");
    const { challenge } = await win(cookie, FIRST, starterIds, 'rain');
    const { challenge: next } = await win(cookie, SECOND);
    const challenges = Number(challenge) + Number(next);
    await query('DELETE FROM expeditions');
    await restartRealm();
    expect((await me(cookie)).body.quests.feats).toMatchObject({ won: 2, events: 1, challenges, hunts: 0, lands: { forest: 2 } });
  });

  it('find the events and the challenges of the victories won before they were counted', async () => {
    const { cookie } = await join('Hana');
    await strengthenAll();
    await query("INSERT INTO events (player, q, r, event) SELECT id, 1, 0, 'wanderer' FROM players");
    await win(cookie, FIRST, starterIds, 'wanderer');
    await win(cookie, SECOND);
    await discover([THIRD]);
    await query("UPDATE expeditions SET outcome = json_set(outcome, '$.challenge', json('true')) WHERE q = 0");
    await query('UPDATE victories SET won_event = NULL, won_challenge = NULL');
    await openLadders();
    await restartRealm();
    const { quests: log } = (await me(cookie)).body;
    expect(log.feats).toMatchObject({ won: 3, events: 1, hunts: 1, bosses: ['forest'] });
    expect(await query('SELECT q, r, won_event AS event, won_challenge AS challenge FROM victories WHERE q <> 1 ORDER BY q')).toEqual([{ ...THIRD, event: null, challenge: 0 }, { ...SECOND, event: null, challenge: 1 }]);
    expect(log.done).toEqual(['lesson-1', 'boss-forest', 'rank-10', 'rank-20', 'rank-30']);
  });

  it('all have a place in the book of a player who did everything', async () => {
    const { cookie } = await join('Hana');
    await query('UPDATE players SET rank = 60, shards = 0');
    for (const dragon of dragonIds) await query('INSERT OR REPLACE INTO dragons (player, dragon, rank, fusions) SELECT id, ?, 60, 5 FROM players', dragon);
    for (let i = 0; i < 50; i++) await query('INSERT INTO souls (player, soul, gained_at) SELECT id, ?, 1 FROM players', soulIds[i % soulIds.length]!);
    await query('DELETE FROM victories; DELETE FROM done_quests');
    await discover([...places, spiral(3 * 60 * 61 - 1)]);
    await query("UPDATE victories SET won_event = 'rain', won_challenge = 1");
    await query('INSERT INTO climbs (player, floor, won_at) SELECT players.id, value, 1 FROM players, json_each(?)', JSON.stringify([4, 8, 12, 16, 20]));
    const { body } = await me(cookie);
    expect([...body.quests.done].sort()).toEqual([...questIds].sort());
    expect(body.shards).toBe(quests.reduce((sum, { shards }) => sum + shards, 0));
  });
});
