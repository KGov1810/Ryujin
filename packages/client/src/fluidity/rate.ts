export class Rate {
  private readonly report: (framesPerSecond: number) => void;
  private frames = 0;
  private since: number | undefined;

  constructor(report: (framesPerSecond: number) => void) {
    this.report = report;
  }

  count(now: number): void {
    if (this.since === undefined) {
      this.since = now;
      return;
    }
    this.frames += 1;
    if (now - this.since < 1000) return;
    this.report(Math.round((this.frames * 1000) / (now - this.since)));
    this.frames = 0;
    this.since = now;
  }
}
