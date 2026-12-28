import { element, safeArea, setText } from './dom.ts';

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
  isRound: boolean;
}

export interface Stop {
  next: string;
  text(): string;
  light(): Box | null;
  arrive?(): void;
  act?(): void;
}

interface Size {
  width: number;
  height: number;
}

const GAP = 14;
const EDGE = 12;
const HALO = 6;

const SCENE = `
<i id="visit-light"></i>
<div id="visit-card">
  <p id="visit-text" role="status"></p>
  <div id="visit-actions"><button id="visit-skip" class="chip" type="button">Passer</button><span id="visit-count"></span><button id="visit-next" class="button" type="button" autofocus></button></div>
</div>`;

const clamp = (value: number, least: number, most: number): number => Math.max(least, Math.min(most, value));

export function cardSpot(light: Box | null, card: Size, screen: Size, margins: { top: number; bottom: number }): { left: number; top: number } {
  const [first, last] = [margins.top + EDGE, screen.height - margins.bottom - EDGE - card.height];
  const middle = (screen.width - card.width) / 2;
  if (!light) return { left: middle, top: clamp((screen.height - card.height) / 2, first, last) };
  const { left, top, width, height } = light;
  const across = clamp(left + (width - card.width) / 2, EDGE, screen.width - EDGE - card.width);
  const along = clamp(top + (height - card.height) / 2, first, last);
  const [under, over] = [top + height + GAP, top - GAP - card.height];
  if (under <= last) return { left: across, top: under };
  if (over >= first) return { left: across, top: over };
  const [before, after] = [left - GAP - card.width, left + width + GAP];
  if (before >= EDGE) return { left: before, top: along };
  if (after + card.width <= screen.width - EDGE) return { left: after, top: along };
  return { left: middle, top: top + height / 2 > screen.height / 2 ? first : last };
}

export function boxOf(...parts: HTMLElement[]): Box | null {
  const boxes = parts.map((part) => part.getBoundingClientRect()).filter(({ width, height }) => width > 0 && height > 0);
  if (boxes.length === 0) return null;
  const [left, top] = [Math.min(...boxes.map((box) => box.left)), Math.min(...boxes.map((box) => box.top))];
  const [right, bottom] = [Math.max(...boxes.map((box) => box.right)), Math.max(...boxes.map((box) => box.bottom))];
  return { left: left - HALO, top: top - HALO, width: right - left + 2 * HALO, height: bottom - top + 2 * HALO, isRound: false };
}

export class Visit {
  private readonly dialog = element<HTMLDialogElement>('visit');
  private readonly light: HTMLElement;
  private readonly card: HTMLElement;
  private readonly next: HTMLButtonElement;
  private readonly skip: HTMLElement;
  private stops: readonly Stop[] = [];
  private index = 0;
  private finished = (): void => {};
  private lit = '';
  private isOpen = false;
  private frame = 0;

  constructor() {
    this.dialog.innerHTML = SCENE;
    this.light = element('visit-light');
    this.card = element('visit-card');
    this.next = element<HTMLButtonElement>('visit-next');
    this.next.addEventListener('click', () => this.advance());
    this.skip = element('visit-skip');
    this.skip.addEventListener('click', () => this.finish());
    this.dialog.addEventListener('click', (event) => {
      if (event.target === this.dialog && this.isLit(event)) this.advance();
    });
    this.dialog.addEventListener('close', () => this.isOpen && this.finish());
  }

  start(stops: readonly Stop[], finished: () => void): void {
    this.stops = stops;
    this.finished = finished;
    this.goTo(0);
  }

  goTo(index: number): void {
    const stop = this.stops[index];
    if (!stop) return;
    this.index = index;
    stop.arrive?.();
    setText(element('visit-text'), stop.text());
    setText(element('visit-count'), `${index + 1} sur ${this.stops.length}`);
    setText(this.next, stop.next);
    this.skip.hidden = index === this.stops.length - 1;
    this.lit = '';
    if (!this.dialog.open) this.dialog.showModal();
    this.light.style.animation = 'none';
    void this.light.offsetWidth;
    this.light.style.animation = '';
    this.next.focus({ preventScroll: true });
    this.isOpen = true;
    cancelAnimationFrame(this.frame);
    this.follow();
  }

  wait(): void {
    this.isOpen = false;
    this.dialog.close();
  }

  stop(): void {
    this.stops = [];
    this.wait();
  }

  private advance(): void {
    const stop = this.stops[this.index];
    if (!stop) return;
    if (stop.act) return stop.act();
    if (this.index + 1 < this.stops.length) this.goTo(this.index + 1);
    else this.finish();
  }

  private finish(): void {
    const { finished } = this;
    this.stop();
    finished();
  }

  private isLit({ clientX, clientY }: MouseEvent): boolean {
    const { left, right, top, bottom } = this.light.getBoundingClientRect();
    return this.light.dataset['shape'] !== 'none' && clientX >= left && clientX <= right && clientY >= top && clientY <= bottom;
  }

  private readonly follow = (): void => {
    const stop = this.stops[this.index];
    if (!this.isOpen || !stop) return;
    this.show(stop.light());
    this.frame = requestAnimationFrame(this.follow);
  };

  private show(light: Box | null): void {
    const { offsetWidth: width, offsetHeight: height } = this.card;
    const spot = cardSpot(light, { width, height }, { width: window.innerWidth, height: window.innerHeight }, safeArea());
    const lit = JSON.stringify([light, spot]);
    if (lit === this.lit) return;
    this.lit = lit;
    this.light.dataset['shape'] = !light ? 'none' : light.isRound ? 'round' : 'box';
    Object.assign(this.light.style, light ? { left: `${light.left}px`, top: `${light.top}px`, width: `${light.width}px`, height: `${light.height}px` } : { left: '50%', top: '50%', width: '0', height: '0' });
    Object.assign(this.card.style, { left: `${spot.left}px`, top: `${spot.top}px` });
  }
}
