import { createBattle, fighterIds, floorLevel, MAX_COMMANDS, parseCommand, seatOf, step } from '@ryujin/sim';
import type { Battle, Command, Crew, Fighter, Seat } from '@ryujin/sim';
import type { LiveOrder } from './protocol.ts';

export const MARK_EVERY = 100;

const PATIENCE = 20;
const KEPT_MARKS = 40;

export interface Fight {
  id: string;
  floor: number;
  seed: number;
  crew: Crew;
  names: string[];
  rules: string;
}

const isFighter = (value: unknown): value is Fighter => fighterIds.some((id) => id === value);

export class Arena {
  readonly battle: Battle;
  readonly orders: LiveOrder[];
  private waiting: Pick<LiveOrder, 'command' | 'seat'>[] = [];
  private readonly spared = new Map<Seat, number>();
  private readonly marks = new Map<number, number>();

  constructor({ floor, seed, crew, names }: Fight, orders: LiveOrder[] = [], until = 0) {
    this.battle = createBattle(floorLevel(floor, names.length), seed, crew.ranks, crew.fusions, crew.souls);
    this.orders = [];
    let next = 0;
    while (this.battle.tick < until && this.isRunning) {
      while (orders[next]?.tick === this.battle.tick) this.waiting.push(orders[next++]!);
      this.advance(1);
    }
  }

  get isRunning(): boolean {
    return this.battle.status === 'running';
  }

  hear(seat: Seat, value: unknown): void {
    const command = parseCommand(value, isFighter);
    if (!command || !this.isAllowed(seat, command) || !this.isPatient(seat)) return;
    this.waiting.push({ command, seat });
  }

  call(seat: Seat): void {
    if (this.hasRoom && !this.waiting.some(({ command }) => command.type === 'call')) this.waiting.push({ command: { type: 'call' }, seat });
  }

  advance(ticks: number): LiveOrder[] {
    const added = this.waiting.splice(0).map(({ command, seat }) => ({ tick: this.battle.tick, command, seat }));
    this.orders.push(...added);
    for (let i = 0; i < ticks && this.isRunning; i++) {
      step(this.battle, i === 0 ? added.map(({ command }) => command) : []);
      if (this.battle.tick % MARK_EVERY === 0) this.remember();
    }
    return added;
  }

  agrees(tick: unknown, fingerprint: unknown): boolean {
    const kept = this.marks.get(tick as number);
    return kept === undefined || kept === fingerprint;
  }

  private get hasRoom(): boolean {
    return this.orders.length + this.waiting.length < MAX_COMMANDS;
  }

  private isAllowed(seat: Seat, command: Command): boolean {
    if (!this.hasRoom || command.type === 'call') return false;
    return this.battle.ranks[command.dragon] !== undefined && (command.type === 'free' || seatOf(command.dragon) === seat);
  }

  private isPatient(seat: Seat): boolean {
    const { tick } = this.battle;
    const busyUntil = Math.max(this.spared.get(seat) ?? 0, tick - PATIENCE);
    if (busyUntil >= tick + PATIENCE) return false;
    this.spared.set(seat, busyUntil + 2);
    return true;
  }

  private remember(): void {
    this.marks.set(this.battle.tick, this.battle.fingerprint);
    if (this.marks.size > KEPT_MARKS) this.marks.delete(this.marks.keys().next().value!);
  }
}
