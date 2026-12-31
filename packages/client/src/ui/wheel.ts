import { SPINS_PER_SOUL } from '@ryujin/sim';
import type { Draw, Spin, Wheel } from '@ryujin/server/protocol';
import { ServerError } from '../account.ts';
import type { Account } from '../account.ts';
import { isCalm } from '../scene/motion.ts';
import { element, setLabel, setText, setVariable } from './dom.ts';
import { explain } from './messages.ts';
import { create } from './summon-tiles.ts';
import { discMarkup, middleOf, restOf, slices, sliceUnder, wrap } from './wheel-disc.ts';
import { chances, describeGift, describeSpin, giftsShown, labelWheel, nextAfter, nextTexts, READY, TURNING } from './wheel-texts.ts';
import type { News, Next } from './wheel-texts.ts';

export interface WheelDoors {
  open(): void;
  home(): void;
  souls(): void;
  dragon(draws: Draw[]): void;
}

const SEEN_KEY = 'ryujin.wheel';
const START = 340;
const TURN = 360;
const CRUISE = 820;
const TURNS = 5;
const BRAKING = 5200;
const LEAN = 0.2;
const TOOTH = 15;
const FLICK = 24;

const PAGE = `
<button class="chip return" type="button" aria-label="Accueil" data-home><i class="back"></i></button>
<h2>Roue du jour</h2>
<div id="wheel-stage" aria-hidden="true"><i class="wheel-halo"></i><div class="wheel-bed"><div id="wheel-disc">${discMarkup()}</div></div><i class="wheel-hub"></i><i id="wheel-claw"></i></div>
<div id="wheel-news" role="status"><p id="wheel-title"></p><p id="wheel-detail"></p></div>
<p id="wheel-error" class="error" role="alert"></p>
<button id="wheel-turn" class="button" type="button">Tourner la roue</button>
<section id="wheel-gift" aria-labelledby="wheel-gift-text"><i id="wheel-pips" aria-hidden="true"></i><p id="wheel-gift-text"></p></section>
<section class="ledger" aria-labelledby="wheel-odds-title">
  <h3 id="wheel-odds-title">Tes chances</h3>
  <p>Chaque part de la roue a la taille de sa chance.</p>
  <ul id="wheel-odds"></ul>
</section>`;

function recallDay(): number {
  try {
    return Number(localStorage.getItem(SEEN_KEY));
  } catch {
    return 0;
  }
}

function retainDay(day: number): void {
  try {
    localStorage.setItem(SEEN_KEY, String(day));
  } catch {
    console.warn('The day of the wheel could not be stored');
  }
}

export class FortuneWheel {
  private readonly account: Account;
  private readonly doors: WheelDoors;
  private readonly panel = element('wheel');
  private readonly opener = element<HTMLButtonElement>('open-wheel');
  private readonly disc: HTMLElement;
  private readonly parts: Element[];
  private readonly claw: HTMLElement;
  private readonly button: HTMLButtonElement;
  private rotation = START;
  private sweep = 0;
  private motion: Animation | null = null;
  private frame = 0;
  private visit = 0;
  private seen = 0;
  private isTurning = false;
  private isFresh = false;

  constructor(account: Account, doors: WheelDoors) {
    this.account = account;
    this.doors = doors;
    this.panel.innerHTML = PAGE;
    this.disc = element('wheel-disc');
    this.parts = [...this.disc.querySelectorAll('path[data-prize]')];
    this.disc.querySelectorAll<HTMLElement>('.wheel-mark').forEach((mark, index) => setVariable(mark, '--at', `${middleOf(slices[index]!).toFixed(2)}deg`));
    this.claw = element('wheel-claw');
    this.button = element<HTMLButtonElement>('wheel-turn');
    element('wheel-pips').append(...Array.from({ length: SPINS_PER_SOUL }, () => create('i')));
    element('wheel-odds').append(...chances.map(({ prize, name, share }) => {
      const row = create('li');
      row.dataset['prize'] = prize;
      row.append(create('i'), create('span', '', name), create('b', '', share));
      return row;
    }));
    this.opener.addEventListener('click', () => doors.open());
    this.button.addEventListener('click', () => this.press());
    element('wheel-stage').addEventListener('click', () => this.wheel && !this.wheel.spin && this.press());
  }

  private get wheel(): Wheel | null {
    return this.account.player?.wheel ?? null;
  }

  greet(): void {
    const { player } = this.account;
    if (!player?.wheel || player.wheel.spin || player.won.length === 0 || document.body.classList.contains('is-loading')) return;
    if (this.seen === player.wheel.day || recallDay() === player.wheel.day) return;
    this.doors.open();
  }

  open(): void {
    this.panel.scrollTop = 0;
    this.leave();
    if (this.wheel) {
      this.seen = this.wheel.day;
      retainDay(this.seen);
    }
    this.place(this.wheel?.spin ? restOf(this.wheel.spin.prize, () => 0.5) : START);
    this.update();
  }

  leave(): void {
    this.visit += 1;
    this.isTurning = false;
    this.isFresh = false;
    this.halt();
    setText(element('wheel-error'), '');
  }

  update(): void {
    const { wheel } = this;
    this.opener.hidden = !wheel;
    if (!wheel) return;
    setLabel(this.opener, labelWheel(wheel));
    this.opener.classList.toggle('is-ready', !wheel.spin);
    if (this.panel.hidden || this.isTurning) return;
    if (!wheel.spin) this.isFresh = false;
    this.show(wheel);
  }

  private show(wheel: Wheel): void {
    const { spin, spins } = wheel;
    this.tell(spin ? describeSpin(spin, spins, this.isFresh) : READY);
    this.showGift(wheel);
    this.light(spin);
    this.button.disabled = false;
    setText(this.button, spin ? nextTexts[this.next(spin)] : 'Tourner la roue');
  }

  private showGift(wheel: Wheel): void {
    const shown = giftsShown(wheel);
    [...element('wheel-pips').children].forEach((pip, index) => pip.classList.toggle('is-lit', index < shown));
    setText(element('wheel-gift-text'), describeGift(wheel));
  }

  private next(spin: Spin): Next {
    return this.isFresh ? nextAfter(spin) : 'home';
  }

  private tell({ title, detail }: News): void {
    setText(element('wheel-title'), title);
    setText(element('wheel-detail'), detail);
  }

  private light(spin: Spin | null): void {
    this.panel.classList.toggle('is-won', spin !== null);
    this.panel.classList.toggle('is-fresh', this.isFresh);
    const winner = spin ? slices.indexOf(sliceUnder(this.rotation)) : -1;
    this.parts.forEach((part, index) => part.classList.toggle('is-winner', index === winner));
  }

  private press(): void {
    const { wheel } = this;
    if (this.isTurning) return;
    if (!wheel) return this.doors.home();
    if (!wheel.spin) return void this.turn();
    const next = this.next(wheel.spin);
    if (next === 'soul') return this.doors.souls();
    if (next === 'dragon') return this.doors.dragon(wheel.spin.draws);
    this.doors.home();
  }

  private async turn(): Promise<void> {
    const { visit } = this;
    this.isTurning = true;
    this.button.disabled = true;
    setText(element('wheel-error'), '');
    this.tell(TURNING);
    this.cruise();
    let failure = '';
    try {
      await this.account.spinWheel();
    } catch (error) {
      failure = explain(error);
      if (error instanceof ServerError && error.code !== 'offline') void this.account.load();
    }
    if (visit !== this.visit) return;
    const spin = this.wheel?.spin;
    if (spin && !failure) await this.brake(restOf(spin.prize, Math.random));
    else this.place(this.angle());
    if (visit !== this.visit) return;
    this.isTurning = false;
    this.isFresh = !failure;
    setText(element('wheel-error'), failure);
    this.update();
    if (!this.panel.hidden) this.button.focus({ preventScroll: true });
  }

  private cruise(): void {
    if (isCalm()) return;
    this.motion = this.disc.animate({ transform: [`rotate(${this.rotation}deg)`, `rotate(${this.rotation + TURN}deg)`] }, { duration: CRUISE, iterations: Infinity });
    this.sweep = TURN;
    this.follow();
  }

  private async brake(rest: number): Promise<void> {
    const from = this.angle();
    const to = from + TURNS * TURN + wrap(rest - from);
    this.halt();
    this.rotation = from;
    if (isCalm()) return this.place(rest);
    const speed = Math.min(1, (LEAN * (TURN / CRUISE) * BRAKING) / (to - from));
    this.motion = this.disc.animate({ transform: [`rotate(${from}deg)`, `rotate(${to}deg)`] }, { duration: BRAKING, easing: `cubic-bezier(${LEAN}, ${speed.toFixed(3)}, 0.25, 1)`, fill: 'forwards' });
    this.sweep = to - from;
    this.follow();
    await this.motion.finished.catch(() => undefined);
    if (this.isTurning) this.place(rest);
  }

  private angle(): number {
    const progress = this.motion?.effect?.getComputedTiming().progress ?? 0;
    return this.rotation + progress * this.sweep;
  }

  private follow(): void {
    const step = (): void => {
      this.frame = window.requestAnimationFrame(step);
      const tooth = wrap(this.angle()) % TOOTH;
      this.claw.style.transform = `rotate(${(-FLICK * Math.max(0, 1 - tooth / (TOOTH * 0.6))).toFixed(1)}deg)`;
    };
    step();
  }

  private halt(): void {
    window.cancelAnimationFrame(this.frame);
    this.motion?.cancel();
    this.motion = null;
    this.claw.style.transform = '';
  }

  private place(rotation: number): void {
    this.halt();
    this.rotation = wrap(rotation);
    this.disc.style.transform = `rotate(${this.rotation}deg)`;
  }
}
