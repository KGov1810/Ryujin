import { starterIds, tipIds } from '@ryujin/sim';
import type { LessonStep, TipId } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import type { Player, Summoning } from '../src/protocol.ts';
import { call, finishLessons, join, me, query, restartRealm, signUp, startBattle, startServer } from './harness.ts';

const take = (cookie: string, step: unknown) => call<Summoning>('/api/lesson', { cookie, body: { step } });
const hide = (cookie: string, tip: unknown) => call<Player>('/api/tips', { cookie, body: { tip } });

async function finishFrom(cookie: string, first: LessonStep) {
  for (let step = first; step < 2; step++) await take(cookie, step);
  return take(cookie, 2);
}

const finish = async (cookie: string): Promise<Player> => (await finishFrom(cookie, 0)).body.player;

startServer();

describe('the lessons', () => {
  it('give a first dragon, then two others, the same to everyone and at level 1', async () => {
    const { cookie } = await signUp('Hana');
    const first = await take(cookie, 0);
    expect(first.status).toBe(200);
    expect(first.body.draws).toEqual([{ dragon: 'okibi', fate: 'new', shards: 0, at: expect.any(Number) }]);
    expect(first.body.player).toMatchObject({ lesson: 1, team: ['okibi'], dragons: [{ id: 'okibi', rank: 1, experience: 0, fusions: 0, spares: 0 }], shards: 0 });
    const fought = await take(cookie, 1);
    expect(fought.body).toEqual({ draws: [], player: { ...first.body.player, lesson: 2 } });
    const last = await take(cookie, 2);
    expect(last.body.draws.map(({ dragon }) => dragon)).toEqual(['shizuku', 'hibana']);
    expect(last.body.player).toMatchObject({ lesson: null, team: starterIds, shards: 100, quests: { done: ['lesson-1'], news: { count: 1, shards: 100 } } });
    expect(last.body.player.dragons.map(({ id, rank }) => [id, rank])).toEqual(starterIds.map((id) => [id, 1]));
    expect((await me(cookie)).body).toEqual(last.body.player);
  });

  it('open the events, the quests and the battles once they are over', async () => {
    const { cookie } = await signUp('Hana');
    await take(cookie, 0);
    expect((await me(cookie)).body).toMatchObject({ events: [], quests: { daily: [], done: [] } });
    const player = await finish(cookie);
    expect(player.events).toHaveLength(2);
    expect(player.quests.daily).toHaveLength(3);
    for (const { id, dragon } of player.quests.daily) if (id === 'companion') expect(player.team).toContain(dragon);
    await query('DELETE FROM events');
    expect((await startBattle(cookie, undefined, { team: player.team })).status).toBe(201);
  });

  it('keep battles and summons for later, so that nobody waits for the last rare dragons', async () => {
    const { cookie } = await signUp('Hana');
    const { team } = (await take(cookie, 0)).body.player;
    await query('UPDATE players SET shards = 1000');
    expect((await startBattle(cookie, undefined, { team })).status).toBe(422);
    expect((await call('/api/summons', { cookie, body: { id: crypto.randomUUID(), count: 1 } })).status).toBe(422);
    expect((await me(cookie)).body).toMatchObject({ team, shards: 1000, lesson: 1 });
  });

  it('never draw twice for the same step, whatever the network does', async () => {
    const { cookie } = await signUp('Hana');
    const first = await take(cookie, 0);
    expect((await take(cookie, 0)).body).toEqual(first.body);
    await restartRealm();
    expect((await take(cookie, 0)).body).toEqual(first.body);
    await take(cookie, 1);
    const last = await take(cookie, 2);
    for (let i = 0; i < 3; i++) expect((await take(cookie, 2)).body).toEqual(last.body);
    expect((await take(cookie, 0)).body.draws).toEqual(first.body.draws);
    expect((await me(cookie)).body).toEqual(last.body.player);
    expect(await query('SELECT dragon FROM draws')).toHaveLength(3);
  });

  it('cannot be taken ahead of time, nor with anything else than a step', async () => {
    const { cookie } = await signUp('Hana');
    for (const step of [1, 2, 3, -1, 0.5, '0', null, undefined, 'length']) expect((await take(cookie, step)).body.error, String(step)).toBe('request');
    expect((await me(cookie)).body).toMatchObject({ lesson: 0, dragons: [] });
    expect((await call('/api/lesson', { body: { step: 0 } })).status).toBe(401);
  });

  it('give nothing more to a player who was there before them', async () => {
    const { cookie } = await join('Hana');
    const { body } = await me(cookie);
    expect(body).toMatchObject({ lesson: null, tips: [], team: starterIds });
    for (const step of [0, 1, 2]) expect((await take(cookie, step)).body).toEqual({ player: body, draws: [] });
  });

  it('are paid as done to a player who was there before them', async () => {
    const { cookie } = await signUp('Hana');
    await finishLessons();
    expect((await me(cookie)).body).toMatchObject({ shards: 100, quests: { done: ['lesson-1'] } });
  });

  it('go on with a first dragon drawn at random by an older version', async () => {
    const { cookie } = await signUp('Hana');
    await take(cookie, 0);
    await query("UPDATE dragons SET dragon = 'hibana'");
    const { body } = await finishFrom(cookie, 1);
    expect(body.player).toMatchObject({ lesson: null, team: ['hibana', 'okibi', 'shizuku'] });
  });

  it('leave with their player', async () => {
    const { cookie } = await signUp('Hana');
    await take(cookie, 0);
    await call('/api/me', { method: 'DELETE', cookie });
    expect(await query('SELECT dragon FROM draws')).toEqual([]);
  });
});

describe('the tips', () => {
  it('wait for a new player, and leave one by one', async () => {
    const { cookie } = await signUp('Hana');
    const left: TipId[] = [...tipIds];
    expect((await finish(cookie)).tips).toEqual(left);
    while (left.length > 0) {
      const tip = left.pop()!;
      expect((await hide(cookie, tip)).body.tips).toEqual(left);
      expect((await hide(cookie, tip)).body.tips).toEqual(left);
    }
    expect((await me(cookie)).body.tips).toEqual([]);
  });

  it('are refused when they do not exist', async () => {
    const { cookie } = await signUp('Hana');
    for (const tip of ['nope', 1, null, undefined]) expect((await hide(cookie, tip)).body.error).toBe('request');
    expect((await call('/api/tips', { body: { tip: 'play' } })).status).toBe(401);
  });
});
