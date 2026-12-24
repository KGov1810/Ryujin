import type { Game } from '../game.ts';
import { Shrine } from '../scene/shrine.ts';
import type { Target } from '../scene/shrine.ts';
import { element } from './dom.ts';
import { shotAt } from './summon-shots.ts';
import type { Moment } from './summon-shots.ts';
import type { Summon } from './summon.ts';

const OPENING_IN_GATEWAY = { y: 157 / 306, width: 92 / 306 };
const BALL_ROOM = 1.15;
const LONGEST_FRAME = 0.05;
const CALLING_HURRY = 3;
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

interface Visit {
  isReady: boolean;
}

export class Scenery {
  private readonly game: Game;
  private readonly summon: Summon;
  private readonly panel = element('summon');
  private readonly gateway = this.panel.querySelector<HTMLElement>('.gateway')!;
  private readonly sheet = this.panel.querySelector<HTMLElement>('.ledgers')!;
  private readonly stand = element('stage');
  private readonly results = element('ceremony');
  private readonly ball = this.stand.querySelector<HTMLElement>('.orb')!;
  private loading: Promise<void> | null = null;
  private shrine: Shrine | null = null;
  private visit: Visit | null = null;
  private isShown = false;
  private drawn = '';
  private rested = 0;
  private previous = 0;
  private time = 0;

  constructor(game: Game, summon: Summon) {
    this.game = game;
    this.summon = summon;
  }

  open(): void {
    this.panel.classList.toggle('is-returning', this.shrine !== null);
    this.loading ??= this.load().catch((error: unknown) => {
      console.warn(error);
      this.loading = null;
    });
  }

  frame(now: number): boolean {
    const { stage } = this.game;
    const isPlaying = this.summon.hidesTheScene;
    if (!isPlaying) {
      if (this.panel.hidden || stage.isLost) this.leave();
      else this.enter();
      this.show(this.visit?.isReady ?? false, now);
    }
    if (!this.shrine || !this.isShown) return false;
    if (isPlaying) this.rested = now;
    const { moment } = this.summon;
    const elapsed = (now - this.previous) / 1000;
    this.previous = now;
    this.time += Math.min(elapsed, LONGEST_FRAME) * (moment?.phase === 'calling' ? CALLING_HURRY : 1);
    if (!stage.isBlank && !isPlaying && this.isCovered) return true;
    this.draw(this.shrine, moment && isPlaying ? moment : { phase: 'rest', time: now - this.rested }, elapsed);
    return true;
  }

  private async load(): Promise<void> {
    this.shrine = await Shrine.load();
  }

  private enter(): void {
    if (!this.shrine || this.visit) return;
    const visit: Visit = { isReady: false };
    this.visit = visit;
    this.shrine.prepare(this.game.stage.renderer, () => this.visit === visit).then((isReady) => (visit.isReady = isReady), console.warn);
  }

  private leave(): void {
    if (!this.visit) return;
    this.visit = null;
    if (!this.game.stage.isLost) this.shrine?.release();
  }

  private show(isShown: boolean, now: number): void {
    if (isShown === this.isShown) return;
    this.isShown = isShown;
    this.rested = now;
    this.drawn = '';
    document.body.classList.toggle('has-sanctuary', isShown);
  }

  private get isCovered(): boolean {
    return this.sheet.getBoundingClientRect().top <= 0;
  }

  private draw(shrine: Shrine, moment: Moment, elapsed: number): void {
    const { stage } = this.game;
    const picture = [shotAt(moment, calm.matches), this.wide(), this.front(), calm.matches || moment.phase === 'haul' ? 0 : this.time] as const;
    const drawn = JSON.stringify(picture);
    if (!stage.isBlank && drawn === this.drawn) return;
    const { clientWidth, clientHeight } = stage.renderer.domElement;
    shrine.resize(clientWidth, clientHeight);
    shrine.update(...picture);
    stage.renderAside(shrine.scene, shrine.camera, elapsed);
    this.drawn = drawn;
  }

  private wide(): Target {
    const { left, top, width, height } = this.gateway.getBoundingClientRect();
    return { x: left + width / 2, y: top + this.panel.scrollTop + height * OPENING_IN_GATEWAY.y, width: height * OPENING_IN_GATEWAY.width };
  }

  private front(): Target {
    const { x, y } = this.stand.getBoundingClientRect();
    return { x, y: y + this.results.scrollTop, width: this.ball.offsetWidth * BALL_ROOM };
  }
}
