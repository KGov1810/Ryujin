import { CONSOLATION_SHARDS, experienceFor, MAX_RANK, prizeIds, prizes, starterIds } from '@ryujin/sim';
import type { PrizeId } from '@ryujin/sim';
import { describe, expect, it } from 'vitest';
import type { Player, Spin } from '../src/protocol.ts';
import { call, join, me, query, signUp, startServer } from './harness.ts';

const passMidnight = () => query('UPDATE players SET wheel_day = wheel_day - 1');
const spin = (cookie: string) => call<Player>('/api/wheel', { cookie });
const spinOf = ({ wheel }: Player): Spin => wheel!.spin!;

async function spinUntil(cookie: string, wanted: PrizeId): Promise<{ before: Player; after: Player }> {
  for (let day = 0; day < 600; day++) {
    await query('UPDATE players SET wheel_spins = 0');
    const before = (await me(cookie)).body;
    const after = (await spin(cookie)).body;
    await passMidnight();
    if (spinOf(after).prize === wanted) return { before, after };
  }
  throw new Error(`The wheel never gave ${wanted}`);
}

startServer();

describe('the wheel of the day', () => {
  it('waits for a new player, and hides during the lesson', async () => {
    const { cookie } = await signUp('Hana');
    expect((await me(cookie)).body).not.toHaveProperty('wheel');
    expect((await spin(cookie)).status).toBe(422);
    const sora = await join('Sora');
    expect((await me(sora.cookie)).body.wheel).toEqual({ day: expect.any(Number), spins: 0, spin: null });
  });

  it('turns once a day, and tells the same prize until midnight', async () => {
    const { cookie } = await join('Hana');
    const first = (await spin(cookie)).body;
    expect(first.wheel).toMatchObject({ spins: 1, spin: { prize: expect.toBeOneOf([...prizeIds]) } });
    for (let i = 0; i < 4; i++) {
      const again = (await spin(cookie)).body;
      expect(again.wheel).toEqual(first.wheel);
      expect([again.shards, again.sealed, again.experience, again.dragons]).toEqual([first.shards, first.sealed, first.experience, first.dragons]);
    }
    await passMidnight();
    expect((await me(cookie)).body.wheel).toMatchObject({ spins: 1, spin: null });
    expect((await spin(cookie)).body.wheel).toMatchObject({ spins: 2 });
  });

  it('two taps at once pay one prize only', async () => {
    const { cookie } = await join('Hana');
    const [one, other] = await Promise.all([spin(cookie), spin(cookie)]);
    expect(one.body.wheel).toEqual(other.body.wheel);
    expect((await me(cookie)).body.wheel!.spins).toBe(1);
  });

  it('needs an account', async () => {
    expect((await spin('')).status).toBe(401);
  });

  it('pays the shards it shows', async () => {
    const { cookie } = await join('Hana');
    for (const prize of ['shards-10', 'shards-15', 'shards-25', 'shards-50'] as const) {
      const { before, after } = await spinUntil(cookie, prize);
      expect(after.shards - before.shards).toBe(prizes[prize].shards);
      expect(spinOf(after)).toEqual({ prize, shards: prizes[prize].shards, experience: 0, draws: [], isSoulGifted: false });
    }
  });

  it('gives a sealed soul', async () => {
    const { cookie } = await join('Hana');
    const { before, after } = await spinUntil(cookie, 'soul');
    expect(after.sealed - before.sealed).toBe(1);
    expect(after.shards).toBe(before.shards);
  });

  it('summons a dragon for free, kept in the history', async () => {
    const { cookie } = await join('Hana');
    const { before, after } = await spinUntil(cookie, 'summon');
    const [draw] = spinOf(after).draws;
    expect(spinOf(after).draws).toHaveLength(1);
    expect(after.shards - before.shards).toBe(draw!.shards);
    expect(after.dragons.map(({ id }) => id)).toContain(draw!.dragon);
    expect((await call<{ last: unknown[] }>('/api/summons', { method: 'GET', cookie })).body.last[0]).toEqual(draw);
  });

  it('trains the player and the team like one more victory', async () => {
    const { cookie } = await join('Hana');
    await query("INSERT OR IGNORE INTO dragons (player, dragon) SELECT id, 'sango' FROM players");
    const { before, after } = await spinUntil(cookie, 'experience');
    expect(spinOf(after)).toMatchObject({ shards: 0, experience: experienceFor(before.rank) });
    const progressOf = ({ dragons }: Player, dragon: string): number => dragons.filter(({ id }) => id === dragon).reduce((sum, { rank, experience }) => sum + rank * 10_000 + experience, 0);
    expect(after.rank * 10_000 + after.experience).toBeGreaterThan(before.rank * 10_000 + before.experience);
    expect(progressOf(after, starterIds[0]!)).toBeGreaterThan(progressOf(before, starterIds[0]!));
    expect(progressOf(after, 'sango')).toBe(progressOf(before, 'sango'));
  });

  it('gives shards instead when nobody can grow any more', async () => {
    const { cookie } = await join('Hana');
    await query('UPDATE players SET rank = ?, experience = 0', MAX_RANK);
    await query('UPDATE dragons SET rank = ?, experience = 0', MAX_RANK);
    const { before, after } = await spinUntil(cookie, 'experience');
    expect(spinOf(after)).toMatchObject({ shards: CONSOLATION_SHARDS, experience: 0 });
    expect(after.shards - before.shards).toBe(CONSOLATION_SHARDS);
  });

  it('offers a soul on every seventh spin, even after days away', async () => {
    const { cookie } = await join('Hana');
    const gifts: number[] = [];
    for (let day = 1; day <= 15; day++) {
      const before = (await me(cookie)).body;
      const after = (await spin(cookie)).body;
      const { prize, isSoulGifted } = spinOf(after);
      if (isSoulGifted) gifts.push(after.wheel!.spins);
      expect(after.sealed - before.sealed).toBe(Number(isSoulGifted) + Number(prize === 'soul'));
      await query('UPDATE players SET wheel_day = wheel_day - ?', 1 + (day % 3));
    }
    expect(gifts).toEqual([7, 14]);
  });
});
