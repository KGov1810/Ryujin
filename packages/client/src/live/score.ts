import type { Command, Recording } from '@ryujin/sim';

const CUSHION = 3;
const FAR = 60;
const PULL = 0.1;
const SLOWEST = 0.5;
const FASTEST = 1.6;

export class Score {
  private orders: Recording = [];
  private next = 0;
  private known = 0;
  private speed = 1;

  hear(orders: Recording, until: number, speed: number): void {
    this.orders.push(...orders);
    this.known = until;
    this.speed = speed;
  }

  isKnown(tick: number): boolean {
    return tick < this.known;
  }

  commandsAt(tick: number): Command[] {
    const commands: Command[] = [];
    while (this.orders[this.next]?.tick === tick) commands.push(this.orders[this.next++]!.command);
    return commands;
  }

  paceAt(tick: number): number {
    const late = this.known - tick - CUSHION * this.speed;
    return this.speed * Math.min(FASTEST, Math.max(SLOWEST, 1 + late * PULL));
  }

  landing(tick: number): number | null {
    return this.known - tick > FAR * this.speed ? this.known - CUSHION * this.speed : null;
  }
}
