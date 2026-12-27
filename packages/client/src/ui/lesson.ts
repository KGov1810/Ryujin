import type { DragonId } from '@ryujin/sim';
import { ServerError } from '../account.ts';
import type { Account } from '../account.ts';
import { element, setText } from './dom.ts';
import { describePage } from './lesson-texts.ts';
import type { LessonPage } from './lesson-texts.ts';
import { explain } from './messages.ts';
import { create, portraitOf } from './summon-tiles.ts';
import type { Summon } from './summon.ts';

const CALLING = 'Le sanctuaire appelle…';

export interface LessonActions {
  fight(dragon: DragonId): void;
  summon(): void;
  leave(): void;
}

export class Lesson {
  private readonly account: Account;
  private readonly summon: Summon;
  private readonly actions: LessonActions;
  private readonly host = element('summon');
  private readonly panel = element('lesson');
  private readonly next = element<HTMLButtonElement>('lesson-next');
  private readonly other = element<HTMLButtonElement>('lesson-other');
  private isWon = false;
  private isFought = false;
  private isRewarded = false;
  private isBusy = false;
  private skipping: Promise<void> = Promise.resolve();
  private failure: unknown = null;

  constructor(account: Account, summon: Summon, actions: LessonActions) {
    this.account = account;
    this.summon = summon;
    this.actions = actions;
    this.next.addEventListener('click', () => this.advance());
    this.other.addEventListener('click', () => (this.page === 1 ? this.endFight(false) : this.finish(actions.leave)));
  }

  get isUnderWay(): boolean {
    const { player, pendingLesson } = this.account;
    return player !== null && (player.lesson !== null || pendingLesson !== null || this.isRewarded);
  }

  get isOpen(): boolean {
    return !this.host.hidden && !this.panel.hidden;
  }

  open(): void {
    this.failure = null;
    this.toggle(true);
    this.host.scrollTop = 0;
    this.update();
  }

  close(): void {
    this.toggle(false);
  }

  update(): void {
    const { player } = this.account;
    if (!player || !this.isOpen) return;
    const { page } = this;
    const { title, text, next, other } = describePage(page, player, this.isWon);
    setText(element('lesson-title'), title);
    setText(element('lesson-text'), text);
    setText(element('lesson-note'), this.isBusy ? CALLING : this.failure ? explain(this.failure) : '');
    setText(this.next, next);
    setText(this.other, other);
    this.next.disabled = this.isBusy;
    this.other.hidden = !other;
    this.show(page === 'gift' ? player.team : player.team.slice(0, Math.min(page, 1)));
  }

  endFight(isWon: boolean): void {
    this.isFought = true;
    this.isWon = isWon;
    this.skipping = this.account.skipLesson(1).catch(() => undefined);
    this.actions.leave();
  }

  private get page(): LessonPage {
    const { player, pendingLesson } = this.account;
    const step = pendingLesson ?? player?.lesson ?? null;
    if (step === null) return 'gift';
    return step === 1 && this.isFought ? 2 : step;
  }

  private toggle(isOpen: boolean): void {
    this.panel.hidden = !isOpen;
    this.host.classList.toggle('is-lesson', isOpen);
  }

  private show(team: readonly DragonId[]): void {
    const stand = element('lesson-dragons');
    const shown = team.join();
    if (stand.dataset['team'] === shown) return;
    stand.dataset['team'] = shown;
    stand.replaceChildren(...team.map((id) => Object.assign(create('img'), { src: portraitOf(id), alt: '', draggable: false })));
  }

  private advance(): void {
    const { page } = this;
    if (page === 'gift') return this.finish(this.actions.summon);
    if (page === 1) return this.actions.fight(this.account.player!.team[0]!);
    void this.call(page);
  }

  private finish(then: () => void): void {
    this.isRewarded = false;
    this.close();
    then();
  }

  private async call(step: 0 | 2): Promise<void> {
    this.isBusy = true;
    this.isFought = step === 2;
    this.isWon &&= step === 2;
    this.failure = null;
    this.update();
    try {
      await this.skipping;
      if (step === 2 && this.account.player?.lesson === 1) await this.account.skipLesson(1);
      const { draws } = await this.account.learn(step);
      if (this.isOpen) await this.summon.present(draws, () => this.confirm(step));
    } catch (error) {
      this.failure = error;
      if (error instanceof ServerError && error.code !== 'offline') void this.account.load();
    }
    this.isBusy = false;
    this.update();
    if (this.isOpen) this.next.focus({ preventScroll: true });
  }

  private confirm(step: 0 | 2): void {
    this.isRewarded = step === 2;
    this.account.confirmLesson();
  }
}
