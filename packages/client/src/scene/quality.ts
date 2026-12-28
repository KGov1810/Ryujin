const SLOW_FRAME = 1 / 40;
const HIDDEN_TAB = 0.25;
const SMOOTHING_SECONDS = 0.6;
const SETTLING_SECONDS = 2;
const STEP = 0.35;
const BLURRY = 1.5;
const EASE = 0.85;
const MARGIN = 1.25;
const SHARPEST_STILL = 1;
const PROBES = 3;
const PATIENCE = { first: 8, last: 120 };

interface Look {
  ratio: number;
  still: boolean;
}

interface Trial {
  level: number;
  frame: number;
}

function looksFrom(ratio: number): readonly [Look, ...Look[]] {
  const looks: [Look, ...Look[]] = [{ ratio, still: false }, { ratio, still: true }];
  for (let next = ratio; next > BLURRY; ) {
    next = Math.max(BLURRY, next - STEP);
    looks.push({ ratio: next, still: true });
  }
  return looks;
}

export class Quality {
  isCapped = false;
  private readonly looks: readonly [Look, ...Look[]];
  private level = 0;
  private averageFrame = 1 / 60;
  private tolerated = SLOW_FRAME;
  private settling = SETTLING_SECONDS;
  private suspected = false;
  private trial: Trial | undefined;
  private probes: number[] | undefined;
  private isAtBest = false;
  private eased = 0;
  private patience = PATIENCE.first;
  private sharpened = false;

  constructor(ratio: number) {
    this.looks = looksFrom(ratio);
  }

  get ratio(): number {
    return this.looks[this.level]!.ratio;
  }

  get isStill(): boolean {
    return this.looks[this.level]!.still;
  }

  get isProbing(): boolean {
    return this.probes !== undefined;
  }

  get framesPerSecond(): number {
    return Math.round(1 / this.averageFrame);
  }

  update(elapsed: number): void {
    if (elapsed > HIDDEN_TAB) return;
    if (this.probes) return this.probe(this.probes, elapsed);
    this.averageFrame += (elapsed - this.averageFrame) * (elapsed / SMOOTHING_SECONDS);
    if (this.settling > 0) {
      this.settling -= elapsed;
      return;
    }
    if (this.averageFrame <= SLOW_FRAME) {
      this.tolerated = SLOW_FRAME;
      this.isCapped = false;
    }
    if (this.averageFrame <= this.tolerated) {
      this.suspected = false;
      this.trial = undefined;
      this.isAtBest = false;
      return this.sharpen(elapsed);
    }
    this.eased = 0;
    if (this.isAtBest) return;
    if (!this.trial && !this.suspected) {
      this.suspected = true;
      this.settling = SETTLING_SECONDS;
      return;
    }
    if (!this.trial && this.tolerated === SLOW_FRAME) {
      this.probes = [];
      return;
    }
    this.lighten();
  }

  renew(): void {
    this.trial = undefined;
    this.probes = undefined;
    this.suspected = false;
    this.isAtBest = false;
    this.sharpened = false;
    this.patience = PATIENCE.first;
    this.change(Math.min(this.level, SHARPEST_STILL));
  }

  private probe(probes: number[], elapsed: number): void {
    probes.push(elapsed);
    if (probes.length < PROBES) return;
    this.probes = undefined;
    const screen = Math.min(...probes);
    if (screen <= SLOW_FRAME) return this.lighten();
    this.isCapped = true;
    this.tolerated = screen * MARGIN;
  }

  private lighten(): void {
    this.trial ??= { level: this.level, frame: this.averageFrame };
    if (this.level === this.looks.length - 1) return this.conclude(this.trial);
    if (this.sharpened) this.patience = Math.min(PATIENCE.last, this.patience * 2);
    this.sharpened = false;
    this.change(this.level + 1);
  }

  private sharpen(elapsed: number): void {
    this.eased = this.averageFrame <= this.tolerated * EASE ? this.eased + elapsed : 0;
    if (this.level <= SHARPEST_STILL || this.eased < this.patience) return;
    this.sharpened = true;
    this.change(this.level - 1);
  }

  private conclude(trial: Trial): void {
    this.trial = undefined;
    this.suspected = false;
    this.isAtBest = trial.level === this.level || this.averageFrame < trial.frame * 0.9;
    if (this.isAtBest) return;
    this.tolerated = this.averageFrame * MARGIN;
    this.change(trial.level);
  }

  private change(level: number): void {
    this.level = level;
    this.settling = SETTLING_SECONDS;
    this.eased = 0;
  }
}
