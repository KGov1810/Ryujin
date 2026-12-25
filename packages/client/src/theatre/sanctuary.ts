import { isCalm } from '../scene/motion.ts';
import { Shrine } from '../scene/shrine.ts';
import type { Stage } from '../scene/stage.ts';
import { shotAt } from '../ui/summon-shots.ts';
import type { Moment } from '../ui/summon-shots.ts';
import type { Listener } from './play.ts';
import { undated } from './view.ts';
import type { SummonView } from './view.ts';

const LONGEST_FRAME = 0.05;
const CALLING_HURRY = 3;

interface Visit {
  isReady: boolean;
}

export class Sanctuary {
  private readonly stage: Stage;
  private readonly tell: Listener['sanctuary'];
  private shrine: Shrine | null = null;
  private loading: Promise<void> | null = null;
  private asked = 0;
  private visit: Visit | null = null;
  private isShown = false;
  private drawn = '';
  private rested = 0;
  private previous = 0;
  private time = 0;

  constructor(stage: Stage, tell: Listener['sanctuary']) {
    this.stage = stage;
    this.tell = tell;
  }

  frame(now: number, view: SummonView | null): boolean {
    if (view && view.visit !== this.asked) this.load(view.visit);
    if (!view?.isPlaying) {
      if (!view || this.stage.isLost) this.leave();
      else this.enter();
      this.show(this.visit?.isReady ?? false, now);
    }
    if (!this.shrine || !this.isShown || !view) return false;
    if (view.isPlaying) this.rested = now;
    const elapsed = (now - this.previous) / 1000;
    this.previous = now;
    this.time += Math.min(elapsed, LONGEST_FRAME) * (view.isCalling ? CALLING_HURRY : 1);
    if (!this.stage.isBlank && !view.isPlaying && view.isCovered) return true;
    this.draw(this.shrine, view, view.moment && view.isPlaying ? undated(view.moment, now) : { phase: 'rest', time: now - this.rested }, elapsed);
    return true;
  }

  private load(visit: number): void {
    this.asked = visit;
    this.loading ??= Shrine.load().then(
      (shrine) => {
        this.shrine = shrine;
        this.tell({ isLoaded: true, isShown: this.isShown });
      },
      (error: unknown) => {
        console.warn(error);
        this.loading = null;
      },
    );
  }

  private enter(): void {
    if (!this.shrine || this.visit) return;
    const visit: Visit = { isReady: false };
    this.visit = visit;
    this.shrine.prepare(this.stage.renderer, () => this.visit === visit).then((isReady) => (visit.isReady = isReady), console.warn);
  }

  private leave(): void {
    if (!this.visit) return;
    this.visit = null;
    if (!this.stage.isLost) this.shrine?.release();
  }

  private show(isShown: boolean, now: number): void {
    if (isShown === this.isShown) return;
    this.isShown = isShown;
    this.rested = now;
    this.drawn = '';
    this.tell({ isLoaded: this.shrine !== null, isShown });
  }

  private draw(shrine: Shrine, { wide, front }: SummonView, moment: Moment, elapsed: number): void {
    const { stage } = this;
    const picture = [shotAt(moment, isCalm()), wide, front, isCalm() || moment.phase === 'haul' ? 0 : this.time] as const;
    const drawn = JSON.stringify(picture);
    if (!stage.isBlank && drawn === this.drawn) return;
    shrine.resize(stage.size.width, stage.size.height);
    shrine.update(...picture);
    stage.renderAside(shrine.scene, shrine.camera, elapsed);
    this.drawn = drawn;
  }
}
