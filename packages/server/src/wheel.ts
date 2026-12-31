import { CONSOLATION_SHARDS, drawPrize, experienceFor, isSoulGifted, MAX_RANK, prizes } from '@ryujin/sim';
import { dayOf } from './calendar.ts';
import type { Players } from './players.ts';
import type { Player, Spin, Wheel } from './protocol.ts';
import type { Row } from './schema.ts';
import { randomBelow } from './secrets.ts';
import { giveSealedSoul } from './souls.ts';
import type { Summons } from './summons.ts';

interface WheelRow extends Row {
  day: number | null;
  spins: number;
  spin: string | null;
}

const summonOf = (day: number): string => `wheel-${day}`;

export function wheelOf(sql: SqlStorage, player: string): Wheel {
  const today = dayOf(Date.now());
  const { day, spins, spin } = sql.exec<WheelRow>('SELECT wheel_day AS day, wheel_spins AS spins, wheel_spin AS spin FROM players WHERE id = ?', player).one();
  return { day: today, spins, spin: day === today && spin ? (JSON.parse(spin) as Spin) : null };
}

export class FortuneWheel {
  private readonly storage: DurableObjectStorage;
  private readonly sql: SqlStorage;
  private readonly players: Players;
  private readonly summons: Summons;

  constructor(storage: DurableObjectStorage, players: Players, summons: Summons) {
    this.storage = storage;
    this.sql = storage.sql;
    this.players = players;
    this.summons = summons;
  }

  spin(player: string): Player {
    this.players.assertTaught(player);
    return this.storage.transactionSync(() => {
      const { day, spins, spin } = wheelOf(this.sql, player);
      if (!spin) this.turn(player, day, spins + 1);
      return this.players.find(player);
    });
  }

  private turn(player: string, day: number, spins: number): void {
    const spin = { ...this.pay(player, day), isSoulGifted: isSoulGifted(spins) };
    if (spin.isSoulGifted) giveSealedSoul(this.sql, player);
    this.sql.exec('UPDATE players SET wheel_day = ?, wheel_spins = ?, wheel_spin = ? WHERE id = ?', day, spins, JSON.stringify(spin), player);
  }

  private pay(player: string, day: number): Omit<Spin, 'isSoulGifted'> {
    const prize = drawPrize(randomBelow);
    const spin = { prize, shards: prizes[prize].shards, experience: 0, draws: [] };
    if (prize === 'soul') giveSealedSoul(this.sql, player);
    if (prize === 'summon') return { ...spin, draws: this.summons.offer(player, summonOf(day)) };
    if (prize === 'experience') return { ...spin, ...this.train(player) };
    this.sql.exec('UPDATE players SET shards = shards + ? WHERE id = ?', spin.shards, player);
    return spin;
  }

  private train(player: string): Pick<Spin, 'shards' | 'experience'> {
    const { rank, team, dragons, souls } = this.players.find(player);
    const trained = dragons.filter(({ id }) => team.includes(id));
    const canGrow = rank < MAX_RANK || trained.some((dragon) => dragon.rank < MAX_RANK);
    const gain = canGrow ? { shards: 0, experience: experienceFor(rank) } : { shards: CONSOLATION_SHARDS, experience: 0 };
    this.players.earn(player, {
      ranks: Object.fromEntries(trained.map((dragon) => [dragon.id, dragon.rank])),
      souls: Object.fromEntries(souls.flatMap(({ dragon, soul }) => (dragon && team.includes(dragon) ? [[dragon, soul]] : []))),
    }, gain);
    return gain;
  }
}
