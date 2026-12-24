import { describeCard, experienceToNext, levelOf, MAX_OPENINGS, recycledShards, replay, soulIds, souls, spiral, withBonus } from '@ryujin/sim';
import type { DragonId, SoulId } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import type { Opening, OwnedSoul, Player } from '../src/protocol.ts';
import { call, finishBattle, FIRST, join, me, query, startBattle, startServer, win, winningRecording } from './harness.ts';

const REQUEST = [422, { error: 'request' }];
const REFUSED = [409, { error: 'soul' }];

const open = (cookie: string, count: unknown = 1, id: unknown = crypto.randomUUID()) => call<Opening>('/api/souls/open', { cookie, body: { id, count } });
const wear = (cookie: string, dragon: unknown, soul: unknown) => call<Player>('/api/souls/wear', { cookie, body: { dragon, soul } });
const recycle = (cookie: string, soul: unknown) => call<Player>('/api/souls/recycle', { cookie, body: { soul } });
const wornBy = ({ souls: owned }: Player, dragon: DragonId): OwnedSoul | undefined => owned.find((soul) => soul.dragon === dragon);

const giveSealed = (count: number, name = 'Hana') =>
  Promise.all(Array.from({ length: count }, () => query('INSERT INTO souls (player, gained_at) SELECT id, 1 FROM players WHERE name = ?', name)));

async function giveOpened(soul: SoulId, name = 'Hana', dragon: DragonId | null = null): Promise<number> {
  const [row] = await query<{ id: number }>('INSERT INTO souls (player, soul, dragon, opening, gained_at) SELECT id, ?, ?, ?, 1 FROM players WHERE name = ? RETURNING id', soul, dragon, 'test', name);
  return row!.id;
}

startServer();

describe('sealed souls', () => {
  it('offers one to every new player, and only one', async () => {
    const { cookie, body } = await join('Hana');
    expect(body.player).toMatchObject({ sealed: 1, souls: [] });
    const { body: other } = await join('Sora');
    expect(other.player).toMatchObject({ sealed: 1, souls: [] });
    expect((await me(cookie)).body).toMatchObject({ sealed: 1, souls: [] });
  });

  it('adds one for each victory that announces it, and only then', async () => {
    const { cookie } = await join('Hana');
    await query('UPDATE players SET rank = 60');
    await query('UPDATE dragons SET rank = 60');
    let sealed = 1;
    for (let index = 0; index < 30; index++) {
      const { won, soul, player } = await win(cookie, spiral(index));
      expect(won).toBe(true);
      sealed += soul ? 1 : 0;
      expect(player.sealed).toBe(sealed);
    }
    expect((await me(cookie)).body.sealed).toBe(sealed);
  }, 120_000);

  it('gives nothing for a defeat, a card already won or a result sent again', async () => {
    const { cookie } = await join('Hana');
    const { body: lost } = await startBattle(cookie);
    expect((await finishBattle(cookie, lost.id, [])).body).toMatchObject({ won: false, soul: false, player: { sealed: 1 } });
    const [first, second] = [(await startBattle(cookie)).body, (await startBattle(cookie)).body];
    const outcome = (await finishBattle(cookie, first.id, winningRecording(first))).body;
    expect((await finishBattle(cookie, first.id, winningRecording(first))).body).toEqual(outcome);
    expect((await finishBattle(cookie, second.id, winningRecording(second))).body).toMatchObject({ won: true, soul: false, experience: 0, player: { sealed: outcome.player.sealed } });
  });

  it('describes a result written before the souls existed', async () => {
    const { cookie } = await join('Hana');
    const { body: ticket } = await startBattle(cookie);
    const old = { won: true, experience: 40, shards: 12, challenge: true };
    await query('UPDATE expeditions SET outcome = ?', JSON.stringify(old));
    expect((await finishBattle(cookie, ticket.id, [])).body).toMatchObject({ ...old, soul: false });
  });
});

describe('opening', () => {
  it('turns sealed souls into real ones, oldest first', async () => {
    const { cookie } = await join('Hana');
    await giveSealed(4);
    const ids = (await query<{ id: number }>('SELECT id FROM souls ORDER BY id')).map(({ id }) => id);
    const { status, body } = await open(cookie, 3);
    expect(status).toBe(200);
    expect(body.souls.map(({ id }) => id)).toEqual(ids.slice(0, 3));
    for (const { soul, dragon } of body.souls) expect([soulIds.includes(soul), dragon]).toEqual([true, null]);
    expect(body.player).toMatchObject({ sealed: 2, souls: body.souls });
    expect((await me(cookie)).body).toEqual(body.player);
  });

  it('opens once when the same request is sent again', async () => {
    const { cookie } = await join('Hana');
    await giveSealed(3);
    const id = crypto.randomUUID();
    const answers = await Promise.all(Array.from({ length: 4 }, () => open(cookie, 2, id)));
    for (const { status, body } of answers) expect([status, body]).toEqual([200, answers[0]!.body]);
    expect((await open(cookie, 2, id)).body).toEqual(answers[0]!.body);
    expect((await me(cookie)).body.sealed).toBe(2);
  });

  it('opens nothing more when the souls of the request were recycled meanwhile', async () => {
    const { cookie } = await join('Hana');
    await giveSealed(1);
    const id = crypto.randomUUID();
    const { souls: opened } = (await open(cookie, 1, id)).body;
    await recycle(cookie, opened[0]!.id);
    const again = (await open(cookie, 1, id)).body;
    expect(again.souls).toEqual(opened);
    expect(again.player).toMatchObject({ sealed: 1, souls: [] });
  });

  it('refuses more than what is owned and changes nothing', async () => {
    const { cookie } = await join('Hana');
    await giveSealed(1);
    const before = (await me(cookie)).body;
    const refused = await open(cookie, 3);
    expect([refused.status, refused.body]).toEqual([409, { error: 'sealed' }]);
    expect((await me(cookie)).body).toEqual(before);
    const answers = await Promise.all([open(cookie, 2), open(cookie, 2)]);
    expect(answers.map(({ status }) => status).toSorted()).toEqual([200, 409]);
    expect((await me(cookie)).body).toMatchObject({ sealed: 0, souls: [{}, {}] });
  });

  it('keeps the requests and the sealed souls of each player apart', async () => {
    const [hana, sora] = [await join('Hana'), await join('Sora')];
    const id = crypto.randomUUID();
    const { body } = await open(hana.cookie, 1, id);
    expect((await me(sora.cookie)).body).toMatchObject({ sealed: 1, souls: [] });
    const own = (await open(sora.cookie, 1, id)).body;
    expect(own.souls[0]!.id).not.toBe(body.souls[0]!.id);
    expect((await me(hana.cookie)).body).toEqual(body.player);
  });

  it('refuses a request that is not exactly right', async () => {
    const { cookie } = await join('Hana');
    await giveSealed(20);
    const id = crypto.randomUUID();
    const wrong: [unknown, unknown][] = [[0, id], [-1, id], [1.5, id], [MAX_OPENINGS + 1, id], ['1', id], [[1], id], [null, id], [1, 12], [1, null], [1, id.toUpperCase()], [1, `${id}\n`]];
    for (const [count, number] of wrong) {
      const { status, body } = await open(cookie, count, number);
      expect([status, body], JSON.stringify([count, number])).toEqual(REQUEST);
    }
    expect((await open(cookie, MAX_OPENINGS)).body.souls).toHaveLength(MAX_OPENINGS);
  });
});

describe('wearing', () => {
  it('puts a soul on a dragon, moves it and takes it off', async () => {
    const { cookie } = await join('Hana');
    const [force, fury] = [await giveOpened('force'), await giveOpened('fury')];
    expect(wornBy((await wear(cookie, 'okibi', force)).body, 'okibi')).toEqual({ id: force, soul: 'force', dragon: 'okibi' });
    const swapped = (await wear(cookie, 'okibi', fury)).body;
    expect(swapped.souls).toEqual([{ id: force, soul: 'force', dragon: null }, { id: fury, soul: 'fury', dragon: 'okibi' }]);
    const moved = (await wear(cookie, 'shizuku', fury)).body;
    expect(moved.souls).toEqual([{ id: force, soul: 'force', dragon: null }, { id: fury, soul: 'fury', dragon: 'shizuku' }]);
    expect((await wear(cookie, 'shizuku', fury)).body).toEqual(moved);
    const bare = await wear(cookie, 'shizuku', null);
    expect([bare.status, wornBy(bare.body, 'shizuku')]).toEqual([200, undefined]);
    expect((await me(cookie)).body).toEqual(bare.body);
  });

  it('lets two dragons wear two souls of the same kind', async () => {
    const { cookie } = await join('Hana');
    const [one, two] = [await giveOpened('force'), await giveOpened('force')];
    await wear(cookie, 'okibi', one);
    const { body } = await wear(cookie, 'hibana', two);
    expect([wornBy(body, 'okibi')?.id, wornBy(body, 'hibana')?.id]).toEqual([one, two]);
  });

  it('leaves one soul on a dragon when several are given to it at once', async () => {
    const { cookie } = await join('Hana');
    const given = [await giveOpened('force'), await giveOpened('fury'), await giveOpened('twin')];
    const answers = await Promise.all(given.map((soul) => wear(cookie, 'okibi', soul)));
    expect(answers.map(({ status }) => status)).toEqual([200, 200, 200]);
    expect((await me(cookie)).body.souls.filter(({ dragon }) => dragon === 'okibi')).toHaveLength(1);
  });

  it('refuses a soul or a dragon that the player cannot use, and changes nothing', async () => {
    const [hana] = [await join('Hana'), await join('Sora')];
    const [own, foreign, recycled] = [await giveOpened('force'), await giveOpened('ryujin', 'Sora'), await giveOpened('mist')];
    await recycle(hana.cookie, recycled);
    await wear(hana.cookie, 'okibi', own);
    const [sealed] = await query<{ id: number }>('SELECT id FROM souls WHERE soul IS NULL ORDER BY id');
    const before = (await me(hana.cookie)).body;
    for (const [dragon, soul] of [['okibi', foreign], ['okibi', recycled], ['okibi', sealed!.id], ['okibi', 9999], ['kurayami', own]] as const) {
      const { status, body } = await wear(hana.cookie, dragon, soul);
      expect([status, body], `${dragon} ${soul}`).toEqual(REFUSED);
    }
    expect((await me(hana.cookie)).body).toEqual(before);
  });

  it('refuses a soul that does nothing for the dragon', async () => {
    const { cookie } = await join('Hana');
    await query("INSERT INTO dragons (player, dragon) SELECT id, 'kurayami' FROM players");
    const spyglass = await giveOpened('spyglass');
    const { status, body } = await wear(cookie, 'kurayami', spyglass);
    expect([status, body]).toEqual(REFUSED);
    expect((await wear(cookie, 'okibi', spyglass)).status).toBe(200);
  });

  it('refuses a request that is not exactly right', async () => {
    const { cookie } = await join('Hana');
    const force = await giveOpened('force');
    for (const [dragon, soul] of [['smaug', force], [null, force], [['okibi'], force], ['okibi', undefined], ['okibi', String(force)], ['okibi', 1.5], ['okibi', [force]]]) {
      const { status, body } = await wear(cookie, dragon, soul);
      expect([status, body], JSON.stringify([dragon, soul])).toEqual(REQUEST);
    }
  });
});

describe('recycling', () => {
  it.each(['force', 'huntress', 'fury', 'twin', 'ryujin'] as const)('gives the shards of the rarity for %s, once', async (soul) => {
    const { cookie } = await join('Hana');
    const id = await giveOpened(soul);
    const answers = [await recycle(cookie, id), await recycle(cookie, id)];
    for (const { status, body } of answers) expect([status, body.shards, body.souls]).toEqual([200, recycledShards[souls[soul].rarity], []]);
  });

  it('refuses a worn, sealed, unknown or foreign soul', async () => {
    const [hana] = [await join('Hana'), await join('Sora')];
    const [worn, foreign] = [await giveOpened('force', 'Hana', 'okibi'), await giveOpened('ryujin', 'Sora')];
    const [sealed] = await query<{ id: number }>('SELECT id FROM souls WHERE soul IS NULL ORDER BY id');
    const before = (await me(hana.cookie)).body;
    for (const soul of [worn, foreign, sealed!.id, 9999]) {
      const { status, body } = await recycle(hana.cookie, soul);
      expect([status, body], String(soul)).toEqual(REFUSED);
    }
    for (const soul of [null, '1', 1.5, [worn]]) {
      const { status, body } = await recycle(hana.cookie, soul);
      expect([status, body], JSON.stringify(soul)).toEqual(REQUEST);
    }
    expect((await me(hana.cookie)).body).toEqual(before);
  });
});

describe('battles with souls', () => {
  it('lends the souls of the team only, and judges the battle with them', async () => {
    const { cookie } = await join('Hana');
    const [ryujin] = [await giveOpened('ryujin'), await giveOpened('force', 'Hana', 'hibana')];
    await wear(cookie, 'okibi', ryujin);
    const { body: ticket } = await startBattle(cookie, FIRST, { team: ['okibi', 'shizuku'] });
    expect(ticket.souls).toEqual({ okibi: 'ryujin' });
    await wear(cookie, 'okibi', null);
    await recycle(cookie, ryujin);
    const level = levelOf(describeCard(FIRST));
    const recording = winningRecording(ticket, (candidate) => replay(level, ticket.seed, ticket.ranks, candidate, ticket.fusions).status !== 'won');
    expect((await finishBattle(cookie, ticket.id, recording)).body.won).toBe(true);
  });

  it('teaches faster the dragon that wears wisdom', async () => {
    const { cookie } = await join('Hana');
    await query('UPDATE players SET rank = 9');
    await query('UPDATE dragons SET rank = 9');
    await giveOpened('wisdom', 'Hana', 'shizuku');
    const { experience, player } = await win(cookie);
    const gains = Object.fromEntries(player.dragons.map((dragon) => [dragon.id, dragon.experience]));
    expect(withBonus(experience, 50)).toBeLessThan(experienceToNext(9));
    expect(gains).toEqual({ okibi: experience, shizuku: withBonus(experience, 50), hibana: experience });
  });
});

describe('leaving', () => {
  it('erases the souls of the player and nothing about the others', async () => {
    const [hana] = [await join('Hana'), await join('Sora')];
    await giveOpened('force', 'Hana', 'okibi');
    await giveOpened('fury', 'Sora', 'okibi');
    await call('/api/me', { method: 'DELETE', cookie: hana.cookie });
    expect(await query('SELECT name, soul FROM souls JOIN players ON players.id = souls.player ORDER BY souls.id')).toEqual([{ name: 'Sora', soul: null }, { name: 'Sora', soul: 'fury' }]);
  });
});

describe('access', () => {
  it('asks for a session', async () => {
    for (const path of ['open', 'wear', 'recycle']) {
      const { status, body } = await call(`/api/souls/${path}`, { body: {} });
      expect([status, body], path).toEqual([401, { error: 'signed-out' }]);
    }
  });
});
