export const UNVEIL_SECONDS = 1.5;
const FIRE_SECONDS = 0.5;
const PAUSE = 0.3;

export function gainedSince(before: ReadonlySet<string> | null, after: ReadonlySet<string>): string[] {
  return before ? [...after].filter((key) => !before.has(key)) : [];
}

export class Unveil {
  readonly share = { value: 1 };
  private spent = UNVEIL_SECONDS;

  start(): void {
    this.spent = 0;
    this.share.value = 0;
  }

  update(elapsed: number, isStill: boolean): void {
    this.spent = isStill ? UNVEIL_SECONDS : Math.min(UNVEIL_SECONDS, this.spent + elapsed);
    const way = Math.max(0, (this.spent - PAUSE) / (UNVEIL_SECONDS - PAUSE));
    this.share.value = way * way * (3 - 2 * way);
  }

  get fire(): number {
    return Math.min(1, this.spent / FIRE_SECONDS);
  }

  get isOver(): boolean {
    return this.spent >= UNVEIL_SECONDS;
  }
}
