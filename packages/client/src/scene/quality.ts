const SLOW_FRAME = 1 / 40;
const HIDDEN_TAB = 0.25;
const SMOOTHING_SECONDS = 0.6;
const SETTLING_SECONDS = 2;
const STEP = 0.35;

interface Trial {
  ratio: number;
  frame: number;
}

export class Quality {
  ratio: number;
  private averageFrame = 1 / 60;
  private tolerated = SLOW_FRAME;
  private settling = SETTLING_SECONDS;
  private suspected = false;
  private trial: Trial | undefined;

  constructor(ratio: number) {
    this.ratio = ratio;
  }

  get framesPerSecond(): number {
    return Math.round(1 / this.averageFrame);
  }

  update(elapsed: number): boolean {
    if (elapsed > HIDDEN_TAB) return false;
    this.averageFrame += (elapsed - this.averageFrame) * (elapsed / SMOOTHING_SECONDS);
    if (this.settling > 0) {
      this.settling -= elapsed;
      return false;
    }
    if (this.averageFrame <= SLOW_FRAME) this.tolerated = SLOW_FRAME;
    if (this.averageFrame <= this.tolerated) {
      this.suspected = false;
      this.trial = undefined;
      return false;
    }
    if (!this.trial && this.ratio <= 1) return false;
    if (!this.trial && !this.suspected) {
      this.suspected = true;
      this.settling = SETTLING_SECONDS;
      return false;
    }
    this.trial ??= { ratio: this.ratio, frame: this.averageFrame };
    return this.ratio > 1 ? this.change(Math.max(1, this.ratio - STEP)) : this.conclude(this.trial);
  }

  private conclude(trial: Trial): boolean {
    this.trial = undefined;
    this.suspected = false;
    if (this.averageFrame < trial.frame * 0.9) return false;
    this.tolerated = this.averageFrame * 1.25;
    return this.change(trial.ratio);
  }

  private change(ratio: number): boolean {
    this.ratio = ratio;
    this.settling = SETTLING_SECONDS;
    return true;
  }
}
