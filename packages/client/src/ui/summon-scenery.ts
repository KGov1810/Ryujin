import type { Target } from '../scene/shrine.ts';
import { dated } from '../theatre/view.ts';
import type { SummonView } from '../theatre/view.ts';
import { element } from './dom.ts';
import type { Summon } from './summon.ts';

const OPENING_IN_GATEWAY = { y: 157 / 306, width: 92 / 306 };
const BALL_ROOM = 1.15;

export class Scenery {
  private readonly summon: Summon;
  private readonly panel = element('summon');
  private readonly gateway = this.panel.querySelector<HTMLElement>('.gateway')!;
  private readonly sheet = this.panel.querySelector<HTMLElement>('.ledgers')!;
  private readonly stand = element('stage');
  private readonly results = element('ceremony');
  private readonly ball = this.stand.querySelector<HTMLElement>('.orb')!;
  private isLoaded = false;
  private visit = 0;

  constructor(summon: Summon) {
    this.summon = summon;
  }

  open(): void {
    this.panel.classList.toggle('is-returning', this.isLoaded);
    this.visit += 1;
  }

  show({ isLoaded, isShown }: { isLoaded: boolean; isShown: boolean }): void {
    this.isLoaded = isLoaded;
    document.body.classList.toggle('has-sanctuary', isShown);
  }

  view(): SummonView | null {
    const { moment, isCalling, hidesTheScene: isPlaying } = this.summon;
    if (this.panel.hidden && !isPlaying) return null;
    return { visit: this.visit, isPlaying, isCalling, isCovered: this.sheet.getBoundingClientRect().top <= 0, moment: moment && dated(moment, performance.now()), wide: this.wide(), front: this.front() };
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
