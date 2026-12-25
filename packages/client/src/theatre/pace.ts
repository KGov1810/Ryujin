const FRAME = 1000 / 60;

export class Pace {
  private readonly draw: (now: number) => void;
  private isRunning = false;
  private isTimed = false;
  private turn = 0;
  private due = 0;

  constructor(draw: (now: number) => void) {
    this.draw = draw;
  }

  run(): void {
    if (this.isRunning) return;
    this.isRunning = true;
    this.due = performance.now();
    this.next();
  }

  rest(): void {
    this.isRunning = false;
    this.turn += 1;
  }

  followClock(): void {
    this.isTimed = true;
  }

  private next(): void {
    const { turn } = this;
    const play = (now: number): void => {
      if (turn !== this.turn) return;
      this.next();
      this.draw(now);
    };
    if (!this.isTimed) {
      requestAnimationFrame(play);
      return;
    }
    const now = performance.now();
    this.due = Math.max(this.due + FRAME, now);
    setTimeout(() => play(performance.now()), this.due - now);
  }
}
