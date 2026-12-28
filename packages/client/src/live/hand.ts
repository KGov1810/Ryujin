import { canCall, canPlace, canUnleash, costOf, energyOf, powerCostOf, seatOf } from '@ryujin/sim';
import type { Command, Fighter, Hex, PlacementCheck, PowerCheck, Seat } from '@ryujin/sim';
import type { Play } from '../theatre/play.ts';

const FORGOTTEN_AFTER = 40;

export type Hand = Pick<Play, 'place' | 'retreat' | 'unleash' | 'freeDragon' | 'callWave'>;

interface Asked {
  command: Command;
  cost: number;
  tick: number;
}

export class LiveHand implements Hand {
  private readonly game: Play;
  private readonly seat: Seat;
  private readonly send: (command: Command) => void;
  private asked: Asked[] = [];

  constructor(game: Play, seat: Seat, send: (command: Command) => void) {
    this.game = game;
    this.seat = seat;
    this.send = send;
  }

  place(dragon: Fighter, hex: Hex): PlacementCheck {
    const { battle } = this.game;
    const check = canPlace(battle, dragon, hex);
    if (check !== 'ok') return check;
    if (this.isAsked('place', dragon)) return 'placed';
    const cost = costOf(battle, dragon);
    if (this.left(dragon) < cost) return 'energy';
    this.game.promise(dragon, hex);
    this.ask({ type: 'place', dragon, hex }, cost);
    return check;
  }

  unleash(dragon: Fighter): PowerCheck {
    const { battle } = this.game;
    const check = canUnleash(battle, dragon);
    if (check !== 'ok') return check;
    if (this.isAsked('power', dragon)) return 'recharging';
    const cost = powerCostOf(battle, dragon);
    if (this.left(dragon) < cost) return 'energy';
    this.ask({ type: 'power', dragon }, cost);
    return check;
  }

  retreat(dragon: Fighter): void {
    if (seatOf(dragon) === this.seat && !this.isAsked('retreat', dragon)) this.ask({ type: 'retreat', dragon });
  }

  freeDragon(dragon: Fighter): boolean {
    if (!this.game.battle.dragons.some(({ id, held }) => id === dragon && held > 0)) return false;
    if (!this.isAsked('free', dragon)) this.ask({ type: 'free', dragon });
    return true;
  }

  callWave(): boolean {
    if (!canCall(this.game.battle) || this.isAsked('call')) return false;
    this.ask({ type: 'call' });
    return true;
  }

  private ask(command: Command, cost = 0): void {
    this.asked.push({ command, cost, tick: this.game.battle.tick });
    this.send(command);
  }

  private left(dragon: Fighter): number {
    this.forget();
    return energyOf(this.game.battle, dragon) - this.asked.reduce((sum, { cost }) => sum + cost, 0);
  }

  private isAsked(type: Command['type'], dragon?: Fighter): boolean {
    this.forget();
    return this.asked.some(({ command }) => command.type === type && (command.type === 'call' || command.dragon === dragon));
  }

  private forget(): void {
    const { battle } = this.game;
    this.asked = this.asked.filter(({ command, tick }) => battle.tick >= tick && battle.tick - tick < FORGOTTEN_AFTER && !(command.type === 'place' && battle.dragons.some(({ id }) => id === command.dragon)));
  }
}
