const SILENCE = 15_000;
const ORDER_PACE = 200;
const LONGEST_RUSH = 6000;

export class Presence {
  private readonly heard = new Map<string, number>();

  hear(player: string, now: number): void {
    this.heard.set(player, now);
  }

  callOver(players: readonly string[], now: number): void {
    for (const player of players) this.hear(player, now);
  }

  missing(players: readonly string[], now: number): string[] {
    this.callOver(players.filter((player) => !this.heard.has(player)), now);
    return players.filter((player) => now - this.heard.get(player)! > SILENCE);
  }
}

export class Patience {
  private readonly busyUntil = new Map<string, number>();

  allows(player: string, now: number): boolean {
    const until = Math.max(this.busyUntil.get(player) ?? 0, now);
    if (until >= now + LONGEST_RUSH) return false;
    this.busyUntil.set(player, until + ORDER_PACE);
    return true;
  }
}
