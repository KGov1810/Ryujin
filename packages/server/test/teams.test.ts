import { describeCard, experienceToNext, levelOf, replay, rewardOf, starterIds } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import type { Player } from '../src/protocol.ts';
import { finishBattle, FIRST, join, me, query, startBattle, startServer, win, winningRecording } from './harness.ts';

const FUSED = { okibi: 5, shizuku: 5, hibana: 5 };
const HARD = { q: 5, r: 0 };
const hardLevel = levelOf(describeCard(HARD));

const lend = (dragon: string) => query('INSERT INTO dragons (player, dragon) SELECT id, ? FROM players', dragon);
const dragonOf = ({ dragons }: Player, id: string) => dragons.find((dragon) => dragon.id === id);

startServer();

describe('teams', () => {
  it('refuses a team that breaks the rules', async () => {
    const { cookie } = await join('Hana');
    await lend('sango');
    const refusals: [number, string, unknown][] = [
      [409, 'team', []],
      [409, 'team', ['okibi', 'okibi']],
      [409, 'team', ['okibi', 'kurayami']],
      [409, 'team', ['okibi', 'shizuku', 'hibana', 'sango']],
      [422, 'request', ['okibi', 'smaug']],
      [422, 'request', ['okibi', 3]],
      [422, 'request', 'okibi'],
      [422, 'request', { 0: 'okibi', length: 1 }],
      [422, 'request', null],
    ];
    for (const [status, error, team] of refusals) {
      const answer = await startBattle(cookie, FIRST, { team });
      expect([answer.status, answer.body], JSON.stringify(team)).toEqual([status, { error }]);
    }
    expect((await me(cookie)).body.team).toEqual(starterIds);
    expect(await query('SELECT id FROM expeditions')).toEqual([]);
  });

  it('refuses the dragon that only a friend owns', async () => {
    const { cookie } = await join('Hana');
    await lend('sango');
    const { cookie: other } = await join('Sora');
    expect((await startBattle(cookie, FIRST, { team: ['sango'] })).status).toBe(201);
    expect((await startBattle(other, FIRST, { team: ['sango'] })).body).toEqual({ error: 'team' });
  });

  it('opens a fourth place at rank ten', async () => {
    const { cookie } = await join('Hana');
    await lend('sango');
    const team = ['sango', ...starterIds];
    await query('UPDATE players SET rank = 9');
    expect((await startBattle(cookie, FIRST, { team })).status).toBe(409);
    await query('UPDATE players SET rank = 10');
    expect((await startBattle(cookie, FIRST, { team })).status).toBe(201);
  });

  it('lends the ranks and the fusions of the team only, and remembers it', async () => {
    const { cookie } = await join('Hana');
    await lend('sango');
    await query("UPDATE dragons SET rank = 4, fusions = 2 WHERE dragon = 'sango'");
    const team = ['sango', 'okibi'];
    const { status, body } = await startBattle(cookie, FIRST, { team });
    expect(status).toBe(201);
    expect(body).toMatchObject({ hex: FIRST });
    expect(body.ranks).toEqual({ okibi: 1, sango: 4 });
    expect(body.fusions).toEqual({ okibi: 0, sango: 2 });
    expect((await me(cookie)).body.team).toEqual(team);
    await startBattle(cookie, { q: 40, r: -3 }, { team: ['hibana'] });
    expect((await me(cookie)).body.team).toEqual(team);
  });

  it('judges a battle with the fusions of its start', async () => {
    const { cookie } = await join('Hana');
    await query('UPDATE dragons SET fusions = 5, spares = 0');
    const { body: ticket } = await startBattle(cookie);
    expect(ticket.fusions).toEqual(FUSED);
    await query('UPDATE dragons SET fusions = 0');
    const recording = winningRecording(ticket);
    const card = describeCard(FIRST);
    const reward = rewardOf(card, replay(levelOf(card), ticket.seed, ticket.ranks, recording, ticket.fusions));
    expect((await finishBattle(cookie, ticket.id, recording)).body).toMatchObject({ won: true, ...reward });
  });

  it('wins with its fusions a battle that is lost without them', async () => {
    const { cookie } = await join('Hana');
    await query('UPDATE dragons SET fusions = 5');
    await query('INSERT INTO victories (player, q, r, won_at) SELECT id, 4, 0, 1 FROM players');
    const { body: ticket } = await startBattle(cookie, HARD);
    const recording = winningRecording(ticket, (candidate) => replay(hardLevel, ticket.seed, ticket.ranks, candidate).status === 'lost');
    expect((await finishBattle(cookie, ticket.id, recording)).body.won).toBe(true);
  });

  it('ignores the dragons owned but left out of the team', async () => {
    const { cookie } = await join('Hana');
    await lend('sango');
    const { body: ticket } = await startBattle(cookie, FIRST, { team: ['sango'] });
    const before = (await me(cookie)).body;
    const recording = winningRecording({ ...ticket, ranks: { okibi: 1, shizuku: 1, hibana: 1 }, fusions: {} });
    const { status, body } = await finishBattle(cookie, ticket.id, recording);
    expect([status, body]).toEqual([200, { won: false, challenge: false, soul: false, experience: 0, shards: 0, event: null, quests: [], player: before }]);
  });

  it('teaches only the dragons that fought', async () => {
    const { cookie } = await join('Hana');
    await query('UPDATE players SET rank = 4');
    await query('UPDATE dragons SET rank = 4');
    const { won, experience, player } = await win(cookie, FIRST, ['okibi', 'hibana']);
    expect(won).toBe(true);
    expect(experience).toBeGreaterThan(0);
    expect(player.dragons.map((dragon) => [dragon.id, dragon.experience])).toEqual([['okibi', experience], ['shizuku', 0], ['hibana', experience]]);
  });

  it('keeps every dragon within three ranks of the player', async () => {
    const { cookie } = await join('Hana');
    await lend('sango');
    await query('UPDATE players SET rank = 4, experience = ?', experienceToNext(4) - 1);
    await query('UPDATE dragons SET rank = 4');
    await query("UPDATE dragons SET rank = 1, experience = 50 WHERE dragon = 'sango'");
    await query("UPDATE dragons SET rank = 2, experience = 50 WHERE dragon = 'shizuku'");
    const { player } = await win(cookie, FIRST, ['okibi', 'hibana']);
    expect(player.rank).toBe(5);
    expect(dragonOf(player, 'sango')).toMatchObject({ rank: 2, experience: 0 });
    expect(dragonOf(player, 'shizuku')).toMatchObject({ rank: 2, experience: 50 });
    expect(dragonOf(player, 'okibi')!.rank).toBeGreaterThanOrEqual(4);
  });
});
