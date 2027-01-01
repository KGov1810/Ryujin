import { CHALLENGE_EXPERIENCE, experienceToNext, GROWTH_PER_RANK, MAX_RANK } from '@ryujin/sim';
import type { Card, Progress } from '@ryujin/sim';
import type { FloorOutcome, Outcome, Player } from '@ryujin/server/protocol';
import { ServerError } from '../account.ts';
import type { Account, Verdict } from '../account.ts';
import { element, setText } from './dom.ts';
import { disputed, explain, explainOutcome, explainRenewal } from './messages.ts';
import { eventTexts } from './cards.ts';
import { explainStill } from './quest-texts.ts';
import { showSteps } from './quests.ts';
import { chanceText } from './soul-offers.ts';
import { formatCount } from './summon-texts.ts';

export type AccountScreen = 'home' | 'join' | 'recover' | 'code' | 'account';

export const CONFIRMATION_DELAY = 5000;

function shareOf({ rank, experience }: Progress): number {
  return rank === MAX_RANK ? 1 : experience / experienceToNext(rank);
}

function describeProgress({ rank, experience }: Progress): string {
  return rank === MAX_RANK ? 'Niveau maximum' : `${experience} sur ${experienceToNext(rank)} d’expérience`;
}

function readInvitation(): string {
  return new URLSearchParams(location.hash.slice(1)).get('invitation') ?? '';
}

function isUninstalledIphone(): boolean {
  return 'standalone' in navigator && navigator.standalone === false;
}

export class Profile {
  private readonly account: Account;
  private readonly show: (screen: AccountScreen) => void;
  private confirmation = 0;

  constructor(account: Account, show: (screen: AccountScreen) => void) {
    this.account = account;
    this.show = show;
    element('join-install').hidden = !isUninstalledIphone();
    element('open-join').addEventListener('click', () => show('join'));
    element('open-recover').addEventListener('click', () => show('recover'));
    element('open-account').addEventListener('click', () => this.openAccount());
    element('retry').addEventListener('click', () => void this.retry());
    for (const button of document.querySelectorAll('[data-home]')) button.addEventListener('click', () => show('home'));
    this.onSubmit('join', async (form) => {
      const recovery = await account.join({ invite: String(form.get('invite')), name: String(form.get('name')) });
      history.replaceState(null, '', location.pathname + location.search);
      this.revealCode(recovery);
    });
    this.onSubmit('recover', async (form) => {
      await account.recover(String(form.get('code')));
      show('home');
    });
    this.onSubmit('rename', async (form) => {
      setText(element('rename-note'), '');
      const name = await account.rename(String(form.get('name')));
      element<HTMLInputElement>('rename-name').value = name;
      setText(element('rename-note'), `C’est fait : tu t’appelles ${name}.`);
    });
    element('renew').addEventListener('click', () => this.renewCode());
    element('copy').addEventListener('click', () => void this.copyCode());
    element('erase').addEventListener('click', () => this.confirmErase());
    window.addEventListener('hashchange', () => this.openInvitation());
    this.openInvitation();
  }

  update(): void {
    const { status, player } = this.account;
    document.body.dataset['account'] = status;
    if (player) this.showPlayer(player);
    if (player && document.body.dataset['screen'] === 'join' && !element<HTMLInputElement>('join-name').value) this.show('home');
  }

  waitForOutcome(): void {
    this.showNews('Vérification de ta victoire…');
  }

  showVerdict(before: Player | null, verdict: Verdict, card: Card | null): void {
    if (verdict instanceof ServerError) return this.showNews(explainOutcome(verdict));
    if (!verdict.won) return this.showNews(disputed);
    this.showGains(before, verdict, card);
  }

  hideOutcome(): void {
    element('gains').hidden = true;
  }

  private showNews(news: string): void {
    element('gains').hidden = false;
    element('gains').dataset['state'] = 'waiting';
    setText(element('gains-event'), '');
    setText(element('gains-challenge'), '');
    setText(element('gains-text'), news);
    showSteps([]);
  }

  showClimb(before: Player | null, outcome: FloorOutcome): void {
    this.showProgress(before, outcome, null);
    setText(element('gains-challenge'), outcome.isFirst ? 'Première victoire à cet étage !' : 'Étage déjà gagné : moitié de l’expérience.');
    setText(element('gains-event'), '');
    setText(element('gains-luck'), '');
    element('gains-soul').hidden = !outcome.quests.some(({ souls }) => souls > 0);
    setText(element('gains-odds'), '');
  }

  private showGains(before: Player | null, outcome: Outcome, card: Card | null): void {
    const { experience, soul, challenge, event, quests = [] } = outcome;
    this.showProgress(before, outcome, card);
    setText(element('gains-challenge'), challenge ? `Défi réussi : +${CHALLENGE_EXPERIENCE} % d’expérience` : 'Défi manqué');
    setText(element('gains-event'), event ? `${eventTexts[event].name} : ${eventTexts[event].gain}` : '');
    element('gains-soul').hidden = !soul;
    setText(element('gains-odds'), chanceText(event));
    setText(element('gains-luck'), soul || experience === 0 || quests.some(({ souls }) => souls > 0) ? '' : `Pas d’âme cette fois (${chanceText(event)}).`);
  }

  private showProgress(before: Player | null, { experience, shards, player, quests = [] }: Pick<Outcome, 'experience' | 'shards' | 'player' | 'quests'>, card: Card | null): void {
    const promoted = before !== null && player.rank > before.rank;
    const start = !before || promoted ? 0 : shareOf(before);
    element('gains').hidden = false;
    element('gains').dataset['state'] = 'ready';
    setText(element('gains-experience'), `+${experience}`);
    setText(element('gains-shards'), `+${shards}`);
    setText(element('gains-text'), promoted ? `Niveau ${player.rank} atteint ! Tes dragons gagnent ${GROWTH_PER_RANK} % de dégâts.` : describeProgress(player));
    showSteps(quests, explainStill((before ?? player).quests, card, quests));
    element('gains-bar').style.setProperty('--start', String(start));
    element('gains-bar').style.setProperty('--share', String(shareOf(player)));
  }

  private openAccount(): void {
    element<HTMLInputElement>('rename-name').value = this.account.player?.name ?? '';
    for (const id of ['rename-error', 'rename-note', 'account-error']) setText(element(id), '');
    this.show('account');
  }

  private openInvitation(): void {
    const invitation = readInvitation();
    if (!invitation || this.account.status === 'member') return;
    element<HTMLInputElement>('join-invite').value = invitation;
    this.show('join');
  }

  private showPlayer(player: Player): void {
    setText(element('player-name'), player.name);
    setText(element('player-rank'), `Niveau ${player.rank}`);
    setText(element('player-experience'), describeProgress(player));
    setText(element('player-shards'), formatCount(player.shards));
    element('player-bar').style.setProperty('--share', String(shareOf(player)));
  }

  private revealCode(recovery: string): void {
    setText(element('code-value'), recovery);
    setText(element('copy'), 'Copier le code');
    this.show('code');
  }

  private async copyCode(): Promise<void> {
    try {
      await navigator.clipboard.writeText(element('code-value').textContent ?? '');
      setText(element('copy'), 'Code copié');
    } catch {
      setText(element('copy'), 'Appuie longtemps sur le code pour le copier');
    }
  }

  private async retry(): Promise<void> {
    const button = element<HTMLButtonElement>('retry');
    button.disabled = true;
    await this.account.load();
    button.disabled = false;
  }

  private confirmErase(): void {
    const button = element('erase');
    window.clearTimeout(this.confirmation);
    if (!button.classList.contains('is-armed')) {
      button.classList.add('is-armed');
      setText(button, 'Confirmer : tout effacer');
      this.confirmation = window.setTimeout(() => this.disarmErase(), CONFIRMATION_DELAY);
      return;
    }
    this.disarmErase();
    void this.attempt('account-error', async () => {
      await this.account.erase();
      this.show('home');
    });
  }

  private disarmErase(): void {
    element('erase').classList.remove('is-armed');
    setText(element('erase'), 'Supprimer mon compte');
  }

  private onSubmit(name: 'join' | 'recover' | 'rename', action: (form: FormData) => Promise<void>): void {
    const form = element<HTMLFormElement>(`${name}-form`);
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const button = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
      button.disabled = true;
      void this.attempt(`${name}-error`, () => action(new FormData(form))).finally(() => {
        button.disabled = false;
      });
    });
  }

  private renewCode(): void {
    const button = element<HTMLButtonElement>('renew');
    button.disabled = true;
    void this.attempt('account-error', async () => this.revealCode(await this.account.renewRecoveryCode()), explainRenewal).finally(() => {
      button.disabled = false;
    });
  }

  private async attempt(target: string, action: () => Promise<void>, tell = explain): Promise<void> {
    const output = element(target);
    setText(output, '');
    try {
      await action();
    } catch (error) {
      setText(output, tell(error));
    }
  }
}
