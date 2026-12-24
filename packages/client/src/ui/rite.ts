import type { Player } from '@ryujin/server/protocol';
import { RECONNECTION_DELAY, ServerError } from '../account.ts';
import type { Account } from '../account.ts';
import type { CountedRequest } from '../kept-request.ts';
import { element, setText } from './dom.ts';
import { explain } from './messages.ts';

interface Wording {
  calling: string;
  kept: string;
  waiting: string;
  away: string;
}

export abstract class Rite {
  readonly account: Account;
  protected abstract readonly ceremony: { readonly isPlaying: boolean };
  protected abstract readonly pending: CountedRequest | null;
  protected readonly opener: HTMLElement;
  protected readonly panel: HTMLElement;
  protected readonly retry: HTMLButtonElement;
  protected busy = false;
  private readonly note: HTMLElement;
  private readonly wording: Wording;
  private failure: unknown = null;
  private retrial = 0;

  constructor(account: Account, name: 'summon' | 'hoard', wording: Wording) {
    this.account = account;
    this.wording = wording;
    this.opener = element(`open-${name}`);
    this.panel = element(name);
    this.note = element(`${name}-note`);
    this.retry = element<HTMLButtonElement>(`${name}-retry`);
    this.retry.addEventListener('click', () => void this.reconnect());
    window.addEventListener('online', () => void this.reconnect());
    document.addEventListener('visibilitychange', () => {
      if (this.code !== 'internal') void this.reconnect();
    });
  }

  get hidesTheScene(): boolean {
    return this.ceremony.isPlaying;
  }

  open(): void {
    this.panel.scrollTop = 0;
    this.failure = null;
    this.update();
  }

  abstract update(): void;

  protected abstract perform(request: CountedRequest): Promise<void>;

  protected abstract describe(player: Player): string;

  protected async send(request: CountedRequest): Promise<void> {
    if (this.busy) return;
    window.clearTimeout(this.retrial);
    this.busy = true;
    this.failure = null;
    this.show();
    try {
      await this.perform(request);
    } catch (error) {
      this.failure = error;
    }
    this.busy = false;
    this.settle();
  }

  protected settle(): void {
    const { code, pending } = this;
    this.show();
    if (code === 'offline' && pending) this.retrial = window.setTimeout(() => void this.reconnect(), RECONNECTION_DELAY);
    if (code === 'signed-out' || (code && !pending)) void this.account.load();
  }

  protected show(): void {
    const { player, status } = this.account;
    const isKept = this.pending !== null;
    this.opener.classList.toggle('is-kept', isKept);
    this.panel.classList.toggle('is-calling', this.busy);
    this.retry.hidden = this.busy || status === 'guest' || (player !== null && !isKept);
    setText(this.note, this.explainState());
  }

  private get code(): ServerError['code'] | null {
    return this.failure instanceof ServerError ? this.failure.code : null;
  }

  private async reconnect(): Promise<void> {
    if (this.panel.hidden || document.hidden) return;
    if (this.account.player) return this.update();
    this.retry.disabled = true;
    await this.account.load();
    this.retry.disabled = false;
  }

  private explainState(): string {
    const { calling, kept, waiting, away } = this.wording;
    const { player } = this.account;
    if (this.busy) return calling;
    if (this.code && this.code !== 'offline') return this.pending ? `${explain(this.failure)} ${kept}` : explain(this.failure);
    if (this.pending) return waiting;
    return player ? this.describe(player) : away;
  }
}
